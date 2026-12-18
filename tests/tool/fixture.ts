/**
 * guard/tool/http 测试共用 fixture：临时 home + 假适配器 + DbToolService。
 * 全部离线：adapterResolver 注入内存假适配器，不装任何驱动。
 */
import * as os from 'node:os';
import * as path from 'node:path';
import { DbToolStore } from '../../lib/store/index.js';
import { normalizeProjectKey } from '../../lib/store/index.js';
import { DbToolService } from '../../lib/manager.js';
import { ChallengeStore } from '../../lib/guard/index.js';
import type {
  ColumnInfo,
  DatabaseAdapter,
  DbKind,
  ExecResult,
  QueryResult,
  TableInfo,
  TableSearchHit,
  TestConnectResult,
} from '../../lib/adapters/types.js';
import { makeTempHome, cleanupDir } from '../store/helpers.js';

export const CONN_ID = 'c1';
export const CONN_URL = 'mysql://root:s3cret@127.0.0.1:3306/app';

export interface FakeAdapterOptions {
  kind?: DbKind;
  connId?: string;
  query?: (sql: string, params?: unknown[], database?: string) => Promise<QueryResult>;
  execute?: (statement: string, params?: unknown[], database?: string) => Promise<ExecResult>;
  previewRows?: (table: string, limit: number, database?: string, offset?: number) => Promise<QueryResult>;
  listTables?: (database?: string) => Promise<TableInfo[]>;
  /** 不传则适配器无 searchTables 方法（验证 manager 逐库回退路径） */
  searchTables?: DatabaseAdapter['searchTables'];
  /** 不传则适配器无 countRows/searchRows（验证浏览计数/内容搜索的未实现路径） */
  countRows?: NonNullable<DatabaseAdapter['countRows']>;
  searchRows?: NonNullable<DatabaseAdapter['searchRows']>;
  /** 不传则适配器无 filterRows（验证字段筛选的未实现路径，KV 型 Redis 同形） */
  filterRows?: NonNullable<DatabaseAdapter['filterRows']>;
  /** 不传则适配器无 sampleRows（验证随机抽样的未实现路径，Redis 同形） */
  sampleRows?: NonNullable<DatabaseAdapter['sampleRows']>;
  /** 不传则适配器无 tx（验证控制台事务会话的粘性通道路径） */
  tx?: NonNullable<DatabaseAdapter['tx']>;
}

/** 内存假适配器（mysql 语义） */
export function fakeAdapter(opts?: FakeAdapterOptions): DatabaseAdapter {
  const kind: DbKind = opts?.kind ?? 'mysql';
  const okQuery = async (sql: string): Promise<QueryResult> => ({
    columns: ['answer'],
    rows: [[sql]],
    rowCount: 1,
  });
  return {
    kind,
    connId: opts?.connId ?? CONN_ID,
    testConnect: async (): Promise<TestConnectResult> => ({ ok: true, serverInfo: 'fake-8.0' }),
    query: opts?.query ?? okQuery,
    execute:
      opts?.execute ??
      (async (statement): Promise<ExecResult> => ({ affectedRows: 1, message: `已执行: ${statement}` })),
    listDatabases: async () => ['app', 'test'],
    listSchemas: async () => ['public', 'app'],
    listTables: opts?.listTables ?? (async (): Promise<TableInfo[]> => [{ name: 'users', type: 'TABLE' }]),
    describeTable: async (): Promise<ColumnInfo[]> => [
      { name: 'id', dataType: 'int', nullable: false, key: 'PRI' },
    ],
    previewRows: opts?.previewRows ?? (async () => ({ columns: ['id'], rows: [[1]], rowCount: 1 })),
    ...(opts?.searchTables ? { searchTables: opts.searchTables } : {}),
    ...(opts?.countRows ? { countRows: opts.countRows } : {}),
    ...(opts?.searchRows ? { searchRows: opts.searchRows } : {}),
    ...(opts?.filterRows ? { filterRows: opts.filterRows } : {}),
    ...(opts?.sampleRows ? { sampleRows: opts.sampleRows } : {}),
    ...(opts?.tx ? { tx: opts.tx } : {}),
    close: async () => {},
  };
}

export interface Fixture {
  home: string;
  /** 已授权项目（默认按 mode 授权 c1） */
  projectA: string;
  /** 未授权项目 */
  projectB: string;
  store: DbToolStore;
  service: DbToolService;
  /** 记录工厂收到的 mode（验证会话级只读双保险透传） */
  seenMode: { mode?: 'ro' | 'rw' };
  /** 每次适配器工厂调用的记录（connId + mode）——断言「一个连接同时有几个适配器/池」 */
  factoryCalls: Array<{ connId: string; mode?: 'ro' | 'rw' }>;
  /** 适配器 close 累计次数 */
  closeCount: () => number;
  dispose: () => Promise<void>;
}

export async function makeFixture(mode: 'ro' | 'rw', adapterOpts?: FakeAdapterOptions, serviceOpts?: { contextPolicy?: unknown }): Promise<Fixture> {
  const home = makeTempHome();
  const store = new DbToolStore(home);
  store.connections.create({ id: CONN_ID, kind: 'mysql', url: CONN_URL });
  const projectA = path.join(os.tmpdir(), 'dbt-test-proj-a');
  const projectB = path.join(os.tmpdir(), 'dbt-test-proj-b');
  // grant 必须用归一化 key（service 校验时归一化）
  store.grants.grant(normalizeProjectKey(projectA), CONN_ID, mode);

  const seenMode: { mode?: 'ro' | 'rw' } = {};
  const factoryCalls: Array<{ connId: string; mode?: 'ro' | 'rw' }> = [];
  let closes = 0;
  const service = new DbToolService(store, {
    adapterResolver: async () => (conn, opts) => {
      seenMode.mode = opts?.mode;
      factoryCalls.push({ connId: conn.meta.id, mode: opts?.mode });
      const base = fakeAdapter({ ...adapterOpts, connId: conn.meta.id });
      return Promise.resolve({
        ...base,
        close: async () => {
          closes += 1;
          await base.close();
        },
      });
    },
    challenges: new ChallengeStore({ sweepIntervalMs: 0 }),
    ...(serviceOpts?.contextPolicy !== undefined ? { contextPolicy: serviceOpts.contextPolicy } : {}),
  });
  return {
    home,
    projectA,
    projectB,
    store,
    service,
    seenMode,
    factoryCalls,
    closeCount: () => closes,
    dispose: async () => {
      await service.dispose();
      cleanupDir(home);
    },
  };
}
