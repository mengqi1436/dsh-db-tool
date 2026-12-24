/**
 * DbToolService × 数据锁：闸门矩阵（元数据过滤 / 预览路由 / 语句拦截 / 抽样冻结 / 传输拒绝）。
 * 全部离线复用 fixture 假适配器；断言按契约写——DATA_DENIED code、审计 ok:false、冻结缓存语义。
 */
import { describe, expect, it } from 'vitest';
import { CONN_ID, makeFixture, type Fixture } from './fixture.js';
import type { BrowseFilter } from '../../lib/adapters/sql-shared/filters.js';
import type { QueryResult } from '../../lib/adapters/types.js';

/** scoped 配置：app 库整体可见；users 白名单内；orders 日期锁；logs 抽样锁 */
const SCOPE = {
  level: 'scoped' as const,
  databases: ['app', 'hidden'],
  tables: { app: ['users', 'orders', 'logs'] },
  dateRules: [{ database: 'app', table: 'orders', column: 'created_at', days: 30 }],
  sampleRules: [{ database: 'app', table: 'logs' }],
};

async function makeScopedFixture(mode: 'ro' | 'rw' = 'ro'): Promise<Fixture> {
  const fx = await makeFixture(mode);
  fx.service.grant(fx.projectA, CONN_ID, mode, SCOPE);
  return fx;
}

describe('数据锁：元数据可见性', () => {
  it('databases 只返回白名单库（范围外与适配器不存在的库都不出现）', async () => {
    const fx = await makeScopedFixture();
    try {
      // 假适配器 listDatabases = ['app','test']；test 不在白名单 → 隐藏
      expect(await fx.service.databases(fx.projectA, CONN_ID)).toEqual(['app']);
    } finally {
      await fx.dispose();
    }
  });

  it('tables 拒绝未授权库（DATA_DENIED）并为范围内表附带 locked 标记', async () => {
    const fx = await makeScopedFixture();
    try {
      await expect(fx.service.tables(fx.projectA, CONN_ID, 'other')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      const tables = await fx.service.tables(fx.projectA, CONN_ID, 'app');
      // 假适配器只返回 users；无规则的范围内表 = cap（行级上限），前端据此隐藏翻页
      expect(tables[0]).toMatchObject({ name: 'users', locked: 'cap' });
    } finally {
      await fx.dispose();
    }
  });

  it('tables 缺 database 且连接无默认库 → fail-closed 拒绝', async () => {
    const fx = await makeScopedFixture();
    try {
      await expect(fx.service.tables(fx.projectA, CONN_ID)).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('schema/preview 命中范围外表 → DATA_DENIED 并落审计', async () => {
    const fx = await makeScopedFixture();
    try {
      await expect(fx.service.schema(fx.projectA, CONN_ID, 'secret', 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      await expect(fx.service.preview(fx.projectA, CONN_ID, 'secret', 10, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      const denied = fx.store.audit.tail(10).filter((e) => e.ok === false);
      expect(denied.length).toBeGreaterThanOrEqual(2);
      expect(denied.every((e) => (e.error ?? '').includes('数据锁'))).toBe(true);
    } finally {
      await fx.dispose();
    }
  });

  it('searchTables 命中按范围过滤', async () => {
    const fx = await makeFixture('ro');
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      // fixture 未注入 searchTables（走 mysql 回退逐库 listTables）：users 命中保留
      const hits = await fx.service.searchTables(fx.projectA, CONN_ID, 'users');
      expect(hits.every((h) => SCOPE.databases.includes(h.database))).toBe(true);
    } finally {
      await fx.dispose();
    }
  });
});

describe('数据锁：日期表预览', () => {
  it('preview 路由 filterRows：窗口条件前置 + 整体 AND；offset 拒绝；不附 total', async () => {
    const seen: Array<{ table: string; filters: unknown; logic: string; limit: number; offset?: number }> = [];
    const fx = await makeFixture('ro', {
      filterRows: async (table, filters, logic, limit, _database, offset) => {
        seen.push({ table, filters, logic, limit, offset });
        return { columns: ['id'], rows: [[1]], rowCount: 1 };
      },
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      const r = await fx.service.preview(fx.projectA, CONN_ID, 'orders', 10, 'app');
      expect(r.total).toBeUndefined();
      expect(seen).toHaveLength(1);
      expect(seen[0]).toMatchObject({ table: 'orders', logic: 'and', offset: 0 });
      const conds = seen[0]!.filters as BrowseFilter[];
      expect(conds).toHaveLength(2);
      expect(conds[0]).toMatchObject({ column: 'created_at', op: 'ge' });
      expect(conds[1]).toMatchObject({ column: 'created_at', op: 'le' });
      // offset>0：锁内表拒绝翻页
      await expect(fx.service.preview(fx.projectA, CONN_ID, 'orders', 10, 'app', 50)).rejects.toMatchObject({ code: 'DATA_DENIED' });
      // 审计带 [LOCK:date] 指纹
      const okRows = fx.store.audit.tail(10).filter((e) => e.ok === true && e.action === 'preview');
      expect(okRows.some((e) => e.statement.includes('[LOCK:date]'))).toBe(true);
    } finally {
      await fx.dispose();
    }
  });

  it('previewFilters 日期表：用户条件并入窗口（≤6 条），OR 连接拒绝', async () => {
    const seen: Array<{ table: string; filters: unknown; logic: string }> = [];
    const fx = await makeFixture('ro', {
      filterRows: async (table, filters, logic) => {
        seen.push({ table, filters, logic });
        return { columns: ['id'], rows: [[1]], rowCount: 1 };
      },
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      const user = [{ column: 'id', op: 'eq', value: '1' }];
      await fx.service.previewFilters(fx.projectA, CONN_ID, 'orders', user, 'and', 10, 'app');
      expect(seen[0]).toMatchObject({ logic: 'and' });
      const conds = seen[0]!.filters as BrowseFilter[];
      expect(conds).toHaveLength(3); // 窗口 2 条 + 用户 1 条
      expect(conds[2]).toMatchObject({ column: 'id', op: 'eq' });
      // OR 会绕过窗口 → 拒绝
      await expect(fx.service.previewFilters(fx.projectA, CONN_ID, 'orders', user, 'or', 10, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      // 用户条件 >6 拒绝
      const many = Array.from({ length: 7 }, (_, i) => ({ column: `c${i}`, op: 'eq', value: 'x' }));
      await expect(fx.service.previewFilters(fx.projectA, CONN_ID, 'orders', many, 'and', 10, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });
});

describe('数据锁：抽样表预览', () => {
  it('preview 走 sampleRows 并按天冻结（两次读取同一结果）；offset 拒绝', async () => {
    let calls = 0;
    const frozen: QueryResult = { columns: ['k'], rows: [['a'], ['b']], rowCount: 2 };
    const fx = await makeFixture('ro', {
      sampleRows: async () => {
        calls += 1;
        return { ...frozen, rows: [...frozen.rows] };
      },
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      const r1 = await fx.service.preview(fx.projectA, CONN_ID, 'logs', 50, 'app');
      const r2 = await fx.service.preview(fx.projectA, CONN_ID, 'logs', 10, 'app');
      expect(calls).toBe(1); // 冻结：第二次读缓存
      expect(r1.rows).toEqual(r2.rows);
      await expect(fx.service.preview(fx.projectA, CONN_ID, 'logs', 10, 'app', 50)).rejects.toMatchObject({ code: 'DATA_DENIED' });
      // 抽样表禁用字段筛选与内容搜索
      await expect(fx.service.previewFilters(fx.projectA, CONN_ID, 'logs', [{ column: 'k', op: 'eq', value: 'a' }], 'and', 10, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      await expect(fx.service.previewSearch(fx.projectA, CONN_ID, 'logs', 'a', 10, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('适配器未实现 sampleRows（Redis 同形）→ INVALID_ARGUMENT', async () => {
    const fx = await makeScopedFixture();
    try {
      await expect(fx.service.preview(fx.projectA, CONN_ID, 'logs', 10, 'app')).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    } finally {
      await fx.dispose();
    }
  });

  it('scope 变更（回 all）后抽样缓存失效，重新抽样', async () => {
    let calls = 0;
    const fx = await makeFixture('ro', {
      sampleRows: async () => {
        calls += 1;
        return { columns: ['k'], rows: [['x']], rowCount: 1 };
      },
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      await fx.service.preview(fx.projectA, CONN_ID, 'logs', 10, 'app');
      expect(calls).toBe(1);
      // 重新授权为全部数据（scope=all）→ dropAdapters 清缓存
      fx.service.grant(fx.projectA, CONN_ID, 'ro', { level: 'all' });
      // 回 scoped 再读：缓存已清，重新调用适配器
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      await fx.service.preview(fx.projectA, CONN_ID, 'logs', 10, 'app');
      expect(calls).toBe(2);
    } finally {
      await fx.dispose();
    }
  });
});

describe('数据锁：cap 表行级上限（范围内无规则表）', () => {
  it('preview：offset>0 拒绝翻页；不附 total（countRows 不调用）；审计带 [LOCK:cap]', async () => {
    let counts = 0;
    const fx = await makeFixture('ro', {
      countRows: async () => {
        counts += 1;
        return 9999;
      },
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      const r = await fx.service.preview(fx.projectA, CONN_ID, 'users', 50, 'app');
      expect(r.total).toBeUndefined();
      expect(counts).toBe(0);
      await expect(fx.service.preview(fx.projectA, CONN_ID, 'users', 10, 'app', 50)).rejects.toMatchObject({ code: 'DATA_DENIED' });
      const okRows = fx.store.audit.tail(10).filter((e) => e.ok === true && e.action === 'preview');
      expect(okRows.some((e) => e.statement.includes('[LOCK:cap]'))).toBe(true);
    } finally {
      await fx.dispose();
    }
  });

  it('previewFilters：offset>0 拒绝；offset=0 走 filterRows 且不附 total', async () => {
    const seen: Array<{ table: string; offset?: number }> = [];
    let counts = 0;
    const fx = await makeFixture('ro', {
      filterRows: async (table, _filters, _logic, _limit, _database, offset) => {
        seen.push({ table, offset });
        return { columns: ['id'], rows: [[1]], rowCount: 1 };
      },
      countRows: async () => {
        counts += 1;
        return 9999;
      },
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      const user = [{ column: 'id', op: 'eq', value: '1' }];
      const r = await fx.service.previewFilters(fx.projectA, CONN_ID, 'users', user, 'and', 10, 'app');
      expect(r.total).toBeUndefined();
      expect(seen[0]).toMatchObject({ table: 'users', offset: 0 });
      expect(counts).toBe(0);
      await expect(fx.service.previewFilters(fx.projectA, CONN_ID, 'users', user, 'and', 10, 'app', 50)).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('previewSearch：offset>0 拒绝；offset=0 走 searchRows 且不附 total', async () => {
    const seen: Array<{ table: string; offset?: number }> = [];
    let counts = 0;
    const fx = await makeFixture('ro', {
      searchRows: async (table, _kw, _limit, _database, offset) => {
        seen.push({ table, offset });
        return { columns: ['id'], rows: [[1]], rowCount: 1 };
      },
      countRows: async () => {
        counts += 1;
        return 9999;
      },
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', SCOPE);
      const r = await fx.service.previewSearch(fx.projectA, CONN_ID, 'users', 'kw', 10, 'app');
      expect(r.total).toBeUndefined();
      expect(seen[0]).toMatchObject({ table: 'users', offset: 0 });
      expect(counts).toBe(0);
      await expect(fx.service.previewSearch(fx.projectA, CONN_ID, 'users', 'kw', 10, 'app', 50)).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('自由读取借道全封：query SELECT 范围内表拒绝；execute UPDATE（网格行内编辑通道）放行', async () => {
    const fx = await makeScopedFixture('rw');
    try {
      await expect(fx.service.query(fx.projectA, CONN_ID, 'SELECT * FROM users', undefined, undefined, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      await expect(fx.service.execute(fx.projectA, CONN_ID, "UPDATE users SET a = 1 WHERE id = 1", undefined, undefined, 'app')).resolves.toBeTruthy();
    } finally {
      await fx.dispose();
    }
  });

  it('传输源 fail-closed：scoped 连接不可作为传输源（cap 表全量出库不可约束）', async () => {
    const fx = await makeScopedFixture('rw');
    try {
      await expect(fx.service.transferStart(fx.projectA, {
        sourceConnId: CONN_ID,
        targetConnId: CONN_ID,
        tables: ['users'],
        sourceDatabase: 'app',
        targetDatabase: 'app',
      })).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });
});

describe('数据锁：语句级闸门', () => {
  it('query 触及范围外表/锁内表 → DATA_DENIED；无目标语句放行', async () => {
    const fx = await makeScopedFixture('rw');
    try {
      await expect(fx.service.query(fx.projectA, CONN_ID, 'SELECT * FROM secret', undefined, undefined, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      await expect(fx.service.query(fx.projectA, CONN_ID, 'SELECT * FROM orders', undefined, undefined, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      await expect(fx.service.query(fx.projectA, CONN_ID, 'SELECT 1', undefined, undefined, 'app')).resolves.toBeTruthy();
      // 范围内 cap 表的自由读取同样拒绝（读取走数据浏览）
      await expect(fx.service.query(fx.projectA, CONN_ID, 'SELECT * FROM users', undefined, undefined, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      // 路由库不在范围
      await expect(fx.service.query(fx.projectA, CONN_ID, 'SELECT 1', undefined, undefined, 'other')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      // 写语句目标同样受限（rw 才能到达语句闸门）
      await expect(fx.service.execute(fx.projectA, CONN_ID, 'INSERT INTO users SELECT * FROM secret', undefined, undefined, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('控制台会话内语句同样过闸（begin 后 exec 锁内表拒绝）', async () => {
    const fx = await makeFixture('rw', {
      tx: { begin: async () => {}, commit: async () => {}, rollback: async () => {} },
    });
    try {
      // 分字段连接带默认库（控制台粘性事务绑定默认库，database 恒缺省）
      fx.store.connections.remove(CONN_ID);
      fx.store.connections.create({
        id: CONN_ID,
        kind: 'mysql',
        fields: { host: '127.0.0.1', port: 3306, user: 'root', password: 'x', database: 'app' },
      });
      fx.service.grant(fx.projectA, CONN_ID, 'rw', SCOPE);
      const { sessionToken } = await fx.service.consoleBegin(fx.projectA, CONN_ID);
      await expect(fx.service.consoleExec(sessionToken, 'SELECT * FROM orders')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      // 范围内 cap 表自由读取同样拒绝；无目标语句放行
      await expect(fx.service.consoleExec(sessionToken, 'SELECT * FROM users')).rejects.toMatchObject({ code: 'DATA_DENIED' });
      await expect(fx.service.consoleExec(sessionToken, 'SELECT 1')).resolves.toBeTruthy();
    } finally {
      await fx.dispose();
    }
  });

  it('challenge 确认不豁免数据锁（危险语句 + 范围外表 → 先 DATA_DENIED）', async () => {
    const fx = await makeScopedFixture('rw');
    try {
      await expect(fx.service.execute(fx.projectA, CONN_ID, 'DROP TABLE secret', undefined, undefined, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('sqlserver：full 库的 CREATE SCHEMA 不被当成库名，进入确认流程', async () => {
    const fx = await makeFixture('rw', { kind: 'sqlserver' });
    try {
      fx.store.connections.create({
        id: 'ss1',
        kind: 'sqlserver',
        fields: { host: '127.0.0.1', port: 1433, user: 'u', password: 'p', database: 'app_db' },
      });
      fx.service.grant(fx.projectA, 'ss1', 'rw', {
        level: 'scoped',
        databases: ['app_db'],
        databaseModes: { app_db: 'full' },
      });
      const r = await fx.service.execute(fx.projectA, 'ss1', 'CREATE SCHEMA mon AUTHORIZATION dbo');
      expect(r).toMatchObject({ needConfirmation: true });
    } finally {
      await fx.dispose();
    }
  });
});

describe('数据锁：三级读取范围（全部数据/部分数据）', () => {
  const MIXED = {
    level: 'scoped' as const,
    databases: ['app'],
    tables: { app: [{ name: 'users', mode: 'full' as const }, { name: 'orders' }] },
    dateRules: [{ database: 'app', table: 'orders', column: 'created_at', days: 30 }],
  };

  it('tables()：full 表无 locked 标记；partial 规则表 date；白名单外表隐藏', async () => {
    const seen: Array<string | undefined> = [];
    const fx = await makeFixture('ro', {
      listTables: async (_database?: string) => {
        seen.push(undefined);
        return [{ name: 'users', type: 'TABLE' }, { name: 'orders', type: 'TABLE' }, { name: 'secret', type: 'TABLE' }];
      },
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', MIXED);
      const tables = await fx.service.tables(fx.projectA, CONN_ID, 'app');
      const byName = Object.fromEntries(tables.map((t) => [t.name, t.locked]));
      expect(byName['users']).toBeUndefined(); // 全部数据：前端按普通表分页
      expect(byName['orders']).toBe('date'); // 日期规则表
      expect('secret' in byName).toBe(false); // 白名单外表直接隐藏（元数据即隐藏口径）
    } finally {
      await fx.dispose();
    }
  });

  it('preview：full 表支持 offset 翻页与总数；partial 表维持 50 行禁翻页', async () => {
    let counts = 0;
    const fx = await makeFixture('ro', {
      previewRows: async (table, limit, _database, offset) => ({
        columns: ['id'], rows: [[`${table}@${offset}`]], rowCount: limit > 0 ? 1 : 0,
      }),
      countRows: async () => {
        counts += 1;
        return 9999;
      },
      filterRows: async () => ({ columns: ['id'], rows: [[1]], rowCount: 1 }),
    });
    try {
      fx.service.grant(fx.projectA, CONN_ID, 'ro', MIXED);
      // full 表：翻页 + 总数放开
      const paged = await fx.service.preview(fx.projectA, CONN_ID, 'users', 10, 'app', 50, true);
      expect(paged.total).toBe(9999);
      expect(counts).toBe(1);
      expect(paged.rows[0]).toEqual(['users@50']);
      // partial 规则表：窗口路径 + offset 拒绝 + 无总数
      const locked = await fx.service.preview(fx.projectA, CONN_ID, 'orders', 10, 'app');
      expect(locked.total).toBeUndefined();
      expect(counts).toBe(1);
      await expect(fx.service.preview(fx.projectA, CONN_ID, 'orders', 10, 'app', 50)).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('query：full 表 SELECT 放行；partial 表 SELECT 仍拒（读取走数据浏览）', async () => {
    const fx = await makeScopedFixtureLike(MIXED);
    try {
      await expect(fx.service.query(fx.projectA, CONN_ID, 'SELECT * FROM users LIMIT 1000', undefined, undefined, 'app')).resolves.toBeTruthy();
      await expect(fx.service.query(fx.projectA, CONN_ID, 'SELECT * FROM orders', undefined, undefined, 'app')).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('库级 full：整库读取放开；schema 级/表级可再收紧（pg 定位串走 schema 键）', async () => {
    const seen: Array<string | undefined> = [];
    const fx = await makeFixture('ro', {
      kind: 'postgresql',
      listTables: async (database?: string) => {
        seen.push(database);
        return [{ name: 't1', type: 'TABLE' }, { name: 't2', type: 'TABLE' }];
      },
    });
    try {
      fx.store.connections.remove(CONN_ID);
      fx.store.connections.create({ id: CONN_ID, kind: 'postgresql', fields: { host: '127.0.0.1', port: 5432, user: 'u', password: 'p', database: 'app' } });
      fx.service.grant(fx.projectA, CONN_ID, 'ro', {
        level: 'scoped',
        databases: ['app'],
        databaseModes: { app: 'full' },
        schemaModes: { 'app.private': 'partial' },
        tables: { 'app.private': [{ name: 't1', mode: 'partial' }] },
      });
      // db1 键缺省（库级 full）：app.public 下两表均无 locked 标记
      const pub = await fx.service.tables(fx.projectA, CONN_ID, 'app.public');
      expect(pub.every((t) => t.locked === undefined)).toBe(true);
      expect(seen.at(-1)).toBe('app.public');
      // private schema 键 nearest-wins：t1 显式 partial
      const priv = await fx.service.tables(fx.projectA, CONN_ID, 'app.private');
      expect(Object.fromEntries(priv.map((t) => [t.name, t.locked]))).toEqual({ t1: 'cap' });
      // mysql 连接配 "db.schema" 表键 → INVALID_ARGUMENT（schema 感知归一拒绝静默失效配置）
      const fx2 = await makeFixture('ro');
      try {
        expect(() => fx2.service.grant(fx2.projectA, CONN_ID, 'ro', {
          level: 'scoped',
          databases: ['app'],
          tables: { 'app.public': [{ name: 't1' }] },
        })).toThrowError(/schema/);
      } finally {
        await fx2.dispose();
      }
    } finally {
      await fx.dispose();
    }
  });
});

/** 按给定 dataScope 建 scoped fixture（rw 供语句闸门矩阵用） */
async function makeScopedFixtureLike(scope: unknown, mode: 'ro' | 'rw' = 'rw'): Promise<Fixture> {
  const fx = await makeFixture(mode);
  fx.service.grant(fx.projectA, CONN_ID, mode, scope);
  return fx;
}

describe('数据锁：传输与配置边界', () => {
  it('传输表命中锁内表/范围外表 → DATA_DENIED（确认前拒绝，不产生 challenge）', async () => {
    const fx = await makeScopedFixture('rw');
    try {
      await expect(fx.service.transferStart(fx.projectA, {
        sourceConnId: CONN_ID,
        targetConnId: CONN_ID,
        tables: ['logs'],
        sourceDatabase: 'app',
        targetDatabase: 'app',
      })).rejects.toMatchObject({ code: 'DATA_DENIED' });
      await expect(fx.service.transferStart(fx.projectA, {
        sourceConnId: CONN_ID,
        targetConnId: CONN_ID,
        tables: ['secret'],
        sourceDatabase: 'app',
        targetDatabase: 'app',
      })).rejects.toMatchObject({ code: 'DATA_DENIED' });
    } finally {
      await fx.dispose();
    }
  });

  it('Redis 连接 scoped 配置 → INVALID_ARGUMENT（KV 型无库表语义）', async () => {
    const fx = await makeFixture('rw');
    try {
      fx.store.connections.create({ id: 'r1', kind: 'redis', url: 'redis://127.0.0.1:6379' });
      expect(() => fx.service.grant(fx.projectA, 'r1', 'rw', { level: 'scoped', databases: ['db0'] })).toThrowError(/Redis/);
      // 全部数据配置放行
      expect(() => fx.service.grant(fx.projectA, 'r1', 'rw', { level: 'all' })).not.toThrow();
    } finally {
      await fx.dispose();
    }
  });

  it('非法 dataScope 结构 → INVALID_ARGUMENT（不静默修正）', async () => {
    const fx = await makeFixture('ro');
    try {
      expect(() => fx.service.grant(fx.projectA, CONN_ID, 'ro', { level: 'wat' })).toThrowError(/level/);
      expect(() => fx.service.grant(fx.projectA, CONN_ID, 'ro', { level: 'scoped', databases: 'x' })).toThrowError(/数组/);
    } finally {
      await fx.dispose();
    }
  });

  it('GET grants 回显 dataScope；授权模式变更不丢锁配置', async () => {
    const fx = await makeScopedFixture();
    try {
      const grants = fx.service.grantsFor(fx.projectA);
      expect(grants[0]?.dataScope).toMatchObject({ level: 'scoped' });
      fx.service.grant(fx.projectA, CONN_ID, 'rw'); // 不带 dataScope：保留
      expect(fx.service.grantsFor(fx.projectA)[0]).toMatchObject({ mode: 'rw', dataScope: { level: 'scoped' } });
      fx.service.grant(fx.projectA, CONN_ID, 'rw', { level: 'all' }); // 显式 all：清锁
      expect(fx.service.grantsFor(fx.projectA)[0]?.dataScope).toBeUndefined();
    } finally {
      await fx.dispose();
    }
  });
});
