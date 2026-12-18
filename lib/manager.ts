/**
 * DatabaseManager：dsh-db-tool 服务核心。
 *
 *  - DbToolService：授权（GrantStore.check + normalizeProjectKey）→ guard 分类 →
 *    challenge 确认 → 适配器调用 → 审计。HTTP 与模型工具共用同一套语义。
 *  - handleToolAction：模型工具（单工具多 action）的纯分发层，便于离线测试。
 *  - run_script：子进程隔离执行（permission model 禁 fs + 新 vm realm 双层），
 *    60s SIGKILL 强超时，仅注入受限 db 句柄（经 IPC 走完整 guard/审计链路；
 *    ro 连接拒绝写句柄）。
 */
import type {
  ColumnInfo,
  ConnectionMeta,
  DatabaseAdapter,
  DbKind,
  ExecResult,
  QueryResult,
  TableInfo,
  TableSearchHit,
  TestConnectResult,
  ResolvedConnection,
} from './adapters/types.js';
import { randomBytes } from 'node:crypto';
import { getAdapter, type ServiceAdapterFactory } from './adapters/index.js';
import { friendlyConnectError } from './adapters/connect-feedback.js';
import { normalizeFilterLogic, parseBrowseFilters, parseFilterLogics } from './adapters/sql-shared/filters.js';
import {
  ChallengeStore,
  classifyStatement,
  sqlHead,
  SQL_READ_HEADS,
  type ChallengeScope,
  type GuardVerdict,
} from './guard/index.js';
import {
  DbToolStore,
  mergeUrlCredentials,
  normalizeProjectKey,
  DECRYPT_FAIL_MESSAGE,
  DEFAULT_TRANSFER_CONFIG,
  type AuditEntry,
  type DangerLevel,
  type TransferConfig,
} from './store/index.js';
import {
  dbNameFromLocator,
  schemaFromLocator,
  statementScopeViolation,
  scopeAllowsDatabase,
  scopeAllowsTable,
  tableDataMode,
  tableLockKind,
  tableLockMark,
  dateRuleFilters,
  LOCKED_ROW_LIMIT,
  MAX_LOCKED_USER_FILTERS,
  type DataScope,
} from './store/data-scope.js';
import { runScriptInChild } from './script/runner.js';
import { decryptPayload, encryptPayload } from './store/export-crypto.js';
import { startTransferTask, type TransferSnapshot, type TransferTask } from './transfer.js';
import { TokenVault, TOKEN_PATTERN } from './context/token-vault.js';
import { applyModelEgress, applySchemaEgress, type EgressContext } from './context/egress.js';
import { normalizeContextPolicy, type ContextPolicy } from './context/policy.js';
import { redactError, redactStatement, redactText } from './store/redact.js';

/* ---------------- 错误与结果类型 ---------------- */

/** 携带机器可读 code 的业务错误（HTTP 层直接映射 {ok:false,error,code}） */
export class DbToolError extends Error {
  constructor(
    readonly code:
      | 'UNAUTHORIZED_PROJECT'
      | 'READ_ONLY'
      | 'DATA_DENIED'
      | 'NEEDS_CONFIRMATION'
      | 'INVALID_CHALLENGE'
      | 'NOT_FOUND'
      | 'INVALID_ARGUMENT'
      | 'DRIVER_ERROR'
      | 'SCRIPT_TIMEOUT'
      | 'TOKEN_INVALID',
    message: string,
  ) {
    super(message);
    this.name = 'DbToolError';
  }
}

/** 危险操作待确认（HTTP → {ok:false, code:'NEEDS_CONFIRMATION', ...}） */
export interface NeedConfirm {
  needConfirmation: true;
  challengeId: string;
  statement: string;
  danger: 'danger';
  reason: string;
}

/**
 * 控制台事务会话：会话专用适配器（仿 runScript，独立于 adapterCache，回收时可
 * close 中断在途查询）+ 粘性事务通道。官方事务铁律（node-postgres）：事务绑定
 * 单一连接，禁止在 pool.query 上做事务。粘性语义完全复用仓库既有事务原子实现
 * （lib/adapters/types.ts 的 tx 可选成员，两种运行时形态）：
 *  - {begin,commit,rollback}（mysql/pg 系）：begin 后适配器把 query/execute 路由到
 *    同一粘性连接（checkout 的专用 client/connection），exec 直接走适配器即可；
 *  - tx(fn)（oracle/dmdb，隐式开始 + connection.commit()/rollback()）：一次 tx()
 *    调用挂起等待用户 commit/rollback——fn 内保留 exec 通道供逐条执行（读语句
 *    返回结果集、其余返回回执，分流在适配器 exec 回调内完成），
 *    commit 以 resolve 结束、rollback 以 reject 结束，提交/回滚与异常回滚
 *    全部由适配器 tx 原子实现完成（对应官方 try/commit、catch/rollback、finally release）。
 */
interface ConsoleTxSession {
  token: string;
  projectKey: string;
  connId: string;
  adapter: DatabaseAdapter;
  /** 空闲 TTL 触达时间（begin/exec/commit/rollback 均刷新） */
  lastAccess: number;
  /** 在粘性通道上串行执行一条语句（粘性连接上并发查询无定义行为，必须排队） */
  run(statement: string, params?: unknown[]): Promise<QueryResult | ExecResult>;
  /** 结束会话：粘性连接 COMMIT/ROLLBACK 后 close 适配器（无论成败都销毁） */
  finish(how: 'commit' | 'rollback'): Promise<void>;
}

/** 粘性通道的语句串行队列：前序失败不阻塞后续，但执行严格按到达顺序 */
function enqueue<T>(chain: { p: Promise<unknown> }, task: () => Promise<T>): Promise<T> {
  const next = chain.p.then(task, task);
  chain.p = next.catch(() => {});
  return next;
}

export interface DbToolServiceOptions {
  /** 覆盖适配器工厂来源（测试注入假适配器；缺省用注册表 getAdapter） */
  adapterResolver?: (kind: DbKind) => Promise<ServiceAdapterFactory>;
  challenges?: ChallengeStore;
  /** 模型出口数据保护策略（缺省 balanced：仅内置敏感列默认 mask，非敏感列原样；可由 DSH_DB_TOOL_EGRESS_MODE 覆盖默认 mode） */
  contextPolicy?: unknown;
  /** 控制台事务会话参数：空闲 TTL（默认 5 分钟）与回收扫描周期（默认 30s，0 禁用定时器） */
  consoleTx?: { ttlMs?: number; sweepIntervalMs?: number };
}

function assertNonEmpty(v: string | undefined, label: string): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s === '') throw new DbToolError('INVALID_ARGUMENT', `缺少必填参数: ${label}`);
  return s;
}

/** 传输页配置收敛：枚举回退默认值，数字按前端控件范围钳制，布尔严格取 === true */
function normalizeTransferConfig(input: {
  sourceConnId?: unknown;
  targetConnId?: unknown;
  writeMode?: unknown;
  batchSize?: unknown;
  tableConcurrency?: unknown;
  shardConcurrency?: unknown;
  overwriteStructure?: unknown;
}): TransferConfig {
  const cap = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback;
  };
  const mode = input.writeMode;
  return {
    sourceConnId: typeof input.sourceConnId === 'string' ? input.sourceConnId : '',
    targetConnId: typeof input.targetConnId === 'string' ? input.targetConnId : '',
    writeMode: mode === 'insert' || mode === 'ignore' || mode === 'replace' || mode === 'truncate'
      ? mode : DEFAULT_TRANSFER_CONFIG.writeMode,
    batchSize: cap(input.batchSize, 1, 5000, DEFAULT_TRANSFER_CONFIG.batchSize),
    tableConcurrency: cap(input.tableConcurrency, 1, 16, DEFAULT_TRANSFER_CONFIG.tableConcurrency),
    shardConcurrency: cap(input.shardConcurrency, 1, 32, DEFAULT_TRANSFER_CONFIG.shardConcurrency),
    overwriteStructure: input.overwriteStructure === true,
  };
}

/** searchTables 回退白名单：listTables(database) 语义为「库名」的 kind（pg/gaussdb 有原生实现；
 *  redis/oracle/dmdb 语义不兼容，回退会错标来源或重复返回，见 manager.searchTables 注释） */
const SEARCH_FALLBACK_KINDS = new Set<string>(['mysql', 'mongodb', 'sqlite']);

/** 单连接并发控制台事务会话上限（每会话独占驱动池 + checkout 连接，防连接耗尽） */
const MAX_CONSOLE_SESSIONS_PER_CONN = 4;

/** 全局并发传输任务上限（每任务独立 reader/writer 连接，防连接耗尽） */
const MAX_TRANSFER_TASKS = 8;

/** 终态快照保留窗口：前端轮询间隔 800ms + 慢网络余量；窗口后定时清除（不无限滞留） */
const TRANSFER_SNAPSHOT_TTL_MS = 60_000;

/** 单任务表清单上限：statement 进 challenge 响应与审计（表名全量 join），防兆级放大 */
const MAX_TRANSFER_TABLES = 1000;

/* ---------------- 服务核心 ---------------- */

export class DbToolService {
  private readonly adapterCache = new Map<string, Promise<DatabaseAdapter>>();
  /** 数据锁按天冻结抽样缓存（键尾带 UTC 日期，sampleFor 就地淘汰跨天条目） */
  private readonly sampleCache = new Map<string, QueryResult>();
  /** 控制台事务会话注册表（token → 会话） */
  private readonly consoleSessions = new Map<string, ConsoleTxSession>();
  private readonly consoleTtlMs: number;
  private consoleSweepTimer: NodeJS.Timeout | undefined;
  readonly challenges: ChallengeStore;
  private readonly resolver: (kind: DbKind) => Promise<ServiceAdapterFactory>;
  private disposed = false;
  /** 模型出口数据保护策略（仅 handleToolAction 出口使用；service 直调语义不变） */
  readonly contextPolicy: ContextPolicy;
  /** 模型出口令牌保险库（进程内；绑定 projectKey + connId） */
  readonly tokenVault: TokenVault;

  constructor(readonly store: DbToolStore, opts?: DbToolServiceOptions) {
    this.resolver = opts?.adapterResolver ?? getAdapter;
    this.challenges = opts?.challenges ?? new ChallengeStore();
    this.contextPolicy = normalizeContextPolicy(opts?.contextPolicy);
    this.tokenVault = new TokenVault({ ttlMs: this.contextPolicy.tokenTtlMs });
    this.consoleTtlMs = opts?.consoleTx?.ttlMs ?? 5 * 60 * 1000;
    const sweep = opts?.consoleTx?.sweepIntervalMs ?? 30 * 1000;
    if (sweep > 0) {
      this.consoleSweepTimer = setInterval(() => this.consoleSweep(), sweep);
      this.consoleSweepTimer.unref?.();
    }
  }

  /* -- 连接管理（无需授权） -- */

  listConnections(): ConnectionMeta[] {
    return this.store.connections.list();
  }

  createConnection(input: Parameters<DbToolStore['connections']['create']>[0]): ConnectionMeta {
    const meta = this.store.connections.create(input);
    this.audit('', input.id, 'create_connection', input.id, 'none', false, true);
    return meta;
  }

  updateConnection(id: string, patch: Parameters<DbToolStore['connections']['update']>[1]): ConnectionMeta {
    const meta = this.store.connections.update(id, patch);
    if (!meta) throw new DbToolError('NOT_FOUND', `连接不存在: ${id}`);
    // url/凭证/ssl 变更后旧适配器仍持旧连接串，必须作废重建；
    // 控制台事务会话的专用适配器不在缓存里，单独回收（否则旧凭据最长存活到空闲 TTL）；
    // 传输任务持独立连接，同样回收（凭证变更后不得按旧凭据继续读写）
    void this.dropAdapters(id);
    void this.dropConsoleSessions(id);
    this.cancelTransferTasksForConn(id);
    this.tokenVault.revokeByConn(id);
    this.audit('', id, 'update_connection', id, 'none', false, true);
    return meta;
  }

  removeConnection(id: string): boolean {
    const ok = this.store.connections.remove(id);
    if (!ok) throw new DbToolError('NOT_FOUND', `连接不存在: ${id}`);
    void this.dropAdapters(id);
    void this.dropConsoleSessions(id);
    this.cancelTransferTasksForConn(id);
    this.tokenVault.revokeByConn(id);
    this.audit('', id, 'remove_connection', id, 'none', false, true);
    return ok;
  }

  async testConnection(id: string): Promise<TestConnectResult> {
    const rc = this.requireConn(id);
    try {
      const factory = await this.resolver(rc.meta.kind);
      const adapter = await factory(rc);
      try {
        return this.friendlyTestResult(rc.meta.kind, await adapter.testConnect());
      } finally {
        await adapter.close().catch(() => {});
      }
    } catch (e) {
      throw this.toConnectTestError(rc.meta.kind, e);
    }
  }

  /** 连接测试失败结果：错误文案过一遍错误码翻译（认识的特征换成准确提示，不认识保留原文） */
  private friendlyTestResult(kind: DbKind, r: TestConnectResult): TestConnectResult {
    if (r && !r.ok && r.error) {
      const mapped = friendlyConnectError(kind, r.error);
      return mapped ? { ...r, error: mapped } : r;
    }
    return r;
  }

  /** 连接测试抛错：认识的特征换成准确提示，不认识走 toDriverError 保留原文 */
  private toConnectTestError(kind: DbKind, e: unknown): Error {
    const mapped = friendlyConnectError(kind, e);
    if (mapped) return new DbToolError('DRIVER_ERROR', mapped);
    return this.toDriverError(e);
  }

  /**
   * 测试未保存的连接草稿（侧边栏「保存前测试」）。不落库、不写审计，
   * 一次性适配器用完即关。url/fields 校验交给适配器层（与保存后测试同口径）。
   * 编辑已有连接时传 connId：密码留空/url 未改动时自动拼回已存机密
   * （仅注入本次测试，绝不回传客户端）。
   */
  async testDraft(input: {
    kind: DbKind;
    url?: string;
    /** URL 模式独立凭据（可选）：注入 URL userinfo（url 未发/脱敏时以已存 secrets.url 为基底） */
    urlUser?: string;
    urlPassword?: string;
    fields?: Record<string, unknown>;
    ssl?: boolean;
    connId?: string;
  }): Promise<TestConnectResult> {
    const rc: ResolvedConnection = {
      meta: { id: input.connId ?? '(draft)', kind: input.kind, name: '(draft)' },
    };
    let url = input.url;
    let fields = input.fields !== undefined ? { ...input.fields } : undefined;
    let secretsUrl: string | undefined;
    if (input.connId) {
      // 已存连接：编辑时客户端不发旧机密（留空语义），这里从 secrets 拼回
      const sec = this.store.secrets.get(input.connId);
      secretsUrl = sec?.url;
      if (url === undefined && secretsUrl !== undefined) url = secretsUrl;
      if (fields !== undefined && sec?.password !== undefined && fields.password === undefined) {
        fields.password = sec.password;
      }
    }
    // URL 模式独立凭据注入（拼回已存 URL 之后；无凭据字段时 helper 原样返回，?? 保持不变）
    url = mergeUrlCredentials({
      url,
      urlUser: input.urlUser,
      urlPassword: input.urlPassword,
      secretsUrl,
    }) ?? url;
    if (url !== undefined) rc.url = url;
    if (fields !== undefined) rc.fields = fields;
    if (input.ssl !== undefined) rc.ssl = input.ssl;
    try {
      const factory = await this.resolver(input.kind);
      const adapter = await factory(rc);
      try {
        return this.friendlyTestResult(input.kind, await adapter.testConnect());
      } finally {
        await adapter.close().catch(() => {});
      }
    } catch (e) {
      throw this.toConnectTestError(input.kind, e);
    }
  }

  /* -- 连接导出/导入（口令加密，无需授权；口令不落审计） -- */

  /** 口令下限：导出包含全部连接机密（明文密码/完整 URL），安全边界在服务端而非 UI */
  private static readonly PASSPHRASE_MIN = 8;

  /**
   * 导出全部连接（含机密）为口令加密的 JSON 密文。
   * 审计只记连接条数，绝不落口令与密文内容。
   */
  exportConnections(passphrase: string): string {
    const pp = assertNonEmpty(passphrase, 'passphrase');
    if (pp.length < DbToolService.PASSPHRASE_MIN) {
      throw new DbToolError('INVALID_ARGUMENT', `口令长度至少 ${DbToolService.PASSPHRASE_MIN} 位`);
    }
    const bundle = this.store.connections.exportBundle();
    const json = encryptPayload(bundle, pp);
    this.audit('', '', 'export_connections', `导出 ${bundle.connections.length} 个连接`, 'none', false, true);
    return json;
  }

  /**
   * 从口令加密的 JSON 密文导入连接。口令错误或密文损坏统一报
   * INVALID_ARGUMENT(DECRYPT_FAIL_MESSAGE)（不区分原因，防口令探测）。
   */
  importConnections(encryptedJson: string, passphrase: string): { imported: number; skipped: string[]; errors: { id: string; message: string }[] } {
    const enc = assertNonEmpty(encryptedJson, 'json');
    const pp = assertNonEmpty(passphrase, 'passphrase');
    if (pp.length < DbToolService.PASSPHRASE_MIN) {
      throw new DbToolError('INVALID_ARGUMENT', `口令长度至少 ${DbToolService.PASSPHRASE_MIN} 位`);
    }
    let bundle: unknown;
    try {
      bundle = decryptPayload(enc, pp);
    } catch {
      // 口令错误/密文损坏/非合法 JSON 统一归一（decryptPayload 已统一文案，这里兜底）
      throw new DbToolError('INVALID_ARGUMENT', DECRYPT_FAIL_MESSAGE);
    }
    // 结构校验：必须是含 connections 数组的对象，且每个元素为带非空 string id/kind 的对象。
    // 畸形元素会让 importBundle 在 try 之外抛 TypeError（绕开统一文案），
    // 或以 undefined id 静默落库成 UI 删不掉的幽灵记录
    const conns = (bundle as { connections?: unknown } | null)?.connections;
    if (
      !bundle ||
      typeof bundle !== 'object' ||
      !Array.isArray(conns) ||
      conns.some(
        (c) =>
          c === null ||
          typeof c !== 'object' ||
          typeof (c as { id?: unknown }).id !== 'string' ||
          (c as { id: string }).id === '' ||
          typeof (c as { kind?: unknown }).kind !== 'string' ||
          (c as { kind: string }).kind === '',
      )
    ) {
      throw new DbToolError('INVALID_ARGUMENT', DECRYPT_FAIL_MESSAGE);
    }
    const summary = this.store.connections.importBundle(bundle as Parameters<DbToolStore['connections']['importBundle']>[0]);
    this.audit('', '', 'import_connections', `导入 ${summary.imported} 个连接，跳过 ${summary.skipped.length} 个，失败 ${summary.errors.length} 个`, 'none', false, true);
    return summary;
  }

  /* -- 授权管理 -- */

  /** 项目路径归一化（/api/project-context 无会话解析器时的回退路径） */
  projectKey(projectPath: string): string {
    return normalizeProjectKey(projectPath);
  }

  grantsFor(projectPath: string): { connId: string; mode: 'ro' | 'rw'; dataScope?: DataScope }[] {
    return this.store.grants.grantsFor(normalizeProjectKey(projectPath));
  }

  /**
   * 授权或改授权（dataScope 缺省 = 不改动既有数据锁配置；显式传入则整体替换）。
   * Redis 不支持 scoped（KV 型无库表语义，配置层拦截）。配置变更与 revoke 同口径：
   * 回收适配器/控制台会话，并取消该连接的在途传输任务（锁收窄必须立即生效）。
   */
  grant(projectPath: string, connId: string, mode: 'ro' | 'rw', dataScope?: unknown): void {
    const key = normalizeProjectKey(projectPath);
    const meta = this.store.connections.get(connId);
    if (dataScope !== undefined && typeof dataScope === 'object' && (dataScope as { level?: unknown }).level === 'scoped') {
      if (meta?.kind === 'redis') {
        throw new DbToolError('INVALID_ARGUMENT', 'Redis 连接不支持数据锁的部分数据模式（KV 型无库表语义）');
      }
    }
    try {
      // schema 感知归一：pg/gaussdb/sqlserver 才允许 "db.schema" 表键与 schemaModes，
      // 其余 kind 直接拒绝（这类键永不匹配 = 静默失效，配置事故必须报错）
      this.store.grants.grant(key, connId, mode, dataScope, meta?.kind === 'postgresql' || meta?.kind === 'gaussdb' || meta?.kind === 'sqlserver');
    } catch (e) {
      // normalizeDataScope 的结构校验失败：统一为 INVALID_ARGUMENT（HTTP 层转 400 契约）
      if (e instanceof DbToolError) throw e;
      throw new DbToolError('INVALID_ARGUMENT', e instanceof Error ? e.message : String(e));
    }
    void this.dropAdapters(connId);
    void this.dropConsoleSessions(connId);
    this.cancelTransferTasksForConn(connId);
    // 授权/数据锁变更后，旧出口令牌立即失效（模型需重新查询取得新令牌）
    this.tokenVault.revokeByProject(key);
    this.audit(key, connId, 'grant', `${connId} -> ${mode}${describeScopeAudit(dataScope)}`, 'none', false, true);
  }

  revokeGrant(projectPath: string, connId: string): void {
    const key = normalizeProjectKey(projectPath);
    this.store.grants.revoke(key, connId);
    void this.dropAdapters(connId);
    void this.dropConsoleSessions(connId);
    this.cancelTransferTasksForConn(connId); // 撤销后任务立即止损（否则写端全速跑完，管理员无系统内手段）
    this.tokenVault.revokeByProject(key);
    this.audit(key, connId, 'revoke', connId, 'none', false, true);
  }

  /* -- 浏览（ro 即可） -- */

  async databases(projectPath: string | undefined, connId: string): Promise<string[]> {
    const { key, scope, adapter } = await this.authorize(projectPath, connId, false);
    try {
      const result = await adapter.listDatabases();
      // 数据锁：scoped 只返回白名单库（元数据即隐藏，AI 与侧栏同口径，隐藏库不出现在任何列表）
      const filtered = scope?.level === 'scoped'
        ? result.filter((db) => scopeAllowsDatabase(scope, db))
        : result;
      this.audit(key, connId, 'databases', 'listDatabases', 'none', false, true);
      return filtered;
    } catch (e) {
      this.audit(key, connId, 'databases', 'listDatabases', 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  async tables(projectPath: string | undefined, connId: string, database?: string): Promise<TableInfo[]> {
    const { key, mode, scope, adapter } = await this.authorize(projectPath, connId, false);
    const { db, schema } = this.requireInScope(scope, adapter.kind, key, connId, 'tables', database, undefined, `TABLES${database ? ` @ ${database}` : ''}`);
    try {
      const result = await adapter.listTables(database);
      // 数据锁：scoped 连接上白名单外表直接隐藏（元数据即隐藏口径，与 searchTables 一致）；
      // 范围内表按读取范围标记——partial 表 locked = date/sample/cap（前端隐藏翻页与总页数），
      // full（全部数据）表无标记，浏览端按普通表分页
      const marked = scope?.level === 'scoped' && db !== undefined
        ? result
            .filter((t) => scopeAllowsTable(scope, db, schema, t.name))
            .map((t) => {
              const mark = tableLockMark(scope, db, schema, t.name);
              return mark === undefined ? t : { ...t, locked: mark };
            })
        : result;
      this.audit(key, connId, 'tables', database ?? 'default', 'none', false, true);
      return marked;
    } catch (e) {
      this.audit(key, connId, 'tables', database ?? 'default', 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  /**
   * 跨库表名模糊搜索（ro 即可）。优先用适配器原生实现（mysql 走 information_schema
   * 一条 LIKE）；未实现时回退「逐库 listTables + 内存过滤」（小并发防打满连接池），
   * 单库语义（sqlite/redis）只搜默认库。limit 钳制 1..200，默认 100。
   */
  async searchTables(
    projectPath: string | undefined,
    connId: string,
    keyword: string,
    database?: string,
    limit?: number,
  ): Promise<TableSearchHit[]> {
    const kw = assertNonEmpty(keyword, 'keyword').trim();
    const cap = Math.max(1, Math.min(200, Math.floor(Number(limit) || 100)));
    const { key, scope, adapter } = await this.authorize(projectPath, connId, false);
    const auditStmt = `search "${kw.length > 100 ? kw.slice(0, 100) + '…' : kw}"${database ? ` @ ${database}` : ''}`;
    // 显式 database 定位需过范围校验；缺省的全库搜索不预拒（命中结果按范围过滤，
    // 隐藏库的命中不会出现——搜索枚举的是白名单可见性，逐库回退亦同）
    if (database !== undefined) {
      this.requireInScope(scope, adapter.kind, key, connId, 'search_tables', database, undefined, auditStmt);
    }
    try {
      let hits: TableSearchHit[];
      if (adapter.searchTables) {
        hits = await adapter.searchTables(kw, database, cap);
      } else if (SEARCH_FALLBACK_KINDS.has(adapter.kind)) {
        // 回退仅对「listTables(database) 语义 = 库名」的 kind 安全：
        // pg/gaussdb 走原生 searchTables；redis listTables 忽略库名（逐库循环会重复返回同一批键）、
        // oracle/dmdb database 语义为 owner，跨库回退会错标来源——这些 kind 不支持回退，返回空。
        if (database) {
          const list = await adapter.listTables(database);
          hits = filterTables(list, kw, database);
        } else {
          const dbs = await adapter.listDatabases();
          hits = [];
          for (let i = 0; i < dbs.length && hits.length < cap; i += 8) {
            const batch = await Promise.all(
              dbs.slice(i, i + 8).map(async (db) => {
                try {
                  return filterTables(await adapter.listTables(db), kw, db);
                } catch {
                  return []; // 个别库不可读（权限/系统库）不拖垮整体搜索
                }
              }),
            );
            hits = hits.concat(...batch);
          }
        }
      } else {
        hits = [];
      }
      // 数据锁：跨库搜索命中按范围过滤（隐藏库/表不出现在任何搜索结果；pg 系命中带 schema 段）
      if (scope?.level === 'scoped') {
        hits = hits.filter((h) => scopeAllowsTable(scope, h.database, h.schema, h.name));
      }
      this.audit(key, connId, 'search_tables', auditStmt, 'none', false, true, undefined, hits.length);
      return hits.slice(0, cap);
    } catch (e) {
      this.audit(key, connId, 'search_tables', auditStmt, 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  /** 库内 schema 清单（仅 PG/GaussDB 等三层语义适配器实现；ro 即可）。 */
  async schemas(projectPath: string | undefined, connId: string, database?: string): Promise<string[]> {
    const { key, scope, adapter } = await this.authorize(projectPath, connId, false);
    this.requireInScope(scope, adapter.kind, key, connId, 'schemas', database, undefined, `SCHEMAS${database ? ` @ ${database}` : ''}`);
    if (!adapter.listSchemas) return [];
    try {
      const result = await adapter.listSchemas(database);
      this.audit(key, connId, 'schemas', database ?? 'default', 'none', false, true);
      return result;
    } catch (e) {
      this.audit(key, connId, 'schemas', database ?? 'default', 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  async schema(projectPath: string | undefined, connId: string, table: string, database?: string): Promise<ColumnInfo[]> {
    const t = assertNonEmpty(table, 'table');
    const { key, scope, adapter } = await this.authorize(projectPath, connId, false);
    this.requireInScope(scope, adapter.kind, key, connId, 'schema', database, t, `SCHEMA ${t}${database ? ` @ ${database}` : ''}`);
    try {
      const result = await adapter.describeTable(t, database);
      this.audit(key, connId, 'schema', t, 'none', false, true);
      return result;
    } catch (e) {
      this.audit(key, connId, 'schema', t, 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  async preview(
    projectPath: string | undefined,
    connId: string,
    table: string,
    limit?: number,
    database?: string,
    offset?: number,
    withTotal?: boolean,
  ): Promise<QueryResult> {
    const t = assertNonEmpty(table, 'table');
    const capped = Math.max(1, Math.min(50, Math.floor(Number(limit) || 10)));
    const off = Math.max(0, Math.floor(Number(offset) || 0));
    const { key, mode, scope, adapter } = await this.authorize(projectPath, connId, false);
    const { db, schema } = this.requireInScope(scope, adapter.kind, key, connId, 'preview', database, t, `PREVIEW ${t} LIMIT ${capped}${off > 0 ? ` OFFSET ${off}` : ''}`);
    // 数据锁：范围内表按读取范围分派——partial（部分数据）表 lock = 日期/抽样规则（决定读到
    // 哪些行）、无规则为 cap（读前 50 行）；full（全部数据）表与未锁连接同路径（翻页/总数放开）
    const scoped = scope?.level === 'scoped';
    const partial = scoped && db !== undefined && tableDataMode(scope, db, schema, t) === 'partial';
    const lock = partial && db !== undefined ? tableLockKind(scope, db, t) : undefined;
    const lockMark = lock ?? (partial ? 'cap' : undefined);
    // partial 表 50 行硬上限：禁用翻页（offset>0 拒绝），总可见行数封顶 LOCKED_ROW_LIMIT
    if (partial && off > 0) {
      this.denyLocked(key, connId, 'preview', `PREVIEW ${t}`, '数据锁：部分数据表单次最多读取 50 行，不支持翻页');
    }
    const auditHead = `PREVIEW ${t} LIMIT ${capped}${lockMark !== undefined ? ` [LOCK:${lockMark}]` : ''}`;
    try {
      const result = lock === 'sample'
        ? await this.sampleFor(connId, mode, adapter, t, database)
        : lock === 'date'
          ? await this.datePreview(adapter, t, scope!, db!, capped, database)
          : await adapter.previewRows(t, capped, database, off);
      let counted = false;
      // 计数失败不拖垮预览主路径（total 缺失 → 前端退化为无总页数模式）；
      // partial 表不提供总数（无翻页语义，总数与窗口/样本/行级上限无法对齐）
      if (withTotal && !partial && adapter.countRows) {
        try {
          result.total = await adapter.countRows(t, database);
          counted = true;
        } catch { /* 保持 undefined */ }
      }
      this.audit(key, connId, 'preview', `${auditHead}${counted ? ' COUNT' : ''}`, 'none', false, true, undefined, result.rowCount);
      return result;
    } catch (e) {
      this.audit(key, connId, 'preview', auditHead, 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  /** 数据锁日期表预览：窗口折算为绑定条件走 filterRows（契约零改动；offset 恒 0，锁内不支持翻页） */
  private async datePreview(
    adapter: DatabaseAdapter,
    table: string,
    scope: DataScope,
    db: string,
    capped: number,
    database?: string,
  ): Promise<QueryResult> {
    const rule = scope.dateRules?.find((r) => r.database === db && r.table === table);
    // 规则缺失或适配器不支持筛选：退化为普通预览（防御路径；配置层已保证规则与范围一致）
    if (rule === undefined || !adapter.filterRows) return adapter.previewRows(table, capped, database, 0);
    return adapter.filterRows(table, dateRuleFilters(rule), 'and', capped, database, 0);
  }

  /**
   * 数据浏览内容搜索（Navicat 式跨列包含搜索）。适配器未实现 searchRows（KV 型
   * Redis 无行级搜索语义）时报 INVALID_ARGUMENT，浏览端按 kind 隐藏搜索框。
   */
  async previewSearch(
    projectPath: string | undefined,
    connId: string,
    table: string,
    keyword: string,
    limit?: number,
    database?: string,
    offset?: number,
  ): Promise<QueryResult> {
    const t = assertNonEmpty(table, 'table');
    const kw = assertNonEmpty(keyword, 'keyword').trim();
    if (kw.length === 0) throw new DbToolError('INVALID_ARGUMENT', '搜索关键字不能为空');
    const capped = Math.max(1, Math.min(50, Math.floor(Number(limit) || 10)));
    const off = Math.max(0, Math.floor(Number(offset) || 0));
    const { key, scope, adapter } = await this.authorize(projectPath, connId, false);
    const auditKw = kw.length > 100 ? kw.slice(0, 100) + '…' : kw;
    const auditStmt = `PREVIEW ${t} SEARCH "${auditKw}" LIMIT ${capped} OFFSET ${off}`;
    const { db, schema } = this.requireInScope(scope, adapter.kind, key, connId, 'preview', database, t, auditStmt);
    // 数据锁：范围内表按读取范围分派（规则表禁内容搜索；cap 表可搜但禁翻页；full 表同未锁路径）
    const scoped = scope?.level === 'scoped';
    const partial = scoped && db !== undefined && tableDataMode(scope, db, schema, t) === 'partial';
    const lock = partial && db !== undefined ? tableLockKind(scope, db, t) : undefined;
    // 规则表禁用内容搜索：随机样本/日期窗口上跨列搜索无稳定语义（字段筛选可叠加日期窗口）
    if (lock !== undefined) {
      this.denyLocked(key, connId, 'preview', auditStmt, '数据锁：锁内表暂不支持内容搜索，请使用字段筛选');
    }
    // cap 表（无规则部分数据表）可内容搜索，但禁翻页（offset>0 拒绝）
    if (partial && off > 0) {
      this.denyLocked(key, connId, 'preview', auditStmt, '数据锁：部分数据表单次最多读取 50 行，不支持翻页');
    }
    if (!adapter.searchRows) {
      throw new DbToolError('INVALID_ARGUMENT', `该连接类型（${adapter.kind}）不支持数据浏览内容搜索`);
    }
    try {
      const result = await adapter.searchRows(t, kw, capped, database, off);
      let counted = false;
      // partial 表不提供总数（无翻页语义）
      if (!partial && adapter.countRows) {
        try {
          result.total = await adapter.countRows(t, database, kw);
          counted = true;
        } catch { /* 保持 undefined */ }
      }
      this.audit(key, connId, 'preview', `${auditStmt}${counted ? ' COUNT' : ''}`, 'none', false, true, undefined, result.rowCount);
      return result;
    } catch (e) {
      this.audit(key, connId, 'preview', auditStmt, 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  /**
   * 数据浏览字段筛选（Navicat「Filter & Sort」对齐）：逐字段条件 + 条件间 and/or 联合。
   * 适配器未实现 filterRows（KV 型 Redis 无行级筛选语义）时报 INVALID_ARGUMENT，
   * 浏览端按 kind 隐藏筛选入口（与内容搜索同一能力面）。
   */
  async previewFilters(
    projectPath: string | undefined,
    connId: string,
    table: string,
    filtersRaw: unknown,
    logicRaw: string | undefined,
    limit?: number,
    database?: string,
    offset?: number,
    logicsRaw?: unknown,
  ): Promise<QueryResult> {
    const t = assertNonEmpty(table, 'table');
    let filters;
    let logics: Array<'and' | 'or'>;
    try {
      filters = parseBrowseFilters(filtersRaw);
      if (filters.length === 0) throw new Error('筛选条件不能为空');
      const logic0 = normalizeFilterLogic(logicRaw);
      logics = parseFilterLogics(logicsRaw, filters.length, logic0);
    } catch (e) {
      throw new DbToolError('INVALID_ARGUMENT', e instanceof Error ? e.message : String(e));
    }
    const logic = normalizeFilterLogic(logicRaw);
    const capped = Math.max(1, Math.min(50, Math.floor(Number(limit) || 10)));
    const off = Math.max(0, Math.floor(Number(offset) || 0));
    const { key, scope, adapter } = await this.authorize(projectPath, connId, false);
    // 锁内表先于能力检查判定（策略拒绝优先于实现能力提示，语义更清晰）
    const auditDesc = JSON.stringify(filters);
    const auditKw = auditDesc.length > 100 ? auditDesc.slice(0, 100) + '…' : auditDesc;
    const auditStmt = `PREVIEW ${t} FILTER ${auditKw} ${logics.map((l) => l.toUpperCase()).join('-')} LIMIT ${capped} OFFSET ${off}`;
    const { db, schema } = this.requireInScope(scope, adapter.kind, key, connId, 'preview', database, t, auditStmt);
    // 数据锁：范围内表按读取范围分派（cap 表也禁翻页；规则表另有窗口/抽样语义；full 表同未锁路径）
    const scoped = scope?.level === 'scoped';
    const partial = scoped && db !== undefined && tableDataMode(scope, db, schema, t) === 'partial';
    const lock = partial && db !== undefined ? tableLockKind(scope, db, t) : undefined;
    const lockMark = lock ?? (partial ? 'cap' : undefined);
    if (partial && off > 0) {
      this.denyLocked(key, connId, 'preview', auditStmt, '数据锁：部分数据表单次最多读取 50 行，不支持翻页');
    }
    if (lock === 'sample') {
      this.denyLocked(key, connId, 'preview', auditStmt, '数据锁：抽样表不支持字段筛选');
    }
    if (!adapter.filterRows) {
      throw new DbToolError('INVALID_ARGUMENT', `该连接类型（${adapter.kind}）不支持数据浏览字段筛选`);
    }
    let conds = filters;
    let rowLogics: Array<'and' | 'or'> | undefined = logics;
    let effLogic = logic;
    if (lock === 'date') {
      const rule = scope!.dateRules?.find((r) => r.database === db && r.table === t);
      if (rule !== undefined) {
        if (logic === 'or' || logics.some((l) => l === 'or')) {
          this.denyLocked(key, connId, 'preview', auditStmt, '数据锁：日期筛选表的字段条件暂仅支持 AND 连接（OR 会绕过日期窗口）');
        }
        if (filters.length > MAX_LOCKED_USER_FILTERS) {
          this.denyLocked(key, connId, 'preview', auditStmt, `数据锁：日期筛选表的字段条件最多 ${MAX_LOCKED_USER_FILTERS} 个（日期窗口折算占用 2 个配额）`);
        }
        // 窗口条件前置并整体 AND（user 条件与窗口统一 and 连接，杜绝 OR 绕过窗口）
        conds = [...dateRuleFilters(rule), ...filters];
        rowLogics = undefined;
        effLogic = 'and';
      }
    }
    const hasEffRowLogics = rowLogics?.some((l) => l !== effLogic) ?? false;
    const effAudit = `PREVIEW ${t} FILTER ${auditKw}${lockMark !== undefined ? ` [LOCK:${lockMark}]` : ''} ${hasEffRowLogics ? 'LOGICS ' + rowLogics!.map((l) => l.toUpperCase()).join('-') : effLogic.toUpperCase()} LIMIT ${capped} OFFSET ${off}`;
    try {
      const result = await adapter.filterRows(t, conds, effLogic, capped, database, off, rowLogics);
      let counted = false;
      // partial 表不提供总数（无翻页语义）
      if (!partial && adapter.countRows) {
        try {
          result.total = await adapter.countRows(t, database, undefined, conds, effLogic, rowLogics);
          counted = true;
        } catch { /* 保持 undefined */ }
      }
      this.audit(key, connId, 'preview', `${effAudit}${counted ? ' COUNT' : ''}`, 'none', false, true, undefined, result.rowCount);
      return result;
    } catch (e) {
      this.audit(key, connId, 'preview', effAudit, 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  /* -- SQL 控制台（guard + challenge） -- */

  async query(
    projectPath: string | undefined,
    connId: string,
    sql: string,
    params?: unknown[],
    challengeId?: string,
    database?: string,
  ): Promise<QueryResult | NeedConfirm> {
    const statement = assertNonEmpty(sql, 'sql');
    return this.runGuarded({
      projectPath,
      connId,
      op: 'query',
      statement,
      params,
      challengeId,
      database,
      run: (adapter, p) => adapter.query(statement, p, database),
      rowsAffected: (r) => r.rowCount,
    });
  }

  async execute(
    projectPath: string | undefined,
    connId: string,
    statement: string,
    params?: unknown[],
    challengeId?: string,
    database?: string,
  ): Promise<ExecResult | NeedConfirm> {
    const stmt = assertNonEmpty(statement, 'statement');
    return this.runGuarded({
      projectPath,
      connId,
      op: 'execute',
      statement: stmt,
      params,
      challengeId,
      database,
      run: (adapter, p) => adapter.execute(stmt, p, database),
      rowsAffected: (r) => r.affectedRows,
    });
  }

  /**
   * run_script：子进程隔离执行（lib/script/worker.cjs + permission model + 新 vm realm）。
   *  - 会话专用适配器（不走缓存，超时即 close 中断在途调用，不污染共享缓存）；
   *  - db 句柄经 IPC 回父进程，走完整 guard/challenge/审计链路；
   *  - 脚本内 NEEDS_CONFIRMATION 以 DbToolError 形式抛出（message 为 JSON），
   *    由入口层还原为 NEEDS_CONFIRMATION 响应；
   *  - 审计后置：仅在拿到真实执行结果（成功/失败）后落盘。
   */
  async runScript(
    projectPath: string | undefined,
    connId: string,
    code: string,
    challengeId?: string,
  ): Promise<unknown | NeedConfirm> {
    const src = assertNonEmpty(code, 'code');
    // authorize(needWrite=true) 已拒绝 ro 授权；脚本内写句柄再经 runGuarded 双重校验
    const { key, mode } = await this.authorize(projectPath, connId, true);
    // 会话专用适配器：独立于缓存实例，脚本超时可立即 close（中断在途查询）
    const rc = this.requireConn(connId);
    const factory = await this.resolver(rc.meta.kind);
    const sessionAdapter = await factory(rc, { mode }).catch((e: unknown) => {
      throw e instanceof DbToolError ? e : this.toDriverError(e);
    });

    const auditStmt = src.length > 200 ? src.slice(0, 200) + '…' : src;
    try {
      const result = await runScriptInChild({
        code: src,
        dbQuery: async (sql, params, database) =>
          this.unwrapForScript(await this.query(key, connId, sql, params, challengeId, database)),
        dbExecute: async (statement, params, database) =>
          this.unwrapForScript(await this.execute(key, connId, statement, params, challengeId, database)),
        onLog: (level, text) =>
          level === 'error' ? console.error('[db-script]', text) : console.log('[db-script]', text),
        onTimeout: () => {
          void sessionAdapter.close().catch(() => {});
        },
      });
      this.audit(key, connId, 'script', auditStmt, 'none', false, true);
      return result;
    } catch (e) {
      if (!(e instanceof DbToolError && e.code === 'NEEDS_CONFIRMATION')) {
        this.audit(key, connId, 'script', auditStmt, 'none', false, false, this.errText(e));
      }
      if (e instanceof DbToolError) throw e;
      throw this.toDriverError(e);
    } finally {
      await sessionAdapter.close().catch(() => {});
    }
  }

  /* -- 控制台事务会话（粘性连接；语义对齐 runGuarded） -- */

  /**
   * 开始控制台事务：authorize(needWrite=true)（ro 直接 READ_ONLY 拒）→ 创建会话专用
   * 适配器并打开粘性事务通道 → 返回 sessionToken。database 入参显式拒绝：粘性事务
   * 绑定连接默认库、无法跨库，客户端切了非默认库时静默跑错库比报错更危险。
   */
  async consoleBegin(
    projectPath: string | undefined,
    connId: string,
    database?: string,
  ): Promise<{ sessionToken: string }> {
    if (database !== undefined) {
      throw new DbToolError('INVALID_ARGUMENT', '事务会话暂不支持指定数据库（粘性事务绑定连接默认库），请清空库选择后再开始事务');
    }
    // authorize(needWrite=true) 已拒绝 ro 授权（与 runScript 同构；顺带建立缓存适配器）
    const { key, mode } = await this.authorize(projectPath, connId, true);
    const rc = this.requireConn(connId);
    // 每会话独占一个驱动池 + checkout 连接，放任创建会耗尽数据库连接（ponytail: 固定上限，不做 LRU）
    const live = [...this.consoleSessions.values()].filter((s) => s.connId === connId).length;
    if (live >= MAX_CONSOLE_SESSIONS_PER_CONN) {
      throw new DbToolError('INVALID_ARGUMENT', `该连接并发事务会话已达上限（${MAX_CONSOLE_SESSIONS_PER_CONN}），请先提交或回滚既有事务`);
    }
    const factory = await this.resolver(rc.meta.kind);
    const sessionAdapter = await factory(rc, { mode }).catch((e: unknown) => {
      throw e instanceof DbToolError ? e : this.toDriverError(e);
    });
    try {
      const session = await this.openConsoleSession(key, connId, sessionAdapter);
      try {
        // 注册前复核授权：authorize → 注册之间有多次 await，窗口内 revoke/降级触发的
        // dropConsoleSessions 扫不到本会话（TOCTOU）；授权已变更则回滚并经外层审计后抛
        this.recheckConsoleAuth(session);
      } catch (e) {
        await session.finish('rollback').catch(() => {});
        throw e;
      }
      this.consoleSessions.set(session.token, session);
      this.audit(key, connId, 'console_begin', 'BEGIN', 'none', false, true);
      return { sessionToken: session.token };
    } catch (e) {
      await sessionAdapter.close().catch(() => {});
      this.audit(key, connId, 'console_begin', 'BEGIN', 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  /**
   * 会话内执行一条语句：语义等同 execute——classifyStatement + challenge + 审计，
   * 在粘性通道串行执行。读语句走适配器 query 通道保留结果集（事务内 SELECT 看
   * 未提交数据是核心场景）；写/管理语句走 execute 通道。
   */
  async consoleExec(
    sessionToken: string,
    statement: string,
    params?: unknown[],
    challengeId?: string,
  ): Promise<QueryResult | ExecResult | NeedConfirm> {
    const stmt = assertNonEmpty(statement, 'statement');
    if (params !== undefined && !Array.isArray(params)) {
      throw new DbToolError('INVALID_ARGUMENT', 'params 必须是数组（绑定参数）');
    }
    const s = this.requireConsoleSession(sessionToken);
    s.lastAccess = Date.now();
    // 授权复核：会话适配器不在 adapterCache，dropAdapters 管不到——revoke/rw→ro 降级必须即时生效
    this.recheckConsoleAuth(s);

    const kind = s.adapter.kind;
    // 数据锁复核（会话存续期间锁可能被收窄；粘性事务绑定连接默认库，database 恒缺省）
    const scope = this.store.grants.checkScope(s.projectKey, s.connId)?.scope;
    if (scope?.level === 'scoped') {
      const reason = statementScopeViolation(kind, scope, stmt, undefined, this.defaultDbFor(s.connId, kind), this.defaultSchemaFor(s.connId, kind));
      if (reason !== undefined) this.denyLocked(s.projectKey, s.connId, 'console_exec', stmt, reason);
    }
    const verdict = classifyStatement(kind, stmt, 'execute');
    if (verdict.level === 'danger') {
      const scope: ChallengeScope = { connId: s.connId, projectKey: s.projectKey };
      if (!challengeId) {
        const { id: cid } = this.challenges.create(stmt, scope);
        this.audit(s.projectKey, s.connId, 'console_exec', stmt, 'danger', false, false, 'NEEDS_CONFIRMATION');
        return { needConfirmation: true, challengeId: cid, statement: stmt, danger: 'danger', reason: verdict.reason ?? '危险操作，需要用户确认' };
      }
      if (!this.challenges.consume(challengeId, stmt, scope)) {
        this.audit(s.projectKey, s.connId, 'console_exec', stmt, 'danger', false, false, 'INVALID_CHALLENGE');
        throw new DbToolError('INVALID_CHALLENGE', '确认凭据无效（不存在、已使用、已过期或语句已变更），请重新发起');
      }
    }

    try {
      const result = await s.run(stmt, params);
      this.audit(
        s.projectKey, s.connId, 'console_exec', stmt, verdict.level as DangerLevel, verdict.level === 'danger',
        true, undefined, 'rowCount' in result ? result.rowCount : result.affectedRows,
      );
      return result;
    } catch (e) {
      this.audit(s.projectKey, s.connId, 'console_exec', stmt, verdict.level as DangerLevel, verdict.level === 'danger', false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  /** 粘性连接提交 → 销毁会话并 close 适配器（对应官方 finally release 语义）；审计照落 */
  consoleCommit(sessionToken: string): Promise<ExecResult> {
    return this.consoleTeardown(sessionToken, 'commit');
  }

  /** 粘性连接回滚 → 销毁会话并 close 适配器；审计照落 */
  consoleRollback(sessionToken: string): Promise<ExecResult> {
    return this.consoleTeardown(sessionToken, 'rollback');
  }

  /** commit/rollback 共用结算：授权复核 → 摘除会话 → finish → 审计（verb 参数化，两路镜像合一） */
  private async consoleTeardown(sessionToken: string, how: 'commit' | 'rollback'): Promise<ExecResult> {
    const s = this.requireConsoleSession(sessionToken);
    s.lastAccess = Date.now();
    this.recheckConsoleAuth(s);
    this.consoleSessions.delete(sessionToken); // 先摘除防并发重入；成败都销毁
    const action = how === 'commit' ? 'console_commit' : 'console_rollback';
    const verb = how.toUpperCase();
    try {
      await s.finish(how);
      this.audit(s.projectKey, s.connId, action, verb, 'none', false, true);
      return { message: how === 'commit' ? '事务已提交' : '事务已回滚' };
    } catch (e) {
      this.audit(s.projectKey, s.connId, action, verb, 'none', false, false, this.errText(e));
      throw this.toDriverError(e);
    }
  }


  /* -- 审计与状态 -- */

  auditTail(projectPath: string | undefined, limit?: number): AuditEntry[] {
    const n = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
    if (!projectPath || projectPath.trim() === '') return this.store.audit.tail(n);
    const key = normalizeProjectKey(projectPath);
    return this.store.audit.tail(n).filter((e) => e.projectPathKey === key);
  }

  state(projectPath: string | undefined): {
    connections: ConnectionMeta[];
    grants: { connId: string; mode: 'ro' | 'rw' }[];
    auditTail: AuditEntry[];
  } {
    const grants = projectPath && projectPath.trim() !== '' ? this.grantsFor(projectPath) : [];
    return {
      connections: this.listConnections(),
      grants,
      auditTail: this.auditTail(projectPath, 50),
    };
  }

  /** 关闭缓存的适配器、回收控制台事务会话并停止 challenge/TTL 清理 */
  async dispose(): Promise<void> {
    this.disposed = true;
    this.challenges.dispose();
    this.tokenVault.dispose();
    if (this.consoleSweepTimer) {
      clearInterval(this.consoleSweepTimer);
      this.consoleSweepTimer = undefined;
    }
    const sessions = [...this.consoleSessions.values()];
    this.consoleSessions.clear();
    for (const s of sessions) {
      try {
        await s.finish('rollback'); // 服务关闭：未提交事务一律回滚，不留悬挂连接
      } catch {
        // 已断开等场景忽略
      }
    }
    const pending = [...this.adapterCache.values()];
    this.adapterCache.clear();
    for (const p of pending) {
      try {
        const a = await p;
        await a.close().catch(() => {});
      } catch {
        // 缓存里的加载失败项直接忽略
      }
    }
  }

  /* ---------------- 内部 ---------------- */

  private requireConn(connId: string): ReturnType<DbToolStore['connections']['testTarget']> {
    try {
      return this.store.connections.testTarget(connId);
    } catch {
      throw new DbToolError('NOT_FOUND', `连接不存在: ${connId}`);
    }
  }

  /** 授权校验 + 取（缓存的）适配器；数据锁配置随授权一并返回 */
  private async authorize(
    projectPath: string | undefined,
    connId: string,
    needWrite: boolean,
  ): Promise<{ key: string; mode: 'ro' | 'rw'; scope?: DataScope; adapter: DatabaseAdapter }> {
    if (this.disposed) throw new DbToolError('INVALID_ARGUMENT', '服务已关闭');
    if (!projectPath || projectPath.trim() === '') {
      throw new DbToolError('UNAUTHORIZED_PROJECT', '项目路径为空：请先在面板顶部填写当前项目路径（或重新打开侧边栏让插件自动解析），再进行数据浏览/查询');
    }
    const key = normalizeProjectKey(projectPath);
    const granted = this.store.grants.checkScope(key, connId);
    if (!granted) {
      throw new DbToolError('UNAUTHORIZED_PROJECT', `项目未授权该连接: ${connId}（请切到「项目授权」面板，为当前项目勾选该连接的 ro/rw 授权后重试）`);
    }
    const { mode, scope } = granted;
    if (needWrite && mode === 'ro') {
      throw new DbToolError('READ_ONLY', '该连接对本项目为只读授权（ro），拒绝写操作');
    }
    const adapter = await this.adapterFor(connId, mode);
    return { key, mode, ...(scope !== undefined ? { scope } : {}), adapter };
  }

  /** 连接默认上下文（数据锁定位用）：pg/mysql/sqlserver/mongo 取 meta.database，oracle/dmdb 取登录用户（= 默认 owner） */
  private defaultDbFor(connId: string, kind: DbKind): string | undefined {
    const meta = this.store.connections.get(connId);
    if (!meta) return undefined;
    return kind === 'oracle' || kind === 'dmdb' ? meta.user : meta.database;
  }

  /** 连接默认 schema（数据锁语句级判定用）：pg/gaussdb 取 fields.schema（缺省 public），sqlserver 缺省 dbo；其余 kind 无 schema 层 */
  private defaultSchemaFor(connId: string, kind: DbKind): string | undefined {
    if (kind !== 'postgresql' && kind !== 'gaussdb' && kind !== 'sqlserver') return undefined;
    if (kind === 'sqlserver') return 'dbo';
    const fields = this.requireConn(connId).fields;
    const schema = fields?.['schema'];
    return typeof schema === 'string' && schema.trim() !== '' ? schema.trim() : 'public';
  }

  /** 数据锁拒绝的统一出口：先审计一条 ok:false，再抛 DATA_DENIED（HTTP/工具层透传 code） */
  private denyLocked(projectKey: string, connId: string, action: string, statement: string, reason: string): never {
    this.audit(projectKey, connId, action, statement.length > 200 ? statement.slice(0, 200) + '…' : statement, 'none', false, false, reason);
    throw new DbToolError('DATA_DENIED', reason);
  }

  /**
   * 数据锁对象定位校验（元数据/预览路径）：database 参数经定位串解析，无法定位或
   * 不在白名单即拒绝并审计。返回解析出的库名与 schema 名（scoped 未配置时为 undefined）。
   */
  private requireInScope(
    scope: DataScope | undefined,
    kind: DbKind,
    projectKey: string,
    connId: string,
    action: string,
    database: string | undefined,
    table: string | undefined,
    statement: string,
  ): { db: string | undefined; schema: string | undefined } {
    if (scope === undefined || scope.level !== 'scoped') return { db: undefined, schema: undefined };
    const db = dbNameFromLocator(kind, database, this.defaultDbFor(connId, kind));
    if (db === undefined) {
      this.denyLocked(projectKey, connId, action, statement, '数据锁连接未配置默认库：请显式指定 database（或在连接中使用分字段方式保存默认库）');
    }
    if (!scopeAllowsDatabase(scope, db)) {
      this.denyLocked(projectKey, connId, action, statement, `数据锁：库 "${db}" 不在当前项目数据范围内`);
    }
    const schema = schemaFromLocator(kind, database);
    if (table !== undefined && !scopeAllowsTable(scope, db, schema, table)) {
      this.denyLocked(projectKey, connId, action, statement, `数据锁：表 "${table}" 不在当前项目数据范围内`);
    }
    return { db, schema };
  }

  /**
   * 按天冻结抽样（数据锁「随机抽取」专用）：同一天重复读取返回同一批 ≤50 行，
   * 防反复抽样累积枚举全表；跨天轮换，连接配置变更即失效（dropAdapters 一并清除）。
   */
  private async sampleFor(
    connId: string,
    mode: 'ro' | 'rw',
    adapter: DatabaseAdapter,
    table: string,
    database: string | undefined,
  ): Promise<QueryResult> {
    if (!adapter.sampleRows) {
      throw new DbToolError('INVALID_ARGUMENT', `该连接类型（${adapter.kind}）不支持随机抽样读取`);
    }
    const day = new Date().toISOString().slice(0, 10);
    const cacheKey = `${connId}@mode=${mode}|${database ?? ''}|${table}|${day}`;
    // 跨天旧条目就地淘汰（键尾带日期，扫一遍即可），缓存不跨天累积
    for (const k of [...this.sampleCache.keys()]) {
      if (!k.endsWith(`|${day}`)) this.sampleCache.delete(k);
    }
    const hit = this.sampleCache.get(cacheKey);
    if (hit) return hit;
    const fresh = await adapter.sampleRows(table, LOCKED_ROW_LIMIT, database);
    this.sampleCache.set(cacheKey, fresh);
    return fresh;
  }

  /** 关闭指定连接的全部缓存适配器（mode 变更/凭证变更/删除时；抽样冻结缓存一并失效） */
  private async dropAdapters(connId: string): Promise<void> {
    for (const k of [...this.sampleCache.keys()]) {
      if (k.startsWith(`${connId}@mode=`)) this.sampleCache.delete(k);
    }
    const keys = [...this.adapterCache.keys()].filter((k) => k.startsWith(`${connId}@mode=`));
    for (const k of keys) {
      const p = this.adapterCache.get(k);
      this.adapterCache.delete(k);
      if (!p) continue;
      try {
        const a = await p;
        await a.close().catch(() => {});
      } catch {
        // 加载失败或已断开的旧实例直接忽略
      }
    }
  }

  /* -- 控制台事务会话内部 -- */

  private requireConsoleSession(token: string): ConsoleTxSession {
    const s = this.consoleSessions.get(token);
    if (!s) throw new DbToolError('NOT_FOUND', '事务会话不存在（已提交/回滚或空闲超时回收）');
    return s;
  }

  /** 会话存活期间的授权复核（语义与 authorize 一致，但不取适配器） */
  private recheckConsoleAuth(s: ConsoleTxSession): void {
    const mode = this.store.grants.check(s.projectKey, s.connId);
    if (!mode) throw new DbToolError('UNAUTHORIZED_PROJECT', `项目未授权该连接: ${s.connId}`);
    if (mode === 'ro') throw new DbToolError('READ_ONLY', '该连接对本项目为只读授权（ro），拒绝写操作');
  }

  /**
   * 打开粘性事务通道。按适配器 tx 可选成员的两种运行时形态分派
   * （见 ConsoleTxSession 注释）。不支持事务的 kind（无 tx）报 INVALID_ARGUMENT。
   */
  private async openConsoleSession(
    key: string,
    connId: string,
    adapter: DatabaseAdapter,
  ): Promise<ConsoleTxSession> {
    const token = 't_' + randomBytes(12).toString('hex');
    const tx = adapter.tx;
    if (!tx) {
      throw new DbToolError('INVALID_ARGUMENT', `连接类型 ${adapter.kind} 不支持控制台事务会话`);
    }
    const chain: { p: Promise<unknown> } = { p: Promise.resolve() };
    // 结算标志：commit/rollback/sweep/drop/dispose 并发到达时首个 finisher 生效，后续 no-op
    // （finish 一律经 enqueue 排到链尾，等在途语句完成再提交/回滚，避免 exec 跑在事务外）
    let settled = false;
    const lastAccess = Date.now();

    if (typeof tx === 'function') {
      // —— tx(fn) 形态（oracle/dmdb）：挂起 fn 模式。fn 第一段同步登记 exec 通道并
      //    触发 ready；commit 以 resolve 结束 fn、rollback 以 reject 结束 fn，提交/
      //    回滚与异常回滚由适配器 tx 原子实现完成。opened 已把 reject 归一为
      //    { txError }（rollback 属正常路径，不算失败）。exec 通道按语句头返回
      //    双形状（读语句 QueryResult / 其余 ExecResult，分流在适配器内完成）；
      //    契约侧（types.ts）exec 返回 unknown，落地形状在 run 处收窄断言。
      let channel: ((sql: string, binds?: unknown[]) => Promise<unknown>) | null = null;
      let settle!: { resolve: () => void; reject: (e: unknown) => void };
      const done = new Promise<void>((resolve, reject) => {
        settle = { resolve, reject };
      });
      let ready!: () => void;
      const readyP = new Promise<void>((r) => {
        ready = r;
      });
      const opened: Promise<{ txError?: unknown }> = tx(
        async (exec) => {
          channel = exec;
          ready();
          await done;
          return null;
        },
      )
        .then(
          () => ({}),
          (e: unknown) => ({ txError: e }),
        );
      // begin 等待：fn 被调用（通道就绪）或 tx 开启失败（getConnection/SET TRANSACTION 失败）
      const outcome = await Promise.race([
        readyP.then(() => ({ ok: true as const })),
        opened.then((v) => ({ ok: false as const, err: v.txError })),
      ]);
      if (!outcome.ok) throw this.toDriverError(outcome.err);
      return {
        token,
        projectKey: key,
        connId,
        adapter,
        lastAccess,
        run: (stmt, params) =>
          enqueue(chain, async () => {
            if (!channel) throw new DbToolError('DRIVER_ERROR', '事务通道已关闭');
            return (await channel(stmt, params)) as QueryResult | ExecResult;
          }),
        finish: (how) => {
          // 首个 finisher 生效；任务排到链尾等在途语句完成后才提交/回滚
          if (settled) return Promise.resolve();
          settled = true;
          return enqueue(chain, async () => {
            try {
              if (how === 'commit') {
                settle.resolve();
                const v = await opened;
                // commit 路径的 txError 是真实提交失败，必须上抛供审计
                if (v.txError !== undefined) throw v.txError;
              } else {
                // rollback 以 reject 结束 fn：tx 原子实现执行 ROLLBACK 并吞掉回滚自身的
                // 次生错误（适配器语义），占位 reject 原因不是真实故障，不上抛
                settle.reject(new Error('控制台事务回滚'));
                await opened;
              }
            } finally {
              await adapter.close().catch(() => {});
            }
          });
        },
      };
    }

    // —— TxHandle 形态（mysql/pg 系）：begin 即 checkout 粘性连接并执行 BEGIN；
    //    之后适配器把 query/execute 路由到同一连接，exec 直接透传即可。
    await tx.begin();
    return {
      token,
      projectKey: key,
      connId,
      adapter,
      lastAccess,
      run: (stmt, params) =>
        enqueue<QueryResult | ExecResult>(chain, () =>
          SQL_READ_HEADS.has(sqlHead(stmt)) ? adapter.query(stmt, params) : adapter.execute(stmt, params),
        ),
      finish: (how) => {
        // 首个 finisher 生效；任务排到链尾等在途语句完成后才提交/回滚
        if (settled) return Promise.resolve();
        settled = true;
        return enqueue(chain, async () => {
          try {
            if (how === 'commit') await tx.commit();
            else await tx.rollback();
          } finally {
            await adapter.close().catch(() => {});
          }
        });
      },
    };
  }

  /** 空闲 TTL 扫描：超时会话强制回滚（close 适配器）并审计一条超时回滚 */
  private consoleSweep(): void {    const now = Date.now();
    for (const [token, s] of this.consoleSessions) {
      if (now - s.lastAccess <= this.consoleTtlMs) continue;
      this.consoleSessions.delete(token);
      void s
        .finish('rollback')
        // 回收原因放 statement 说明槽：ok:true 的记录不得带 error 槽（矛盾审计）
        .then(() =>
          this.audit(s.projectKey, s.connId, 'console_rollback', 'ROLLBACK（空闲超时自动回收）', 'none', false, true),
        )
        .catch((e: unknown) =>
          this.audit(
            s.projectKey, s.connId, 'console_rollback', 'ROLLBACK', 'none', false, false,
            `空闲超时自动回滚失败: ${this.errText(e)}`,
          ),
        );
    }
  }

  /** 授权变更时回收指定连接的全部控制台事务会话（回滚并 close，不审计——非业务事件） */
  private async dropConsoleSessions(connId: string): Promise<void> {
    for (const [token, s] of this.consoleSessions) {
      if (s.connId !== connId) continue;
      this.consoleSessions.delete(token);
      try {
        await s.finish('rollback');
      } catch {
        // 已断开等场景忽略
      }
    }
  }

  /* -- 数据传输（并行任务） -- */

  /**
   * 读取项目级传输页配置。连接 id 是弱引用：删除连接、撤销授权或目标授权降级为 ro 后，
   * 对应字段就地回退为空，其余选项原样保留。源端 ro 即可，目标端必须 rw（对齐 transferStart）。
   */
  transferConfigGet(projectPath: string | undefined): TransferConfig {
    if (!projectPath || projectPath.trim() === '') return { ...DEFAULT_TRANSFER_CONFIG };
    const key = normalizeProjectKey(projectPath);
    const cfg = this.store.transferConfig.get(key);
    const alive = (id: string, needWrite: boolean): boolean => {
      if (!id) return true;
      if (!this.store.connections.get(id)) return false;
      const mode = this.store.grants.check(key, id);
      return needWrite ? mode === 'rw' : mode !== undefined;
    };
    return {
      ...cfg,
      sourceConnId: alive(cfg.sourceConnId, false) ? cfg.sourceConnId : '',
      targetConnId: alive(cfg.targetConnId, true) ? cfg.targetConnId : '',
    };
  }

  transferConfigSet(projectPath: string | undefined, input: Parameters<typeof normalizeTransferConfig>[0]): { saved: true } {
    const key = assertNonEmpty(projectPath, 'projectPath');
    this.store.transferConfig.set(key, normalizeTransferConfig(input));
    return { saved: true };
  }

  /**
   * 数据锁传输目标侧表校验：表必须在表白名单内且未受日期/抽样规则约束。
   * 源侧不走这里——scoped 连接在 transferStart 开头即整体拒绝作传输源
   * （行级限制无法约束读端自建连接的全量出库），表级校验只服务于目标侧。
   */
  private assertTransferTablesAllowed(
    scope: DataScope | undefined,
    connId: string,
    projectKey: string,
    statement: string,
    database: string | undefined,
    tables: string[],
  ): void {
    if (scope?.level !== 'scoped') return;
    const kind = this.requireConn(connId).meta.kind;
    const db = dbNameFromLocator(kind, database, this.defaultDbFor(connId, kind));
    if (db === undefined || !scopeAllowsDatabase(scope, db)) {
      this.denyLocked(projectKey, connId, 'transfer', statement, '数据锁：传输目标库定位失败或不在当前项目数据范围内');
    }
    for (const t of tables) {
      // 传输表名为裸名（不携带 schema 段）：按库键/ schema 键并集判定可见性（schema 传 undefined）
      if (!scopeAllowsTable(scope, db, undefined, t)) {
        this.denyLocked(projectKey, connId, 'transfer', statement, `数据锁：传输目标表 "${db}.${t}" 不在当前项目数据范围内`);
      }
      if (tableLockKind(scope, db, t) !== undefined) {
        this.denyLocked(projectKey, connId, 'transfer', statement, `数据锁：传输目标表 "${db}.${t}" 受日期/抽样规则约束，不可参与数据传输`);
      }
    }
  }

  /** 运行中的传输任务（taskId → 条目）；终态后保留一个轮询窗口再清除（见 finished 回调） */
  private readonly transferTasks = new Map<string, {
    task: TransferTask;
    sourceConnId: string;
    targetConnId: string;
    projectKey: string;
    statement: string;
  }>();

  async transferStart(
    projectPath: string | undefined,
    input: {
      sourceConnId: string;
      targetConnId: string;
      tables: string[];
      writeMode?: 'insert' | 'ignore' | 'replace' | 'truncate';
      overwriteStructure?: boolean;
      batchSize?: number;
      tableConcurrency?: number;
      shardConcurrency?: number;
      /** 源/目标库与模式定位（BrowsePane 语义；缺省 = 连接默认上下文） */
      sourceDatabase?: string;
      sourceSchema?: string;
      targetDatabase?: string;
      targetSchema?: string;
    },
    challengeId?: string,
  ): Promise<{ taskId: string } | NeedConfirm> {
    const tables = input.tables;
    if (!Array.isArray(tables) || tables.length === 0) {
      throw new DbToolError('INVALID_ARGUMENT', 'tables 必须是非空字符串数组');
    }
    // 编排层按表名反查进度条目：重复名会让两遍传输共享同一进度对象且第二条永久 pending
    if (new Set(tables).size !== tables.length) {
      throw new DbToolError('INVALID_ARGUMENT', 'tables 存在重复表名，请去重后重试');
    }
    if (tables.length > MAX_TRANSFER_TABLES) {
      throw new DbToolError('INVALID_ARGUMENT', `单任务表数超上限（${tables.length} > ${MAX_TRANSFER_TABLES}），请分批传输`);
    }
    const writeMode = input.writeMode ?? 'insert';
    if (writeMode !== 'insert' && writeMode !== 'ignore' && writeMode !== 'replace' && writeMode !== 'truncate') {
      throw new DbToolError('INVALID_ARGUMENT', `writeMode 非法: ${String(writeMode)}（insert/ignore/replace/truncate）`);
    }
    // 源连接只读授权即可（传输读端自建专用连接）；目标连接需写
    const srcAuth = await this.authorize(projectPath, input.sourceConnId, false);
    const dstAuth = await this.authorize(projectPath, input.targetConnId, true);
    const srcKey = srcAuth.key;
    const dstKey = dstAuth.key;
    const source = this.requireConn(input.sourceConnId);
    const target = this.requireConn(input.targetConnId);
    // 定位：optStr 语义（存在则 trim 非空才收，否则忽略）；缺省 = 连接默认上下文
    const optLoc = (v: string | undefined): string | undefined => {
      const s = typeof v === 'string' ? v.trim() : '';
      return s !== '' ? s : undefined;
    };
    const srcDb = optLoc(input.sourceDatabase);
    const srcSchema = optLoc(input.sourceSchema);
    const dstDb = optLoc(input.targetDatabase);
    const dstSchema = optLoc(input.targetSchema);
    // 定位进 statement（start/finish/cancel 三链审计与 challenge 绑定共用一条），
    // 首次生成与带 challengeId 重放同 input 必同值；schema 附着于库（前端联动恒先选库）
    const locSeg = (db: string | undefined, schema: string | undefined): string =>
      db ? (schema ? `${db}.${schema}` : db) : '';
    const locPart = [
      srcDb ? ` 源=${locSeg(srcDb, srcSchema)}` : '',
      dstDb ? ` 目标=${locSeg(dstDb, dstSchema)}` : '',
    ].join('');
    const statement = `数据传输 ${source.meta.kind}(${source.meta.id}) → ${target.meta.kind}(${target.meta.id}) 表[${tables.join(', ')}] 模式=${writeMode}${locPart}`;

    // 数据锁：scoped 连接不可作为传输源——非规则表全量出库没有行级约束面（读端逐表搬运
    // 不经过浏览 50 行上限），部分数据的读取限制会被整表复制绕过；目标侧维持表级校验
    if (srcAuth.scope?.level === 'scoped') {
      this.denyLocked(srcKey, input.sourceConnId, 'transfer', statement, '数据锁：部分数据连接不可作为传输源（行级限制无法约束全量出库）');
    }
    // 锁内目标连接的传输表必须显式在范围内，且受日期/抽样规则的表不可参与——
    // 传输链路不经过浏览/语句闸门，表级校验是目标侧唯一闸口（源侧 scoped 已整体拒绝）
    this.assertTransferTablesAllowed(dstAuth.scope, input.targetConnId, dstKey, statement, dstDb, tables);

    // 危险操作确认（批量建表+写入，对齐 runGuarded 的 danger 分支语义）
    const scope: ChallengeScope = { connId: input.targetConnId, projectKey: dstKey };
    if (!challengeId) {
      const { id: cid } = this.challenges.create(statement, scope);
      this.audit(dstKey, input.targetConnId, 'transfer', statement, 'danger', false, false, 'NEEDS_CONFIRMATION');
      return {
        needConfirmation: true,
        challengeId: cid,
        statement,
        danger: 'danger',
        reason: writeMode === 'truncate'
          ? `【危险】将清空目标库 ${target.meta.kind}(${target.meta.id}) 中 ${tables.length} 张表的全部已有数据，随后重新写入，清空不可恢复，需要确认`
          : `将向目标库 ${target.meta.kind}(${target.meta.id}) 建表并批量写入 ${tables.length} 张表，需要确认`,
      };
    }
    if (!this.challenges.consume(challengeId, statement, scope)) {
      this.audit(dstKey, input.targetConnId, 'transfer', statement, 'danger', false, false, 'INVALID_CHALLENGE');
      throw new DbToolError('INVALID_CHALLENGE', '确认凭据无效（不存在、已使用、已过期或语句已变更），请重新发起');
    }

    // —— 同步段：预算检查 + 注册之间零 await，杜绝并发 start 双过检查（TOCTOU）——
    this.sweepTransferTasks();
    const running = [...this.transferTasks.values()].filter((e) => e.task.snapshot().status === 'running');
    if (running.length >= MAX_TRANSFER_TASKS) {
      throw new DbToolError('INVALID_ARGUMENT', `全局并发传输任务已达上限（${MAX_TRANSFER_TASKS}），请等待既有任务完成`);
    }
    if (running.some((e) => e.targetConnId === input.targetConnId)) {
      throw new DbToolError('INVALID_ARGUMENT', '该目标连接已有传输任务在执行（同目标并发写入会互踩），请等待完成或先取消');
    }
    const task = startTransferTask(source, target, {
      tables,
      writeMode,
      ...(input.batchSize !== undefined ? { batchSize: input.batchSize } : {}),
      ...(input.tableConcurrency !== undefined ? { tableConcurrency: input.tableConcurrency } : {}),
      ...(input.shardConcurrency !== undefined ? { shardConcurrency: input.shardConcurrency } : {}),
      ...(input.overwriteStructure === true ? { overwriteStructure: true } : {}),
      ...(srcDb !== undefined || srcSchema !== undefined ? { sourceDatabase: srcDb, sourceSchema: srcSchema } : {}),
      ...(dstDb !== undefined || dstSchema !== undefined ? { targetDatabase: dstDb, targetSchema: dstSchema } : {}),
      // 传输日志：任务开始/表完成/进度节流/终态逐行落 <我的文档>/DSH/transfer-log.jsonl
      onLog: (ev: {
        type: 'start' | 'table' | 'progress' | 'finish';
        taskId: string;
        status?: string;
        table?: string;
        rows?: number;
        totalRows?: number | null;
        tables?: TransferSnapshot['tables'];
        failures?: TransferSnapshot['failures'];
      }) => {
        this.store.transferLog.append({
          type: ev.type,
          taskId: task.id,
          projectPathKey: dstKey,
          statement,
          ...(ev.status !== undefined ? { status: ev.status } : {}),
          ...(ev.table !== undefined ? { table: ev.table } : {}),
          ...(ev.rows !== undefined ? { rows: ev.rows } : {}),
          ...(ev.totalRows !== undefined ? { totalRows: ev.totalRows } : {}),
          ...(ev.tables !== undefined ? { tables: ev.tables } : {}),
          ...(ev.failures !== undefined ? { failures: ev.failures } : {}),
        });
      },
    });
    this.transferTasks.set(task.id, { task, sourceConnId: input.sourceConnId, targetConnId: input.targetConnId, projectKey: dstKey, statement });
    this.audit(dstKey, input.targetConnId, 'transfer', statement, 'danger', true, true);
    void task.finished.then((s: TransferSnapshot) => {
      const failed = s.failures.length > 0;
      this.audit(dstKey, input.targetConnId, 'transfer_finish', statement, 'danger', true, !failed, failed ? `${s.failures.length} 个分片/表失败` : undefined);
      // 终态不无限滞留 Map：保留一个轮询窗口（前端 800ms 轮询 + 慢网络余量）供拉到
      // 终态快照，之后定时清除；start 时的 sweepTransferTasks 兜底清同一批条目
      setTimeout(() => {
        this.transferTasks.delete(task.id);
      }, TRANSFER_SNAPSHOT_TTL_MS);
    });
    return { taskId: task.id };
  }

  async transferProgress(projectPath: string | undefined, taskId: string): Promise<TransferSnapshot> {
    const entry = this.transferTasks.get(taskId);
    if (!entry) throw new DbToolError('NOT_FOUND', `传输任务不存在或已结束: ${taskId}`);
    // 快照含表清单/行数/错误详情，非公开信息：与数据面接口一致要求项目授权，
    // 且必须与发起项目同 key（taskId 可枚举，不能凭 id 越项目读取）
    const { key } = await this.authorize(projectPath, entry.targetConnId, false);
    if (key !== entry.projectKey) {
      throw new DbToolError('UNAUTHORIZED_PROJECT', `传输任务不属于该项目: ${taskId}`);
    }
    return entry.task.snapshot();
  }

  async transferCancel(projectPath: string | undefined, taskId: string): Promise<{ cancelled: boolean }> {
    const entry = this.transferTasks.get(taskId);
    if (!entry) throw new DbToolError('NOT_FOUND', `传输任务不存在或已结束: ${taskId}`);
    // 取消需对目标连接有写授权（能发起即能取消，授权语义对齐）
    await this.authorize(projectPath, entry.targetConnId, true);
    entry.task.cancel();
    // 取消是影响目标库状态的操作：与 start/finish 同链审计（ok 以 cancelled 语义恒真）
    this.audit(entry.projectKey, entry.targetConnId, 'transfer_cancel', entry.statement, 'danger', true, true);
    return { cancelled: true };
  }

  /** 授权/连接变更时回收该连接参与的传输任务（对齐控制台会话的对称回收；cancel 为协作式，检查点退出） */
  private cancelTransferTasksForConn(connId: string): void {
    for (const entry of this.transferTasks.values()) {
      if (entry.sourceConnId === connId || entry.targetConnId === connId) entry.task.cancel();
    }
  }

  /** 传输历史：最近 n 条任务终态（可选按项目过滤）；对齐审计查询的公开语义 */
  transferHistory(projectPath: string | undefined, limit = 50): ReturnType<DbToolStore['transferLog']['tail']> {
    const n = Math.min(Math.max(1, Math.floor(limit) || 50), 200);
    return projectPath && projectPath.trim() !== ''
      ? this.store.transferLog.tail(n, normalizeProjectKey(projectPath), 'finish')
      : this.store.transferLog.tail(n, undefined, 'finish');
  }

  /** 实时进度：全部运行中任务的快照（可选按项目过滤），供「实时进度」子标签轮询 */
  transferLive(projectPath: string | undefined): Array<{ taskId: string; snapshot: TransferSnapshot }> {
    const key = projectPath && projectPath.trim() !== '' ? normalizeProjectKey(projectPath) : undefined;
    return [...this.transferTasks.entries()]
      .filter(([, e]) => e.task.snapshot().status === 'running' && (!key || e.projectKey === key))
      .map(([taskId, e]) => ({ taskId, snapshot: e.task.snapshot() }));
  }

  /** 传输日志：最近 n 条全事件行（start/表完成/进度/终态），供日志标签实时查看 */
  transferLogTail(projectPath: string | undefined, limit = 200): ReturnType<DbToolStore['transferLog']['tail']> {
    const n = Math.min(Math.max(1, Math.floor(limit) || 200), 2000);
    return projectPath && projectPath.trim() !== ''
      ? this.store.transferLog.tail(n, normalizeProjectKey(projectPath))
      : this.store.transferLog.tail(n);
  }

  /** 清除传输历史：projectPath 给定时只清该项目（前端文案语义），缺省全清。留审计。 */
  transferHistoryClear(projectPath?: string): { removed: number } {
    const key = projectPath && projectPath.trim() !== '' ? normalizeProjectKey(projectPath) : undefined;
    const removed = this.store.transferLog.clear(key);
    this.audit(key ?? '', '', 'transfer_history_clear', key !== undefined ? `清除项目传输历史: ${key}` : '清除全部传输历史', 'none', false, true);
    return { removed };
  }

  /** 清理终态任务（start 时调用；快照仅在 running 期间可查） */
  private sweepTransferTasks(): void {
    for (const [id, entry] of this.transferTasks) {
      if (entry.task.snapshot().status !== 'running') this.transferTasks.delete(id);
    }
  }


  private adapterFor(connId: string, mode: 'ro' | 'rw'): Promise<DatabaseAdapter> {
    const cacheKey = `${connId}@mode=${mode}`;
    let p = this.adapterCache.get(cacheKey);
    if (!p) {
      p = (async () => {
        const rc = this.requireConn(connId);
        const factory = await this.resolver(rc.meta.kind);
        return factory(rc, { mode });
      })().catch((e) => {
        this.adapterCache.delete(cacheKey);
        throw e instanceof DbToolError ? e : this.toDriverError(e);
      });
      this.adapterCache.set(cacheKey, p);
    }
    return p;
  }

  /** guard 主流程：授权+数据锁 → 分类 → challenge → 执行 → 审计 */
  private async runGuarded<T>(args: {
    projectPath: string | undefined;
    connId: string;
    op: 'query' | 'execute';
    statement: string;
    params?: unknown[];
    challengeId?: string;
    database?: string;
    run: (adapter: DatabaseAdapter, params?: unknown[]) => Promise<T>;
    rowsAffected?: (r: T) => number | undefined;
  }): Promise<T | NeedConfirm> {
    const { projectPath, connId, op, statement, challengeId } = args;
    if (args.params !== undefined && !Array.isArray(args.params)) {
      throw new DbToolError('INVALID_ARGUMENT', 'params 必须是数组（绑定参数）');
    }
    const { key, scope, adapter } = await this.authorize(projectPath, connId, op === 'execute');
    // 令牌回填：仅 params 数组中完整匹配 dbtok_ 的字符串；绑定当前项目+连接，
    // 无效/跨域令牌统一 TOKEN_INVALID。SQL/statement 文本内不解引用。
    const resolvedParams = this.resolveTokenParams(args.params, key, connId);
    const kind = adapter.kind;
    // 数据锁语句级闸门（AI 工具/控制台/run_script 共用；challenge 确认不豁免数据锁）
    if (scope?.level === 'scoped') {
      const reason = statementScopeViolation(kind, scope, statement, args.database, this.defaultDbFor(connId, kind), this.defaultSchemaFor(connId, kind));
      if (reason !== undefined) this.denyLocked(key, connId, op, statement, reason);
    }
    const verdict = classifyStatement(kind, statement, op);

    if (verdict.level === 'danger') {
      const scope: ChallengeScope = { connId, projectKey: key };
      if (!challengeId) {
        const { id: cid } = this.challenges.create(statement, scope);
        this.audit(key, connId, op, statement, 'danger', false, false, 'NEEDS_CONFIRMATION');
        return { needConfirmation: true, challengeId: cid, statement, danger: 'danger', reason: verdict.reason ?? '危险操作，需要用户确认' };
      }
      if (!this.challenges.consume(challengeId, statement, scope)) {
        this.audit(key, connId, op, statement, 'danger', false, false, 'INVALID_CHALLENGE');
        throw new DbToolError('INVALID_CHALLENGE', '确认凭据无效（不存在、已使用、已过期或语句已变更），请重新发起');
      }
    }

    try {
      const result = await args.run(adapter, resolvedParams);
      this.audit(key, connId, op, statement, verdict.level as DangerLevel, verdict.level === 'danger', true, undefined, args.rowsAffected?.(result));
      return result;
    } catch (e) {
      this.audit(key, connId, op, statement, verdict.level as DangerLevel, verdict.level === 'danger', false, this.errText(e));
      throw this.toDriverError(e);
    }
  }

  /** 脚本内句柄：NeedConfirm 无法在脚本中交互，转为可还原的 DbToolError */
  private unwrapForScript(r: unknown): unknown {
    if (r && typeof r === 'object' && (r as NeedConfirm).needConfirmation === true) {
      const nc = r as NeedConfirm;
      throw new DbToolError('NEEDS_CONFIRMATION', JSON.stringify(nc));
    }
    return r;
  }

  /**
   * 令牌回填：仅处理 params 顶层数组中完整匹配 dbtok_ 的字符串，按当前 projectKey +
   * connId 解析；无效/过期/跨域一律 TOKEN_INVALID。SQL/statement 文本内不解引用。
   */
  private resolveTokenParams(params: unknown[] | undefined, projectKey: string, connId: string): unknown[] | undefined {
    if (params === undefined) return undefined;
    return params.map((p) => {
      if (typeof p !== 'string' || !TOKEN_PATTERN.test(p)) return p;
      const value = this.tokenVault.resolve(p, { projectKey, connId });
      if (value === undefined) {
        throw new DbToolError('TOKEN_INVALID', '数据令牌无效、已过期或不属于当前项目/连接；请重新查询获取令牌');
      }
      return value;
    });
  }

  /** 模型出口治理审计（handleToolAction 的 egress 回调；当前仅 off 模式触发） */
  recordEgressAudit(projectKey: string, connId: string, statement: string): void {
    this.audit(projectKey, connId, 'egress', statement, 'none', false, true);
  }

  private audit(
    projectPathKey: string,
    connId: string,
    action: string,
    statement: string,
    danger: DangerLevel,
    confirmed: boolean,
    ok: boolean,
    error?: string,
    rowsAffected?: number,
  ): void {
    try {
      this.store.audit.append({
        projectPathKey, connId, action, statement, danger, confirmed, ok,
        ...(error !== undefined ? { error } : {}),
        ...(rowsAffected !== undefined ? { rowsAffected } : {}),
      });
    } catch {
      // 审计失败不阻塞业务（best-effort）
    }
  }

  private errText(e: unknown): string {
    return e instanceof Error ? e.message : String(e);
  }

  private toDriverError(e: unknown): Error {
    if (e instanceof DbToolError) return e;
    return new DbToolError('DRIVER_ERROR', this.errText(e));
  }
}

/** 授权审计的数据锁摘要（只记规模指纹，不落白名单具体内容——审计文件可读但不应成为数据副本） */
function describeScopeAudit(dataScope: unknown): string {
  if (dataScope === undefined || typeof dataScope !== 'object') return '';
  const rec = dataScope as { level?: unknown };
  if (rec.level !== 'scoped') return ' scope=all';
  const ds = dataScope as DataScope;
  const rules = (ds.dateRules?.length ?? 0) + (ds.sampleRules?.length ?? 0);
  const full =
    Object.values(ds.databaseModes ?? {}).filter((m) => m === 'full').length +
    Object.values(ds.schemaModes ?? {}).filter((m) => m === 'full').length +
    Object.values(ds.tables ?? {}).filter((list) => list.some((e) => e.mode === 'full')).length;
  return ` scope=scoped(db:${ds.databases.length},rules:${rules},full:${full})`;
}

/** 表名/注释子串匹配（大小写不敏感，回退路径用；命中转 TableSearchHit） */
function filterTables(list: TableInfo[], keyword: string, database: string): TableSearchHit[] {
  const kw = keyword.toLowerCase();
  return list
    .filter(
      (t) =>
        t.name.toLowerCase().includes(kw) ||
        (t.comment !== undefined && t.comment.toLowerCase().includes(kw)),
    )
    .map((t) => ({ database, name: t.name, type: t.type, comment: t.comment }));
}

/** guard 判定（导出供 HTTP 层/script 入口识别） */
export type { GuardVerdict };

/* ---------------- 模型工具分发层 ---------------- */

export interface ToolActionArgs {
  action: string;
  /** snake_case 为主（与 SSHManager 风格一致），兼容 camelCase */
  conn_id?: string;
  connId?: string;
  sql?: string;
  statement?: string;
  params?: unknown[];
  database?: string;
  table?: string;
  limit?: number;
  offset?: number;
  code?: string;
  challenge_id?: string;
  challengeId?: string;
}

function pick(args: ToolActionArgs, snake: 'conn_id' | 'challenge_id'): string | undefined {
  return args[snake] ?? (snake === 'conn_id' ? args.connId : args.challengeId);
}

/**
 * 工具 action 分发。危险待确认时文本内含确认指引，
 * 提示模型向用户 ask 确认后带 challenge_id 重试。
 * 返回 { text, isError } 对象：harness 工具契约要求结构化结果，
 * isError=true 仅用于被拒/失败；NEEDS_CONFIRMATION 不是失败。
 */
export async function handleToolAction(
  service: DbToolService,
  args: ToolActionArgs,
  projectPath: string,
): Promise<{ text: string; isError: boolean }> {
  const action = args.action;
  const connId = pick(args, 'conn_id');
  const challengeId = pick(args, 'challenge_id');
  const j = (v: unknown) => JSON.stringify(v, null, 2);

  const ok = (t: string): { text: string; isError: boolean } => ({ text: t, isError: false });
  const policy = service.contextPolicy;
  const vault = service.tokenVault;
  const projectKey = projectPath.trim() !== '' ? service.projectKey(projectPath) : '';
  const egressCtx = (extra?: { table?: string; database?: string }): EgressContext => ({
    projectKey,
    connId: connId ?? '',
    ...(extra?.table !== undefined ? { table: extra.table } : {}),
    ...(extra?.database !== undefined ? { database: extra.database } : {}),
    audit: (_auditAction, statement) => service.recordEgressAudit(projectKey, connId ?? '', statement),
  });

  try {
    switch (action) {
      case 'list_connections': {
        // 返回给模型默认最小化：仅 id/kind/name，去掉 safeUrl/host/user/database 等连接细节
        const list = service.listConnections().map((c) => ({
          id: c.id,
          kind: c.kind,
          ...(c.name !== undefined ? { name: c.name } : {}),
        }));
        return ok(j(list));
      }

      case 'query': {
        const conn = requireConn(connId);
        const r = await service.query(projectPath, conn, assertArg(args.sql, 'sql'), args.params, challengeId, args.database);
        const nc = needConfirmText(r);
        if (nc !== null) return ok(nc);
        return ok(j(applyModelEgress(r, policy, vault, egressCtx({ database: args.database }))));
      }

      case 'execute': {
        const conn = requireConn(connId);
        const r = await service.execute(projectPath, conn, assertArg(args.statement ?? args.sql, 'statement'), args.params, challengeId, args.database);
        const nc = needConfirmText(r);
        if (nc !== null) return ok(nc);
        // 回执不含行值；message 可能回显语句字面量，出口统一脱敏
        const receipt = r && typeof r === 'object'
          ? {
              ...(r as unknown as Record<string, unknown>),
              ...(typeof (r as { message?: unknown }).message === 'string'
                ? { message: redactText((r as { message: string }).message) }
                : {}),
            }
          : r;
        return ok(j(receipt));
      }

      case 'schema': {
        const conn = requireConn(connId);
        const ctx = egressCtx({ table: args.table, database: args.database });
        if (args.table) return ok(j(applySchemaEgress(await service.schema(projectPath, conn, args.table, args.database), policy, vault, ctx)));
        if (args.database) return ok(j(applySchemaEgress(await service.tables(projectPath, conn, args.database), policy, vault, ctx)));
        return ok(j(applySchemaEgress(await service.databases(projectPath, conn), policy, vault, ctx)));
      }

      case 'preview': {
        const conn = requireConn(connId);
        const table = assertArg(args.table, 'table');
        const r = await service.preview(projectPath, conn, table, args.limit, args.database, args.offset);
        return ok(j(applyModelEgress(r, policy, vault, egressCtx({ table, database: args.database }))));
      }

      case 'run_script': {
        const conn = requireConn(connId);
        const r = await service.runScript(projectPath, conn, assertArg(args.code, 'code'), challengeId);
        const nc = needConfirmText(r);
        if (nc !== null) return ok(nc);
        // 脚本内部 db.query 回包保持真实；脚本最终返回值在工具出口统一递归治理
        return ok(j(applyModelEgress(r, policy, vault, egressCtx())));
      }

      default:
        throw new DbToolError('INVALID_ARGUMENT', `未知 action: ${action}（可用: list_connections/query/execute/schema/preview/run_script）`);
    }
  } catch (e) {
    const code = e instanceof DbToolError ? e.code : 'DRIVER_ERROR';
    return { text: j({ ok: false, error: redactError(e), code }), isError: true };
  }
}

function requireConn(connId: string | undefined): string {
  if (!connId || connId.trim() === '') throw new DbToolError('INVALID_ARGUMENT', '缺少必填参数: conn_id');
  return connId;
}

function assertArg(v: string | undefined, label: string): string {
  if (!v || v.trim() === '') throw new DbToolError('INVALID_ARGUMENT', `缺少必填参数: ${label}`);
  return v;
}

function needConfirmText(r: unknown): string | null {
  if (!(r && typeof r === 'object' && (r as NeedConfirm).needConfirmation === true)) return null;
  const nc = r as NeedConfirm;
  // 展示给模型/用户的 statement 用脱敏版；challenge 仍绑定 runGuarded 中的原语句
  const shownStatement = redactStatement(nc.statement).text;
  const shownReason = redactText(nc.reason);
  return JSON.stringify({
    ok: false,
    code: 'NEEDS_CONFIRMATION',
    needConfirmation: true,
    challengeId: nc.challengeId,
    statement: shownStatement,
    danger: nc.danger,
    reason: shownReason,
    hint: `该操作危险（${shownReason}）。请先向用户说明并征得确认，用户同意后携带 challenge_id=${nc.challengeId} 重试同一语句；challenge 一次性、5 分钟内有效、绑定本语句。`,
  }, null, 2);
}
