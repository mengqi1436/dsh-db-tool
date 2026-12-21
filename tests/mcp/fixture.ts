/**
 * mcp 层测试 fixture：临时 home + 假适配器 + DbToolService。
 * port 自 zd-db-tool 0.2.1 tests/mcp/fixture.ts，对齐本仓库 tests/tool/fixture.ts 的
 * 离线形态：真实 store/guard，adapterResolver 注入内存假适配器，不装任何驱动
 * （蓝图允许「照其结构」保留假适配器——比 SQLite 内存库更离线，零外部依赖）。
 * 数据目录隔离用构造参数 homeDir（store/index.ts:98-100：显式注入优先，测试跳过迁移）。
 */
import * as os from 'node:os';
import * as path from 'node:path';
import { DbToolStore, normalizeProjectKey } from '../../lib/store/index.js';
import { DbToolService } from '../../lib/manager.js';
import { ChallengeStore } from '../../lib/guard/index.js';
import type {
  ColumnInfo,
  DatabaseAdapter,
  ExecResult,
  QueryResult,
  TableInfo,
  TestConnectResult,
} from '../../lib/adapters/types.js';
import { makeTempHome, cleanupDir } from '../store/helpers.js';

export const CONN_ID = 'c1';
export const CONN_URL = 'mysql://root:s3cret@127.0.0.1:3306/app';

/** 内存假适配器（mysql 语义） */
export function fakeAdapter(opts?: { connId?: string }): DatabaseAdapter {
  const okQuery = async (sql: string): Promise<QueryResult> => ({
    columns: ['answer'],
    rows: [[sql]],
    rowCount: 1,
  });
  return {
    kind: 'mysql',
    connId: opts?.connId ?? CONN_ID,
    testConnect: async (): Promise<TestConnectResult> => ({ ok: true, serverInfo: 'fake-8.0' }),
    query: okQuery,
    execute: async (statement): Promise<ExecResult> => ({ affectedRows: 1, message: `已执行: ${statement}` }),
    listDatabases: async () => ['app', 'test'],
    listSchemas: async () => ['public', 'app'],
    listTables: async (): Promise<TableInfo[]> => [{ name: 'users', type: 'TABLE' }],
    describeTable: async (): Promise<ColumnInfo[]> => [
      { name: 'id', dataType: 'int', nullable: false, key: 'PRI' },
    ],
    previewRows: async () => ({ columns: ['id'], rows: [[1]], rowCount: 1 }),
    close: async () => {},
  };
}

export interface Fixture {
  home: string;
  /** 已授权项目（c1 = mode 授权，默认 rw） */
  projectA: string;
  /** 未授权项目 */
  projectB: string;
  store: DbToolStore;
  service: DbToolService;
  dispose: () => Promise<void>;
}

export async function makeFixture(opts?: { mode?: 'ro' | 'rw' }): Promise<Fixture> {
  const home = makeTempHome();
  const store = new DbToolStore(home);
  store.connections.create({ id: CONN_ID, kind: 'mysql', url: CONN_URL });
  // 两套 projectKey：A 已授权（ro/rw 按参数，默认 rw），B 未授权（业务操作应 UNAUTHORIZED_PROJECT）
  const projectA = path.join(os.tmpdir(), `dsh-db-tool-mcp-test-proj-a-${process.pid}`);
  const projectB = path.join(os.tmpdir(), `dsh-db-tool-mcp-test-proj-b-${process.pid}`);
  // grant 必须用归一化 key（service 校验时归一化）
  store.grants.grant(normalizeProjectKey(projectA), CONN_ID, opts?.mode ?? 'rw');

  const service = new DbToolService(store, {
    adapterResolver: async () => (conn) => Promise.resolve(fakeAdapter({ connId: conn.meta.id })),
    challenges: new ChallengeStore({ sweepIntervalMs: 0 }),
  });
  return {
    home,
    projectA,
    projectB,
    store,
    service,
    dispose: async () => {
      await service.dispose();
      cleanupDir(home);
    },
  };
}
