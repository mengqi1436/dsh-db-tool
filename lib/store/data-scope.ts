/**
 * data-scope.ts：数据锁（项目×连接的数据范围）纯逻辑。
 *
 * 管理层（manager.ts）只做编排，全部判定语义集中在这里（可离线单测）：
 *  - normalizeDataScope：配置入参边界校验（HTTP PUT /api/grants 的 dataScope）；
 *  - dbNameFromLocator / schemaFromLocator：浏览定位串（pg/gaussdb/sqlserver 的 "db.schema"）→ 库/schema；
 *  - scopeAllowsDatabase / scopeAllowsTable / tableDataMode / tableLockMark：对象级判定
 *    （读取范围「全部数据/部分数据」按 表 > schema > 库 逐级解析，表级最优先）；
 *  - statementScopeViolation：语句级判定（自由 SQL / Mongo 命令的目标提取 + fail-closed；
 *    全部数据表放开自由 SQL 读取，部分数据表读取一律引导数据浏览；scoped 下写语句回读
 *    （RETURNING/OUTPUT）与会话状态/提权语句（SET/RESET/ALTER SESSION）拒绝）；
 *  - dateRuleFilters：日期窗口折算为绑定参数筛选条件（预览/筛选路径注入）。
 *
 * 安全边界：
 *  - 日期规则值一律走绑定参数（BrowseFilter 契约），列名经 assertIdent（适配器侧二次校验）；
 *  - 语句目标提取自带字面量感知扫描器——guard 的 stripSqlLiterals 会把双引号标识符
 *    连带剥掉（`FROM "secret"` 变成不可见，造成 fail-open），这里独立实现：
 *    字符串字面量跳过、引号标识符保留参与判定；
 *  - 本模块只负责数据锁维度；风险分级（danger/warning + challenge）仍归 guard，
 *    用户确认不豁免数据锁判定。
 */
import type { DbKind } from '../adapters/types.js';
import type { BrowseFilter } from '../adapters/sql-shared/filters.js';

/** 日期行范围规则：每表一条，days（滚动窗口）与 from/to（绝对区间）二选一 */
export interface DateRule {
  database: string;
  table: string;
  column: string;
  /** 滚动窗口天数：服务端按请求时刻动态计算 [now-days, now] */
  days?: number;
  /** 绝对起（ISO 日期/日期时间字符串，缺省 = 不设下界） */
  from?: string;
  /** 绝止（缺省 = 不设上界） */
  to?: string;
}

/** 随机抽样规则：无列，按天冻结抽样 ≤50 行（冻结缓存在服务层，跨天轮换） */
export interface SampleRule {
  database: string;
  table: string;
}

/** 表读取范围模式：full = 读取全部数据（翻页/总数/自由 SQL 读取放开）；partial = 行级受限 */
type DataMode = 'full' | 'partial';

/** 表级范围条目：mode 缺省 = partial（兼容存量 string 形态的表白名单） */
interface TableScopeEntry {
  name: string;
  mode?: DataMode;
}

/** 数据锁配置（grants.json GrantEntry.dataScope）。缺省（undefined）= 全部数据 */
export interface DataScope {
  level: 'all' | 'scoped';
  /** scoped 生效：库名白名单（键空间 = adapter.listDatabases() 的返回值；oracle/dmdb 为 schema 名） */
  databases: string[];
  /** 库级读取模式（键须在 databases 内；缺省 partial）。oracle/dmdb 的「库」即 schema，此层即模式级 */
  databaseModes?: Record<string, DataMode>;
  /** schema 级读取模式（仅 pg/gaussdb/sqlserver 三层命名语义）：键 = "db.schema" */
  schemaModes?: Record<string, DataMode>;
  /** 表级配置：键 = 库（二层语义）或 "db.schema"（三层语义）；值缺省 = 整库/整模式可见（partial） */
  tables?: Record<string, TableScopeEntry[]>;
  /** 日期行范围（关联表按日期筛选）；规则表恒为 partial（规则即行级约束，优先于继承的 full） */
  dateRules?: DateRule[];
  /** 随机抽取（非关联表；与 dateRules 同表互斥） */
  sampleRules?: SampleRule[];
}

/** 配置上限：防手滑把 grants.json 写成兆级（白名单是人工勾选产物，不是数据导出） */
const MAX_SCOPE_DATABASES = 200;
const MAX_SCOPE_TABLES_PER_DB = 2000;
const MAX_SCOPE_RULES = 500;
/** 锁内表用户筛选条件上限：日期窗口折算占 2 个（filterRows 全局上限 8） */
export const MAX_LOCKED_USER_FILTERS = 6;
/** 锁内表单次读取行数上限（复用 preview 服务端钳制口径；offset>0 一律拒绝） */
export const LOCKED_ROW_LIMIT = 50;

/* ---------------- 配置归一 ---------------- */

function isStr(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '';
}

function isMode(v: unknown): v is DataMode {
  return v === 'full' || v === 'partial';
}

function dedupeTrim(list: unknown, label: string, cap: number): string[] {
  if (!Array.isArray(list)) throw new Error(`${label}必须是字符串数组`);
  if (list.length > cap) throw new Error(`${label}超过 ${cap} 项上限`);
  const out: string[] = [];
  for (const item of list) {
    if (!isStr(item)) throw new Error(`${label}必须是字符串数组`);
    const s = item.trim();
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

/**
 * 表清单归一：接受存量 string 形态（= partial）与 { name, mode? } 条目形态。
 * mode 缺省不落字段（partial 为全局缺省）；非法 mode 直接抛错，绝不静默修正。
 */
function dedupeTableEntries(list: unknown, label: string, cap: number): TableScopeEntry[] {
  if (!Array.isArray(list)) throw new Error(`${label}必须是字符串或 {name, mode} 对象数组`);
  if (list.length > cap) throw new Error(`${label}超过 ${cap} 项上限`);
  const out: TableScopeEntry[] = [];
  for (const item of list) {
    let name: string;
    let mode: DataMode | undefined;
    if (isStr(item)) {
      name = item.trim();
    } else if (typeof item === 'object' && item !== null && !Array.isArray(item)) {
      const rec = item as Record<string, unknown>;
      if (!isStr(rec['name'])) throw new Error(`${label}条目缺少 name`);
      name = rec['name'].trim();
      if (rec['mode'] !== undefined && rec['mode'] !== null) {
        if (!isMode(rec['mode'])) throw new Error(`${label}条目 mode 必须是 full 或 partial`);
        mode = rec['mode'];
      }
    } else {
      throw new Error(`${label}必须是字符串或 {name, mode} 对象数组`);
    }
    if (out.some((e) => e.name === name)) continue;
    out.push(mode !== undefined ? { name, mode } : { name });
  }
  return out;
}

/** 库/schema 级读取模式归一：值只允许 full/partial，键集上限随 databases */
function dedupeModes(raw: unknown, label: string, cap: number): Record<string, DataMode> | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${label}必须是对象`);
  const keys = Object.keys(raw as Record<string, unknown>);
  if (keys.length > cap) throw new Error(`${label}超过 ${cap} 个键上限`);
  const out: Record<string, DataMode> = {};
  for (const k of keys) {
    if (!isStr(k)) throw new Error(`${label}的键必须是字符串`);
    const v = (raw as Record<string, unknown>)[k];
    if (!isMode(v)) throw new Error(`${label}["${k}"] 必须是 full 或 partial`);
    out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** ISO 日期/日期时间前缀校验（完整合法性交给数据库绑定时报错；这里只挡明显非日期串） */
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}([T\s]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

function dateBound(v: unknown, label: string): string | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  if (!isStr(v)) throw new Error(`日期规则${label}必须是字符串`);
  const s = v.trim();
  if (!ISO_DATE_RE.test(s)) throw new Error(`日期规则${label}必须是 ISO 日期（YYYY-MM-DD 或日期时间）`);
  return s;
}

/**
 * 归一并校验 dataScope 配置。任何结构非法都直接抛 Error（HTTP 层转 INVALID_ARGUMENT），
 * 绝不静默修正——锁配置是安全边界，宁可报错不可猜。
 *
 * schemaCapable：连接是否具备独立 schema 层（pg/gaussdb/sqlserver）。已知 kind 不具备时，
 * "db.schema" 形态的表键与 schemaModes 一律拒绝——避免「配置了但永远匹配不上」的静默失效
 * （在 mysql/mongo 上这类键不可见也不生效，属配置事故）。kind 未知（undefined）时不检查。
 */
export function normalizeDataScope(input: unknown, schemaCapable?: boolean): DataScope {
  if (input === undefined || input === null) throw new Error('dataScope 不能为空');
  if (typeof input !== 'object' || Array.isArray(input)) throw new Error('dataScope 必须是对象');
  const rec = input as Record<string, unknown>;
  const level = rec['level'];
  if (level !== 'all' && level !== 'scoped') throw new Error('dataScope.level 必须是 all 或 scoped');
  if (level === 'all') return { level: 'all', databases: [] };

  const databases = dedupeTrim(rec['databases'], 'dataScope.databases', MAX_SCOPE_DATABASES);

  // 库级读取模式（缺省 partial）：键必须在 databases 内
  const databaseModes = dedupeModes(rec['databaseModes'], 'dataScope.databaseModes', MAX_SCOPE_DATABASES);
  if (databaseModes !== undefined) {
    for (const db of Object.keys(databaseModes)) {
      if (!databases.includes(db)) throw new Error(`dataScope.databaseModes 含未授权库 "${db}"（库须先列入 databases）`);
    }
  }

  // schema 级读取模式：键必须是 "db.schema"（含点号），db 段须在 databases 内
  const schemaModes = dedupeModes(rec['schemaModes'], 'dataScope.schemaModes', MAX_SCOPE_DATABASES);
  if (schemaModes !== undefined) {
    if (schemaCapable === false) throw new Error('dataScope.schemaModes 仅支持带 schema 层的连接（postgresql/gaussdb/sqlserver）');
    for (const key of Object.keys(schemaModes)) {
      const dot = key.indexOf('.');
      if (dot <= 0 || dot === key.length - 1) throw new Error(`dataScope.schemaModes 的键必须是 "db.schema" 形态：${key}`);
      if (!databases.includes(key.slice(0, dot))) {
        throw new Error(`dataScope.schemaModes 含未授权库 "${key.slice(0, dot)}"（库须先列入 databases）`);
      }
    }
  }

  // 表级白名单：键 = 库名或 "db.schema"（三层语义）；值 = 表条目数组；缺省 = 整库/整模式可见
  let tables: Record<string, TableScopeEntry[]> | undefined;
  const tablesRaw = rec['tables'];
  if (tablesRaw !== undefined && tablesRaw !== null) {
    if (typeof tablesRaw !== 'object' || Array.isArray(tablesRaw)) throw new Error('dataScope.tables 必须是对象');
    tables = {};
    const keys = Object.keys(tablesRaw as Record<string, unknown>);
    if (keys.length > MAX_SCOPE_DATABASES) throw new Error(`dataScope.tables 超过 ${MAX_SCOPE_DATABASES} 个库上限`);
    for (const key of keys) {
      if (!isStr(key)) throw new Error('dataScope.tables 的键必须是库名或 "db.schema"');
      const dot = key.indexOf('.');
      if (dot === 0 || dot === key.length - 1) throw new Error(`dataScope.tables 的键必须是 "db.schema" 形态：${key}`);
      const list = dedupeTableEntries((tablesRaw as Record<string, unknown>)[key], 'dataScope.tables 值', MAX_SCOPE_TABLES_PER_DB);
      if (list.length === 0) throw new Error(`dataScope.tables["${key}"] 不能为空数组（删除该键即整库可见）`);
      const dbPart = dot >= 0 ? key.slice(0, dot) : key;
      if (!databases.includes(dbPart)) throw new Error(`dataScope.tables 含未授权库 "${dbPart}"（库须先列入 databases）`);
      if (dot >= 0 && schemaCapable === false) {
        throw new Error(`dataScope.tables 键 "${key}" 带 schema 段：该连接类型无 schema 层，请直接用库名 "${dbPart}"`);
      }
      tables[key] = list;
    }
  }

  // 规则（日期/抽样）：目标表必须已在可见范围内；同表二选一、不得重复；规则表恒 partial
  const dateRules: DateRule[] = [];
  const sampleRules: SampleRule[] = [];
  const ruleCount = (v: unknown): number => (Array.isArray(v) ? v.length : 0);
  if (ruleCount(rec['dateRules']) + ruleCount(rec['sampleRules']) > MAX_SCOPE_RULES) {
    throw new Error(`dataScope 规则总数超过 ${MAX_SCOPE_RULES} 条上限`);
  }
  const seen = new Set<string>();
  // 规则目标是 schema 盲匹配（r.database + r.table 裸名）：库级清单与该库全部 schema 键的清单并集内可见即可
  const ruleTargetVisible = (db: string, table: string): boolean => {
    if (tables === undefined) return true;
    if (tables[db]?.some((e) => e.name === table)) return true;
    return Object.keys(tables).some((k) => k.startsWith(`${db}.`) && tables![k]!.some((e) => e.name === table));
  };
  const checkRuleTarget = (db: string, table: string): void => {
    if (!databases.includes(db)) throw new Error(`规则目标库 "${db}" 未列入 databases`);
    if (!ruleTargetVisible(db, table)) {
      throw new Error(`规则目标表 "${db}.${table}" 不在表白名单内`);
    }
    // 显式 full 与行级规则同级矛盾：规则必胜（partial），配置必须如实表达，拒绝静默降级
    const fullEntry = tables !== undefined && (tables[db]?.some((e) => e.name === table && e.mode === 'full') ||
      Object.keys(tables).some((k) => k.startsWith(`${db}.`) && tables![k]!.some((e) => e.name === table && e.mode === 'full')));
    if (fullEntry) throw new Error(`规则目标表 "${db}.${table}" 已配置为全部数据（mode:full），与日期/抽样规则矛盾`);
    const key = `${db}.${table}`;
    if (seen.has(key)) throw new Error(`表 "${key}" 配置了重复规则（日期/抽样每表一条）`);
    seen.add(key);
  };
  if (rec['dateRules'] !== undefined && rec['dateRules'] !== null) {
    if (!Array.isArray(rec['dateRules'])) throw new Error('dataScope.dateRules 必须是数组');
    for (const raw of rec['dateRules']) {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('日期规则必须是对象');
      const r = raw as Record<string, unknown>;
      if (!isStr(r['database']) || !isStr(r['table']) || !isStr(r['column'])) {
        throw new Error('日期规则必须有 database/table/column');
      }
      const daysRaw = r['days'];
      let days: number | undefined;
      if (daysRaw !== undefined && daysRaw !== null && daysRaw !== '') {
        const n = Number(daysRaw);
        if (!Number.isInteger(n) || n <= 0 || n > 36500) throw new Error('日期规则 days 必须是 1..36500 的整数');
        days = n;
      }
      const from = dateBound(r['from'], 'from');
      const to = dateBound(r['to'], 'to');
      if (days === undefined && from === undefined && to === undefined) {
        throw new Error('日期规则必须提供 days（滚动窗口）或 from/to（绝对区间）');
      }
      if (days !== undefined && (from !== undefined || to !== undefined)) {
        throw new Error('日期规则 days 与 from/to 二选一');
      }
      const rule: DateRule = {
        database: r['database'].trim(),
        table: r['table'].trim(),
        column: r['column'].trim(),
        ...(days !== undefined ? { days } : {}),
        ...(from !== undefined ? { from } : {}),
        ...(to !== undefined ? { to } : {}),
      };
      checkRuleTarget(rule.database, rule.table);
      dateRules.push(rule);
    }
  }
  if (rec['sampleRules'] !== undefined && rec['sampleRules'] !== null) {
    if (!Array.isArray(rec['sampleRules'])) throw new Error('dataScope.sampleRules 必须是数组');
    for (const raw of rec['sampleRules']) {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('抽样规则必须是对象');
      const r = raw as Record<string, unknown>;
      if (!isStr(r['database']) || !isStr(r['table'])) throw new Error('抽样规则必须有 database/table');
      const rule: SampleRule = { database: r['database'].trim(), table: r['table'].trim() };
      checkRuleTarget(rule.database, rule.table);
      sampleRules.push(rule);
    }
  }

  return {
    level: 'scoped',
    databases,
    ...(databaseModes !== undefined ? { databaseModes } : {}),
    ...(schemaModes !== undefined ? { schemaModes } : {}),
    ...(tables !== undefined ? { tables } : {}),
    ...(dateRules.length > 0 ? { dateRules } : {}),
    ...(sampleRules.length > 0 ? { sampleRules } : {}),
  };
}

/* ---------------- 定位与对象判定 ---------------- */

/**
 * 浏览定位串/查询 database 参数 → listDatabases 键空间的库名。
 * pg/gaussdb：入参为 "db.schema"（取 db 段）/"schema"（当前库）/空（当前库）；
 * mysql/sqlserver/mongodb：入参即库名；oracle/dmdb：入参为 owner（schema 名，
 * listDatabases 返回的即 schema 名）；空时回退 defaultDb（连接默认上下文）。
 * 返回 undefined = 无法定位（URL 连接未带默认库且未显式指定）——调用方 fail-closed 拒绝。
 */
export function dbNameFromLocator(kind: DbKind, locator: string | undefined, defaultDb: string | undefined): string | undefined {
  const l = typeof locator === 'string' && locator.trim() !== '' ? locator.trim() : undefined;
  if (kind === 'postgresql' || kind === 'gaussdb') {
    if (l === undefined) return defaultDb;
    const dot = l.indexOf('.');
    return dot >= 0 ? l.slice(0, dot) : defaultDb;
  }
  if (kind === 'sqlite') {
    // SQLite 单库硬编码 'main'（适配器 listDatabases 契约），database 参数本就被忽略
    return l ?? defaultDb ?? 'main';
  }
  if (kind === 'sqlserver') {
    // sqlserver 浏览定位串与 pg 同形 "db.schema"（适配器 parseBrowseTarget 按第一个点切分）；
    // 此前整串当库名导致 scoped 连接上 schema 层浏览恒被拒，这里对齐适配器语义
    if (l === undefined) return defaultDb;
    const dot = l.indexOf('.');
    return dot >= 0 ? l.slice(0, dot) : l;
  }
  return l ?? defaultDb;
}

/**
 * 浏览定位串/查询 database 参数 → 库内 schema 名（仅三层命名语义的 kind）。
 * pg/gaussdb/sqlserver："db.schema" 取 schema 段；裸名 = 当前/默认库的 schema；
 * 其余 kind 无独立 schema 层，恒 undefined（oracle/dmdb 的 schema 即库维度本身）。
 */
export function schemaFromLocator(kind: DbKind, locator: string | undefined): string | undefined {
  if (kind !== 'postgresql' && kind !== 'gaussdb' && kind !== 'sqlserver') return undefined;
  const l = typeof locator === 'string' && locator.trim() !== '' ? locator.trim() : undefined;
  if (l === undefined) return undefined;
  const dot = l.indexOf('.');
  return dot >= 0 ? l.slice(dot + 1) : l;
}

/** 库级判定：scoped 且库名不在白名单 → false。scope 缺省（全部数据）恒 true */
export function scopeAllowsDatabase(scope: DataScope | undefined, db: string | undefined): boolean {
  if (scope === undefined || scope.level !== 'scoped') return true;
  if (db === undefined) return false;
  return scope.databases.includes(db);
}

/** 表清单的生效键：三层语义带 schema 时优先 "db.schema" 键（nearest-key-wins），回退库键 */
function tableEntries(scope: DataScope, db: string | undefined, schema: string | undefined): TableScopeEntry[] | undefined {
  if (scope.tables === undefined) return undefined;
  if (schema !== undefined && db !== undefined) {
    const scopedList = scope.tables[`${db}.${schema}`];
    if (scopedList !== undefined) return scopedList;
  }
  return scope.tables[db ?? ''];
}

/** 表级判定：库可见的前提下，按 schema 键 → 库键回退查表白名单（缺省整库可见） */
export function scopeAllowsTable(scope: DataScope | undefined, db: string | undefined, schema: string | undefined, table: string): boolean {
  if (!scopeAllowsDatabase(scope, db)) return false;
  if (scope === undefined || scope.level !== 'scoped') return true;
  const list = tableEntries(scope, db, schema);
  if (list === undefined) return true;
  return list.some((e) => e.name === table);
}

/** schema 级操作（CREATE/DROP/ALTER SCHEMA，三层命名 kind）：schema 模式优先，其次库模式，仅 full 放行（缺省/partial 收紧）。 */
export function scopeAllowsSchema(scope: DataScope | undefined, db: string | undefined, schema: string): boolean {
  if (!scopeAllowsDatabase(scope, db)) return false;
  if (scope === undefined || scope.level !== 'scoped') return true;
  const schemaMode = db !== undefined ? scope.schemaModes?.[`${db}.${schema}`] : undefined;
  if (schemaMode !== undefined) return schemaMode === 'full';
  const dbMode = db !== undefined ? scope.databaseModes?.[db] : undefined;
  return dbMode === 'full';
}

/** 表的锁规则：抽样优先于日期（配置层已互斥，这里防御性再判）；无规则返回 undefined。
 *  规则按裸名匹配（r.database + r.table，schema 盲）——规则只会收紧范围，盲匹配不构成放行面 */
export function tableLockKind(scope: DataScope | undefined, db: string | undefined, table: string): 'date' | 'sample' | undefined {
  if (scope === undefined || scope.level !== 'scoped') return undefined;
  const key = `${db ?? ''}.${table}`;
  if (scope.sampleRules?.some((r) => `${r.database}.${r.table}` === key)) return 'sample';
  if (scope.dateRules?.some((r) => `${r.database}.${r.table}` === key)) return 'date';
  return undefined;
}

/**
 * 表的生效读取范围：表级显式 mode > schema 级 > 库级 > partial（缺省收紧）。
 * 规则表恒 partial（规则即行级约束，优先于继承的 full）。未配置锁 = full（全部数据）。
 */
export function tableDataMode(scope: DataScope | undefined, db: string | undefined, schema: string | undefined, table: string): DataMode {
  if (scope === undefined || scope.level !== 'scoped') return 'full';
  if (tableLockKind(scope, db, table) !== undefined) return 'partial';
  const entry = tableEntries(scope, db, schema)?.find((e) => e.name === table);
  if (entry?.mode !== undefined) return entry.mode;
  const schemaMode = schema !== undefined && db !== undefined ? scope.schemaModes?.[`${db}.${schema}`] : undefined;
  if (schemaMode !== undefined) return schemaMode;
  const dbMode = db !== undefined ? scope.databaseModes?.[db] : undefined;
  if (dbMode !== undefined) return dbMode;
  return 'partial';
}

/** tables() 的 locked 标记：full 表无标记（浏览端按普通表分页/计数）；partial 表 = date/sample/cap */
export function tableLockMark(scope: DataScope | undefined, db: string | undefined, schema: string | undefined, table: string): 'date' | 'sample' | 'cap' | undefined {
  if (scope === undefined || scope.level !== 'scoped') return undefined;
  if (tableDataMode(scope, db, schema, table) !== 'partial') return undefined;
  return tableLockKind(scope, db, table) ?? 'cap';
}

/* ---------------- 日期窗口折算 ---------------- */

/**
 * 日期规则 → 绑定参数筛选条件（ge/le，值一律绑定，与 browse 筛选同契约）。
 * days 为滚动窗口：[now-days, now]，按请求时刻动态计算，永不过期失效。
 */
export function dateRuleFilters(rule: DateRule, now: Date = new Date()): BrowseFilter[] {
  const out: BrowseFilter[] = [];
  let ge: string | undefined;
  let le: string | undefined;
  if (rule.days !== undefined) {
    ge = new Date(now.getTime() - rule.days * 86_400_000).toISOString();
    le = now.toISOString();
  } else {
    ge = rule.from;
    le = rule.to;
  }
  if (ge !== undefined) out.push({ column: rule.column, op: 'ge', value: ge });
  if (le !== undefined) out.push({ column: rule.column, op: 'le', value: le });
  return out;
}

/* ---------------- 语句目标提取（自由 SQL / Mongo 命令） ---------------- */

interface SqlTargets {
  /** 首个关键字（lowercase；空串 = 无法解析） */
  head: string;
  /** 表引用（可能带库/owner 前缀的点分名；CTE 名与函数形态已排除） */
  tables: string[];
  /** USE / DROP DATABASE 类库名引用 */
  databases: string[];
  /** CREATE/DROP/ALTER SCHEMA 类模式名引用 */
  schemas: string[];
  /** 出现跨库/外部数据源通道（OPENQUERY/OPENROWSET/dblink 等）——目标在远端字符串里，静态不可知 */
  remoteAccess: boolean;
  /** 出现存储过程调用（CALL/EXEC/EXECUTE）——过程体可读任意表，锁内 fail-closed */
  procCall: boolean;
  /** 词法扫描命中 RETURNING 关键字（跳过字符串字面量与注释；仅部分方言支持） */
  returning: boolean;
  /** 词法扫描命中 OUTPUT 关键字（仅 SQL Server 写语句回读子句使用） */
  output: boolean;
  /** 语句为 ALTER SESSION（Oracle/DM 会话状态切换） */
  alterSession: boolean;
}

/** 提取目标的关键字：其后（点分链）视为对象引用 */
const SQL_TARGET_KEYWORDS: ReadonlySet<string> = new Set([
  'from', 'join', 'into', 'update', 'table', 'database', 'schema', 'use',
  'truncate', 'create', 'drop', 'alter',
]);

/** 存储过程调用：锁内连接 fail-closed */
const SQL_PROC_KEYWORDS: ReadonlySet<string> = new Set(['call', 'exec', 'execute']);

/** 自由读取语句头（SELECT/WITH）：范围内表的单条读取行数无法静态约束，scoped 下一律拒绝 */
const SQL_READ_STATEMENT_HEADS: ReadonlySet<string> = new Set(['select', 'with']);

/** 写语句头（UPDATE/DELETE/INSERT）：scoped 下携带回读子句时受行级范围约束 */
const SQL_WRITE_STATEMENT_HEADS: ReadonlySet<string> = new Set(['insert', 'update', 'delete']);

/** 支持 RETURNING 的方言（SQL Server 走 OUTPUT，不在此列） */
const SQL_RETURNING_KINDS: ReadonlySet<DbKind> = new Set(['postgresql', 'gaussdb', 'sqlite']);

/** 会话状态/提权语句头：scoped 下一律拒绝（SET/RESET 全族 + ALTER SESSION） */
const SQL_SESSION_STATE_HEADS: ReadonlySet<string> = new Set(['set', 'reset']);

/** 语句头出现即锁内拒绝：结构发现走 schema 接口（已按范围过滤），SHOW/DESC 直查会漏白名单外对象名 */
const SQL_DENIED_HEADS: ReadonlySet<string> = new Set(['show', 'describe', 'desc', 'table']);

/** 跨库/外部数据源通道 token（大小写不敏感，裸名匹配） */
const SQL_REMOTE_TOKENS: ReadonlySet<string> = new Set(['openquery', 'openrowset', 'opendatasource', 'dblink', 'dblink_build', 'postgres_fdw']);

/** Oracle/DM 哑表：SELECT 1 FROM DUAL 无目标语义 */
const SQL_PSEUDO_TABLES: ReadonlySet<string> = new Set(['dual']);

/** 中断目标链的普通关键字（别名/子句/表达式连接词；命中即结束当前链） */
const SQL_STOPWORDS: ReadonlySet<string> = new Set([
  'as', 'on', 'set', 'where', 'values', 'select', 'exists', 'when', 'then', 'else', 'case', 'end',
  'by', 'having', 'limit', 'offset', 'fetch', 'rows', 'only', 'returning', 'window', 'using',
  'is', 'not', 'and', 'or', 'in', 'like', 'between', 'order', 'group', 'union', 'minus',
  'except', 'intersect', 'all', 'distinct', 'top', 'first', 'next', 'output', 'default',
  'for', 'of', 'natural', 'inner', 'outer', 'left', 'right', 'full', 'cross', 'if', 'over',
  'partition', 'asc', 'desc', 'no', 'action', 'cascade', 'constraint', 'primary', 'foreign',
  'references', 'check', 'unique', 'index', 'key', 'column', 'columns', 'comment',
  'recursive', 'lateral', 'apply', 'row', 'rowid',
]);

/** 逗号重臂的对象清单关键字（depth 0 时逗号后续收目标：FROM t1, t2 / WITH a, b / UPDATE t1, t2） */
const SQL_LIST_KEYWORDS: ReadonlySet<string> = new Set(['from', 'update', 'with', 'table', 'truncate', 'drop', 'show']);

/** 子句头：进入新子句即终止对象清单上下文（逗号不再重臂——ORDER BY a, b 的 b 不是表） */
const SQL_CLAUSE_HEADS: ReadonlySet<string> = new Set([
  'select', 'insert', 'delete', 'where', 'order', 'group', 'having', 'limit', 'offset',
  'values', 'set', 'returning', 'window', 'union', 'minus', 'except', 'intersect', 'on',
]);

const BARE_IDENT_RE = /[A-Za-z0-9_$\u4e00-\u9fff#]/;

interface Tok {
  text: string;
  quoted: boolean;
  fn: boolean;
  /** 括号深度（'(' 后递增；用于区分 FROM 表清单逗号与列清单逗号） */
  depth: number;
}

/**
 * 自由 SQL 目标提取（字面量感知）：
 *  - 跳过行注释（-- / 行首 #）、块注释、字符串字面量（'...' 含 '' 转义与 N 前缀）；
 *  - 标识符支持裸名、反引号、双引号、方括号（含内部转义）；
 *  - 目标关键字后的点分链记为对象；紧跟 '(' 的标识符视为函数调用跳过；
 *  - WITH 定义的 CTE 名排除（引用 CTE 不算真实表；SQL 语义中 CTE 同名遮蔽真实表，
 *    故按名排除是正确的，不会 fail-open）；
 *  - 括号深度 0 的逗号重新武装对象期待（FROM t1, t2 表清单），括号内逗号不重臂
 *    （INSERT INTO t (a,b) 的列清单不会误捕获）。
 */
export function extractSqlTargets(statement: string): SqlTargets {
  const tokens: Tok[] = [];
  const n = statement.length;
  const isBare = (ch: string): boolean => BARE_IDENT_RE.test(ch);

  let i = 0;
  let depth = 0;
  while (i < n) {
    const ch = statement[i]!;
    // 注释（行首/空白后的 #；裸标识符内的 # 属于标识符字符）
    if (ch === '-' && statement[i + 1] === '-') {
      while (i < n && statement[i] !== '\n') i++;
      continue;
    }
    if (ch === '#' && (i === 0 || !isBare(statement[i - 1] ?? ''))) {
      while (i < n && statement[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && statement[i + 1] === '*') {
      i += 2;
      while (i < n && !(statement[i] === '*' && statement[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    // 括号深度
    if (ch === '(') { depth++; i++; continue; }
    if (ch === ')') { if (depth > 0) depth--; i++; continue; }
    // 字符串字面量（'...' / N'...'）：整体跳过
    if (ch === "'" || (ch === 'N' || ch === 'n') && statement[i + 1] === "'") {
      i = (ch === "'" ? i : i + 1) + 1;
      while (i < n) {
        if (statement[i] === "'" && statement[i + 1] === "'") { i += 2; continue; }
        if (statement[i] === "'") { i++; break; }
        i++;
      }
      continue;
    }
    // 逗号（带深度，供表清单重臂判定）与点号（点分链续接标记）
    if (ch === ',') { tokens.push({ text: ',', quoted: false, fn: false, depth }); i++; continue; }
    if (ch === '.') { tokens.push({ text: '.', quoted: false, fn: false, depth }); i++; continue; }
    // 标识符
    if (ch === '`' || ch === '"' || ch === '[' || isBare(ch)) {
      const quoted = ch === '`' || ch === '"' || ch === '[';
      const close = ch === '[' ? ']' : ch;
      let text = '';
      if (!quoted) {
        while (i < n && isBare(statement[i]!)) { text += statement[i]!; i++; }
      } else {
        i++;
        while (i < n) {
          if (statement[i] === close && statement[i + 1] === close) { text += close; i += 2; continue; }
          if (statement[i] === close) { i++; break; }
          text += statement[i]!;
          i++;
        }
      }
      // 紧跟 '(' 视为函数调用候选（generate_series(1,10) / count(*)）——是否跳过由
      // 合并阶段按关键字判定（INTO/TABLE 后的 `t (` 是列清单，对象仍是真实目标）
      let j = i;
      while (j < n && (statement[j] === ' ' || statement[j] === '\n' || statement[j] === '\t' || statement[j] === '\r')) j++;
      tokens.push({ text, quoted, fn: statement[j] === '(', depth });
      continue;
    }
    i++;
  }

  // —— 点分链合并与目标路由 ——
  const tables: string[] = [];
  const databases: string[] = [];
  const schemas: string[] = [];
  const cteNames = new Set<string>();
  let remoteAccess = false;
  let procCall = false;
  let head = '';
  let returning = false;
  let output = false;
  let alterSession = false;
  let prevKeyword = '';
  let clauseKw = ''; // 对象清单上下文（逗号重臂用；别名 flush 不清、子句头清）
  let expectObject = false;
  let chain: string[] = [];
  let pendingDot = false; // 刚消费过点号：下一个标识符并入点分链（别名不走此路）

  const flush = (): void => {
    if (chain.length > 0) {
      const name = chain.join('.');
      if (prevKeyword === 'with') cteNames.add(name.toLowerCase());
      else if (prevKeyword === 'database' || prevKeyword === 'use') databases.push(name);
      else if (prevKeyword === 'schema') schemas.push(name);
      else if (!SQL_PSEUDO_TABLES.has(chain[chain.length - 1]!.toLowerCase())) tables.push(name);
    }
    chain = [];
    pendingDot = false;
    prevKeyword = '';
    expectObject = false;
  };

  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t]!;
    const lower = tok.text.toLowerCase();
    if (t === 0 && !tok.quoted && head === '') head = lower;
    // 写语句回读/会话状态关键字：仅非引号 token（字面量与注释已被词法阶段跳过）
    if (!tok.quoted) {
      if (lower === 'returning') returning = true;
      if (lower === 'output') output = true;
      if (head === 'alter' && t === 1 && lower === 'session') alterSession = true;
    }

    if (!tok.quoted && SQL_REMOTE_TOKENS.has(lower)) { remoteAccess = true; continue; }
    if (!tok.quoted && SQL_PROC_KEYWORDS.has(lower)) { flush(); procCall = true; continue; }
    // WITH RECURSIVE（pg/oracle 递归 CTE）：transparent，保住 with 上下文
    if (!tok.quoted && lower === 'recursive' && prevKeyword === 'with') continue;
    if (!tok.quoted && (SQL_TARGET_KEYWORDS.has(lower) || lower === 'with' || lower === 'show')) {
      // DROP SCHEMA a, b（PG 多名称清单）：逗号续收的下一个名称仍是 schema
      const dropSchemaList = lower === 'schema' && prevKeyword === 'drop' && clauseKw === 'drop';
      flush();
      prevKeyword = lower;
      if (SQL_LIST_KEYWORDS.has(lower)) clauseKw = lower;
      else if (dropSchemaList) clauseKw = 'schema';
      expectObject = true;
      continue;
    }
    // IF [NOT] EXISTS 是 SCHEMA 目标的修饰而非目标本身（CREATE/DROP SCHEMA IF [NOT] EXISTS s）：
    // 期待对象时跳过，s 仍是紧随其后的真实目标（仅限 schema 上下文，其它目标提取行为保持不变）
    if (!tok.quoted && expectObject && prevKeyword === 'schema' && (lower === 'if' || lower === 'not' || lower === 'exists')) continue;
    // SCHEMA 的 AUTHORIZATION：尚未取到 schema 名时（PG/Oracle 的 CREATE SCHEMA AUTHORIZATION role）
    // 其后的名称就是 schema 名；已取到名称时（CREATE SCHEMA s AUTHORIZATION owner）owner 不是目标
    if (!tok.quoted && lower === 'authorization' && prevKeyword === 'schema') {
      if (chain.length > 0) flush();
      continue;
    }
    if (!tok.quoted && SQL_STOPWORDS.has(lower)) {
      flush();
      if (SQL_CLAUSE_HEADS.has(lower)) clauseKw = '';
      continue;
    }
    if (tok.text === '.') {
      // 点号续链；链为空时的孤立点号（数字字面量小数点等）直接忽略
      if (chain.length > 0) pendingDot = true;
      continue;
    }
    if (tok.text === ',') {
      // 括号深度 0 的逗号在对象清单关键字后重臂（FROM t1, t2 / WITH a, b）；
      // flush 不清 clauseKw，别名/子句头分别接管清空时机
      flush();
      if (tok.depth === 0 && clauseKw !== '') {
        prevKeyword = clauseKw;
        expectObject = true;
      }
      continue;
    }
    if (expectObject || (pendingDot && chain.length > 0)) {
      // 函数调用形态仅在 FROM/JOIN 起链时跳过（FROM generate_series(...)）；
      // INTO/TABLE 后的 `t (` 是列清单，t 仍是真实目标（INSERT INTO t (a,b) 必须捕获）；
      // 点分中段的 fn 形态（db.func()）按函数排除（fail-closed）
      if (tok.fn && chain.length === 0 && (prevKeyword === 'from' || prevKeyword === 'join')) {
        flush();
        continue;
      }
      // 点分链一律收为目标：`db.func(...)` 形态在白名单判定中 fail-closed（链式函数
      // 不是白名单对象即拒绝）；不再用 fn 标记排除——`INTO db.t (` 的列清单会误伤
      chain.push(tok.text);
      pendingDot = false;
      expectObject = false;
      continue;
    }
    // 别名 / 其它无关 token：收链并忽略
    flush();
  }
  flush();

  // CTE 名从目标中排除（同名遮蔽语义正确：引用处解析到 CTE 而非真实表）
  if (cteNames.size > 0) {
    for (let k = tables.length - 1; k >= 0; k--) {
      if (cteNames.has(tables[k]!.toLowerCase())) tables.splice(k, 1);
    }
  }
  return { head, tables, databases, schemas, remoteAccess, procCall, returning, output, alterSession };
}

/**
 * 目标点分名 → (库名, schema 名, 表名)：按 kind 语义拆。
 *  - pg/gaussdb：无跨库限定语法（dblink 已 fail-closed），"schema.table" → 表在路由库该 schema；
 *    单段名 schema = 定位串 schema（缺省回退连接默认 schema，如 public）；
 *  - sqlserver：`server.db.schema.table`（≥3 段）首段库次段 schema；2 段 = schema.table 在路由库；
 *    单段名 schema = 定位串 schema（回退 dbo）；
 *  - mysql/sqlite/oracle/dmdb：≥2 段首段即库/owner（oracle 的 owner 维度即库），无独立 schema 层；
 *  - 单段名 → 表在路由库。
 */
function resolveTarget(
  kind: DbKind,
  target: string,
  routedDb: string,
  locatorSchema: string | undefined,
  defaultSchema: string | undefined,
): { db: string; schema: string | undefined; table: string } {
  const parts = target.split('.').filter((p) => p !== '');
  const last = parts[parts.length - 1] ?? '';
  if (kind === 'postgresql' || kind === 'gaussdb') {
    if (parts.length >= 2) return { db: routedDb, schema: parts[parts.length - 2]!, table: last };
    return { db: routedDb, schema: locatorSchema ?? defaultSchema, table: last };
  }
  if (kind === 'sqlserver') {
    if (parts.length >= 3) return { db: parts[0]!, schema: parts[1]!, table: last };
    if (parts.length === 2) return { db: routedDb, schema: parts[0]!, table: last };
    return { db: routedDb, schema: locatorSchema ?? defaultSchema ?? 'dbo', table: last };
  }
  if (parts.length >= 2) return { db: parts[0]!, schema: undefined, table: last };
  return { db: routedDb, schema: undefined, table: last };
}

/* ---------------- MongoDB 语句判定 ---------------- */

/** 集合级读操作（命令文档首键，值 = 集合名） */
const MONGO_COLL_READ_OPS: ReadonlySet<string> = new Set(['find', 'findOne', 'count', 'countDocuments', 'estimatedDocumentCount', 'distinct']);
/** 集合级写操作（值 = 集合名） */
const MONGO_COLL_WRITE_OPS: ReadonlySet<string> = new Set([
  'insert', 'insertOne', 'insertMany', 'update', 'updateOne', 'updateMany', 'replaceOne',
  'findOneAndUpdate', 'findAndModify', 'bulkWrite', 'delete', 'deleteOne', 'deleteMany',
]);

/**
 * 语句级判定（自由 SQL / Mongo 命令）。返回拒绝原因文案，undefined = 允许。
 * fail-closed 原则：定位不出默认库、SHOW/DESC 结构直查、远端通道、存储过程、
 * Mongo 聚合/元数据枚举一律拒绝；目标提取不出真实表名的形态（函数/字面量）
 * 由 guard 的既有 danger 通道兜底（无法解析按危险处理）。
 * defaultSchema：连接默认 schema（pg/gaussdb = fields.schema 或 public；sqlserver = dbo），
 * 用于单段表名的 schema 归位——只影响 schema 级配置的命中键，不影响库级判定。
 */
export function statementScopeViolation(
  kind: DbKind,
  scope: DataScope | undefined,
  statement: string,
  databaseParam: string | undefined,
  defaultDb: string | undefined,
  defaultSchema?: string,
): string | undefined {
  if (scope === undefined || scope.level !== 'scoped') return undefined;

  if (kind === 'redis') return '该连接为 Redis 类型，不支持数据锁的部分数据模式';

  const routedDb = dbNameFromLocator(kind, databaseParam, defaultDb);
  if (routedDb === undefined) {
    return '数据锁连接未配置默认库：请显式指定 database 参数（或在连接中使用分字段方式保存默认库）后再执行';
  }
  if (!scopeAllowsDatabase(scope, routedDb)) {
    return `数据锁：库 "${routedDb}" 不在当前项目数据范围内`;
  }

  if (kind === 'mongodb') return mongoScopeViolation(scope, statement, routedDb);

  const locatorSchema = schemaFromLocator(kind, databaseParam);
  const { head, tables, databases, schemas, remoteAccess, procCall, returning, output, alterSession } = extractSqlTargets(statement);
  if (SQL_DENIED_HEADS.has(head)) {
    return '数据锁：结构直查（SHOW/DESC/TABLE）在部分数据模式下不可用，请使用 schema 浏览（已按数据范围过滤）';
  }
  // 会话状态/提权语句（SET search_path / SET ROLE / SET SESSION AUTHORIZATION / RESET ROLE /
  // RESET ALL / SET SCHEMA / ALTER SESSION 等）：scoped 下一律拒绝，防止改会话默认 schema/角色绕过范围
  if (SQL_SESSION_STATE_HEADS.has(head) || alterSession) {
    return '数据锁：会话状态/提权语句（SET/RESET/ALTER SESSION）在部分数据模式下不可用';
  }
  if (remoteAccess) {
    return '数据锁：跨库/外部数据源访问通道（OPENQUERY/OPENROWSET/dblink 等）在部分数据模式下不可用';
  }
  if (procCall) {
    return '数据锁：存储过程调用在部分数据模式下不可用（过程体可访问任意对象）';
  }
  for (const db of databases) {
    if (!scopeAllowsDatabase(scope, db)) return `数据锁：库 "${db}" 不在当前项目数据范围内`;
  }
  for (const schema of schemas) {
    // MySQL/Oracle/DM 的 schema 即库/owner 维度，按库白名单判定；
    // pg/gaussdb/sqlserver 的 schema 属于当前路由库，不能拿它当库名。
    if (kind === 'mysql' || kind === 'oracle' || kind === 'dmdb') {
      if (!scopeAllowsDatabase(scope, schema)) return `数据锁：库 "${schema}" 不在当前项目数据范围内`;
      continue;
    }
    if (kind === 'postgresql' || kind === 'gaussdb' || kind === 'sqlserver') {
      if (!scopeAllowsSchema(scope, routedDb, schema)) {
        return `数据锁：模式 "${schema}" 不在当前项目数据范围内`;
      }
    }
  }
  for (const target of tables) {
    const { db, schema, table } = resolveTarget(kind, target, routedDb, locatorSchema, defaultSchema);
    if (!scopeAllowsTable(scope, db, schema, table)) {
      return `数据锁：表 "${target}" 不在当前项目数据范围内`;
    }
    // 锁规则表（日期窗口/随机抽样）：任意形态的自由 SQL 一律拒绝（行级规则无法可靠注入
    // 任意语句），读取走结构化浏览路径（preview 自动叠加窗口/按天冻结抽样）
    if (tableLockKind(scope, db, table) !== undefined) {
      return `数据锁：表 "${target}" 受日期/抽样规则约束，自由 SQL 不可用，请使用数据浏览读取`;
    }
    const mode = tableDataMode(scope, db, schema, table);
    // 部分数据表（cap）：SELECT/WITH 的单条语句读取行数无法静态约束（LIMIT/OFFSET 由调用方
    // 任意指定 = 整表枚举通道），读取一律走数据浏览（preview/字段筛选单次 ≤50 行、无翻页）；
    // 「全部数据」表（tableDataMode = full）读取放开：整表读取本就是授权范围。
    if (SQL_READ_STATEMENT_HEADS.has(head) && mode !== 'full') {
      return `数据锁：表 "${target}" 为部分数据（行级受限），自由 SQL 读取不可用，请使用数据浏览读取（「全部数据」表可自由读取）`;
    }
    // 写语句回读（UPDATE/DELETE/INSERT ... RETURNING，SQL Server ... OUTPUT）：把写入行读回来，
    // 等价于绕过部分数据表的读取限制；partial/规则表拒绝，full 表（整表读取已授权）保持放行。
    // 不带回读子句的写语句（网格行内编辑/控制台写）保持原有放行语义
    if (SQL_WRITE_STATEMENT_HEADS.has(head) && mode !== 'full') {
      const readback = (returning && SQL_RETURNING_KINDS.has(kind)) || (output && kind === 'sqlserver');
      if (readback) {
        return `数据锁：表 "${target}" 为部分数据（行级受限），写语句回读（RETURNING/OUTPUT）不可用`;
      }
    }
  }
  return undefined;
}

/** Mongo 命令判定：JSON 文档首键为操作名、其值为集合名；聚合与元数据枚举 fail-closed */
function mongoScopeViolation(scope: DataScope, statement: string, routedDb: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(statement);
  } catch {
    return '数据锁：MongoDB 命令不是合法 JSON 对象，按越权处理';
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return '数据锁：MongoDB 命令必须是 JSON 对象';
  }
  const rec = parsed as Record<string, unknown>;
  const op = Object.keys(rec)[0] ?? '';
  if (op === '') return '数据锁：MongoDB 命令缺少操作名';
  const value = rec[op];
  const coll = typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
  if (!MONGO_COLL_READ_OPS.has(op) && !MONGO_COLL_WRITE_OPS.has(op)) {
    return `数据锁：MongoDB 操作 ${op} 在部分数据模式下不可用（聚合/元数据枚举/管理命令 fail-closed）`;
  }
  if (coll === undefined) return `数据锁：MongoDB 操作 ${op} 缺少集合名，按越权处理`;
  if (!scopeAllowsTable(scope, routedDb, undefined, coll)) {
    return `数据锁：集合 "${routedDb}.${coll}" 不在当前项目数据范围内`;
  }
  if (tableLockKind(scope, routedDb, coll) !== undefined) {
    return `数据锁：集合 "${routedDb}.${coll}" 受日期/抽样规则约束，自由查询不可用，请使用数据浏览读取`;
  }
  // cap 集合：读取命令（find/count/distinct 的 limit/skip 可整表枚举、count 泄露总数）
  // → 引导数据浏览；full 集合（全部数据）读取放开；写命令（updateOne 等，网格行内编辑通道）放行
  if (MONGO_COLL_READ_OPS.has(op) && tableDataMode(scope, routedDb, undefined, coll) !== 'full') {
    return `数据锁：集合 "${routedDb}.${coll}" 为部分数据（行级受限），读取命令不可用，请使用数据浏览读取（「全部数据」集合可自由读取）`;
  }
  return undefined;
}
