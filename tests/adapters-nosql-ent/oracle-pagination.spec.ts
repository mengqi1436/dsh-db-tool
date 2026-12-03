/**
 * Oracle 浏览分页按服务器版本自适应回归（老服务器 ORA-00933 修复）。
 *
 * 背景：OFFSET n ROWS / FETCH FIRST 语法是 Oracle 12.1 引入的；11g 及更早的服务器（正是
 * 之前报 NJS-138 的那批老库）执行浏览翻页 SQL 会报 ORA-00933: SQL command not properly
 * ended——用户连接打通后「查看表」就卡在这里。现按 v$version 主版本探测：<12 走经典
 * ROWNUM 包裹分页，否则维持 OFFSET/FETCH；探测失败按现代处理。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createPoolMock } = vi.hoisted(() => ({ createPoolMock: vi.fn() }));

vi.mock('oracledb', () => ({
  default: {
    createPool: createPoolMock,
    initOracleClient: vi.fn(),
    fetchAsString: [],
    fetchAsBuffer: [],
    CLOB: 1,
    BLOB: 2,
    Lob: class Lob {},
    OBJECT: 4001,
  },
}));

import { createOracleAdapter } from '../../lib/adapters/oracle/index.js';
import type { ResolvedConnection } from '../../lib/adapters/types.js';

interface ExecCall { sql: string; binds: unknown[] }

/** 驱动 mock：v$version 返回可配置 banner；其余 SQL 原样记录并回空行 */
function makeDriver(banner: string | Error) {
  const calls: ExecCall[] = [];
  const conn = {
    execute: vi.fn(async (sql: string, binds: unknown[] = []) => {
      calls.push({ sql, binds });
      if (/v\$version/i.test(sql)) {
        if (banner instanceof Error) throw banner;
        return { rows: [{ BANNER: banner }], metaData: [{ name: 'BANNER' }], rowsAffected: 0 };
      }
      return { rows: [], metaData: [{ name: 'C1' }, { name: 'C2' }], rowsAffected: 0 };
    }),
    close: vi.fn(async () => undefined),
  };
  createPoolMock.mockResolvedValue({ getConnection: vi.fn(async () => conn), close: vi.fn(async () => undefined) });
  return { calls, conn };
}

function mkConn(id: string): ResolvedConnection {
  return { meta: { id, kind: 'oracle' }, fields: { host: 'db', user: 'u', database: 'ORCL' } };
}

function lastSql(calls: ExecCall[]): ExecCall {
  const call = calls[calls.length - 1];
  if (!call) throw new Error('no execute captured');
  return call;
}

beforeEach(() => {
  createPoolMock.mockReset();
});

describe('浏览分页按服务器版本自适应', () => {
  it('11g（banner Release 11.2）→ listTables/previewRows 走 ROWNUM 包裹，无 OFFSET/FETCH', async () => {
    const { calls } = makeDriver('Oracle Database 11g Enterprise Edition Release 11.2.0.1.0 - 64bit Production');
    const a = await createOracleAdapter(mkConn('p11'));
    await a.listTables('U');
    const list = lastSql(calls);
    expect(list.sql).toContain('ROWNUM <= 500');
    expect(list.sql).not.toContain('FETCH FIRST');
    expect(list.sql).toContain('ORDER BY name'); // 排序在包裹内保留
    await a.previewRows('T', 10, 'U', 50);
    const page = lastSql(calls);
    expect(page.sql).toContain('ROWNUM <= 60'); // offset 50 + limit 10
    expect(page.sql).toContain('rn_ > 50');
    expect(page.sql).not.toContain('OFFSET');
    expect(page.binds).toEqual([]);
  });

  it('19c（banner Release 19.0）→ 维持 OFFSET/FETCH 绑定（既有契约不变）', async () => {
    const { calls } = makeDriver('Oracle Database 19c Enterprise Edition Release 19.0.0.0.0 - Production');
    const a = await createOracleAdapter(mkConn('p19'));
    await a.listTables('U');
    expect(lastSql(calls).sql).toContain('FETCH FIRST 500 ROWS ONLY');
    await a.previewRows('T', 10, 'U', 50);
    const page = lastSql(calls);
    expect(page.sql).toContain('OFFSET :o ROWS FETCH NEXT :n ROWS ONLY');
    expect(page.binds).toEqual([50, 10]);
  });

  it('v$version 不可读（ORA-00942）→ 按现代处理，维持既有 OFFSET/FETCH', async () => {
    const { calls } = makeDriver(new Error('ORA-00942: table or view does not exist'));
    const a = await createOracleAdapter(mkConn('pdenied'));
    await a.previewRows('T', 10, 'U', 0);
    expect(lastSql(calls).sql).toContain('OFFSET :o ROWS FETCH NEXT :n ROWS ONLY');
  });

  it('legacy searchRows/filterRows：关键字/筛选绑定在前，分页零绑定', async () => {
    const { calls, conn } = makeDriver('Oracle Database 11g Enterprise Edition Release 11.2.0.1.0 - 64bit Production');
    const a = await createOracleAdapter(mkConn('p11b'));
    await (a.searchRows as NonNullable<typeof a.searchRows>)('T', 'abc', 10, 'U', 0);
    const search = lastSql(calls);
    expect(search.sql).toContain('ROWNUM <= 10');
    expect(search.sql).not.toContain('OFFSET');
    expect(search.binds).toEqual(['%abc%', '%abc%']); // 每列一个关键字绑定、无分页绑定
    await (a.filterRows as NonNullable<typeof a.filterRows>)('T', [{ column: 'F', op: 'eq', value: 'v' }], 'and', 10, 'U', 20);
    const filtered = lastSql(calls);
    expect(filtered.sql).toContain('ROWNUM <= 30');
    expect(filtered.binds.length).toBeGreaterThan(0);
    expect(filtered.sql).not.toContain('OFFSET');
    void conn;
  });

  it('版本探测进程内缓存：多次浏览只查一次 v$version', async () => {
    const { calls, conn } = makeDriver('Oracle Database 11g Enterprise Edition Release 11.2.0.1.0 - 64bit Production');
    const a = await createOracleAdapter(mkConn('pcache'));
    await a.listTables('U');
    await a.previewRows('T', 10, 'U', 0);
    const versionQueries = calls.filter((c) => /v\$version/i.test(c.sql)).length;
    expect(versionQueries).toBe(1);
    void conn;
  });
});
