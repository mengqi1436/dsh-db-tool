/**
 * MySQL 适配器离线负向用例（mock-free，不连服务器）。
 * mysql2 createPool 惰性建连，以下用例的断言都在触达网络之前抛出。
 * 覆盖：ro 模式 query 首词只读白名单、defaultDb 从 URL pathname 解析默认库、
 * 'connection' 回调内会话 SET 的错误兜底（EventEmitter 命令对象）。
 */
import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { createMysqlAdapter, openMysqlRaw } from '../../lib/adapters/mysql/index.js';
import type { ResolvedConnection } from '../../lib/adapters/types.js';

function connByUrl(url: string): ResolvedConnection {
  return { meta: { id: 'mysql-offline', kind: 'mysql' }, url };
}

describe('mysql 适配器（离线负向用例）', () => {
  it('ro 模式：query 首词白名单外的语句被拒绝（DRIVER_ERROR，不触达服务器）', async () => {
    const a = await createMysqlAdapter(connByUrl('mysql://u:p@127.0.0.1:3326/dbx'), { mode: 'ro' });
    try {
      await expect(a.query('UPDATE t SET x = 1')).rejects.toThrow(/DRIVER_ERROR[\s\S]*只读/);
      await expect(a.query('INSERT INTO t VALUES (1)')).rejects.toThrow(/只读/);
      await expect(a.query('DELETE FROM t')).rejects.toThrow(/只读/);
      await expect(a.query('DROP TABLE t')).rejects.toThrow(/只读/);
      await expect(a.query('CREATE TABLE t9 (id INT)')).rejects.toThrow(/只读/);
      await expect(a.query('ALTER TABLE t ADD c INT')).rejects.toThrow(/只读/);
      await expect(a.query('GRANT ALL ON *.* TO u')).rejects.toThrow(/只读/);
      await expect(a.query('/* 注释 */ UPDATE t SET x = 1')).rejects.toThrow(/只读/);
    } finally {
      await a.close();
    }
  });

  it('ro 模式：白名单首词（含大小写/空白）不被适配器层拒绝（此后才触达服务器）', async () => {
    const a = await createMysqlAdapter(connByUrl('mysql://u:p@127.0.0.1:3326/dbx'), { mode: 'ro' });
    try {
      // 校验层放行；离线环境随后报连接错误（而非「只读拒绝」），以此区分两层。
      // 双断言都必须执行：若白名单误拦（回归），message 会含「只读」→ 第 2 条失败
      const err: unknown = await a.query('  select 1').then(
        () => { throw new Error('离线环境 query 应 reject（连接失败）'); },
        (e: unknown) => e,
      );
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).toMatch(/mysql 查询失败/);
      expect(msg).not.toMatch(/只读/);
    } finally {
      await a.close();
    }
  });

  it('defaultDb：URL pathname 提供默认库；特殊字符库名被安全引用（不再误杀）', async () => {
    // 反引号内 db`x 是合法 MySQL 库名：不再白名单拒绝；离线环境随后报连接错误（而非「非法」）
    const a = await createMysqlAdapter(connByUrl('mysql://u:p@127.0.0.1:3326/db%60x'));
    try {
      // 注意 label 是「mysql 列出表」（listTables 的 humanize 标签）；双断言防回归：
      // 若恢复旧字符白名单（误杀 db`x），message 会含「非法」→ 第 2 条失败
      const err: unknown = await a.listTables().then(
        () => { throw new Error('离线环境 listTables 应 reject（连接失败）'); },
        (e: unknown) => e,
      );
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).toMatch(/mysql 列出表/);
      expect(msg).not.toMatch(/非法/);
    } finally {
      await a.close();
    }
  });

  it('defaultDb：URL 无 pathname → 报「未指定数据库」', async () => {
    const a = await createMysqlAdapter(connByUrl('mysql://u:p@127.0.0.1:3326'));
    try {
      await expect(a.listTables()).rejects.toThrow(/未指定数据库/);
    } finally {
      await a.close();
    }
  });

  it('defaultDb：fields.database 优先于 URL pathname', async () => {
    const a = await createMysqlAdapter({
      meta: { id: 'mysql-offline', kind: 'mysql' },
      url: 'mysql://u:p@127.0.0.1:3326/db%60x',
      fields: { database: 'realdb' },
    });
    try {
      // fields 提供的库名合法，通过校验后才会去连服务器（离线报连接错误，不是校验错误）
      await expect(a.listTables()).rejects.toThrow(/mysql 列出表/);
    } finally {
      await a.close();
    }
  });
});

describe("mysql promise 池 'connection' 回调：会话 SET 的错误兜底", () => {
  // mysql2 3.24.4 实证：promise 池 'connection' 回调收到 callback 版 PoolConnection，
  // 非回调式 query() 返回 Query 命令对象（EventEmitter），与 promise 池连接状态机冲突
  // → 该连接所有后续 query 永挂（真机 pg→mysql 卡死根因）。修复为回调式 query + err 吞掉。
  function fakeConn(recorder: { sqls: string[] }): { query(sql: string, cb?: (e: unknown) => void): unknown } {
    return {
      query: (sql: string, cb?: (e: unknown) => void) => {
        recorder.sqls.push(sql);
        if (cb) cb(new Error('SET 失败（连接中断/服务器拒绝）'));
        return undefined;
      },
    };
  }

  it('openMysqlRaw：connection 回调用回调式 query 设时区，SET 失败被吞不崩', async () => {
    const raw = await openMysqlRaw({ meta: { id: 'mysql-offline', kind: 'mysql' }, url: 'mysql://u:p@127.0.0.1:3326/dbx' });
    try {
      expect(raw.database).toBe('dbx');
      const recorder = { sqls: [] as string[] };
      expect(() => raw.pool.emit('connection', fakeConn(recorder))).not.toThrow();
      expect(recorder.sqls[0]).toContain('SET time_zone');
    } finally {
      await raw.pool.end();
    }
  });
});

describe('mysql 端口校验（fail-closed，sqlserver validPort 同口径）', () => {
  // mysql2 promise 池无直接 config，经内部 callback 池反查（mysql2 3.24.4 实测可查）
  const cfgPort = (raw: { pool: unknown }): number =>
    (raw.pool as { pool: { config: { connectionConfig: { port: number } } } }).pool.config.connectionConfig.port;
  const fieldsConn = (port: unknown): ResolvedConnection => ({
    meta: { id: 'mysql-port', kind: 'mysql' },
    fields: { host: '127.0.0.1', user: 'u', password: 'p', database: 'dbx', port },
  });

  it('fields 端口非法值抛中文错误（含原值与 1-65535）', async () => {
    for (const port of ['abc', 0, -1, 99999, 1433.5]) {
      await expect(createMysqlAdapter(fieldsConn(port))).rejects.toThrow(
        `mysql 连接的端口取值非法：${JSON.stringify(port)}`,
      );
    }
  });

  it('fields 未提供端口 → 默认 3306', async () => {
    const raw = await openMysqlRaw(fieldsConn(undefined));
    try {
      expect(cfgPort(raw)).toBe(3306);
    } finally {
      await raw.pool.end();
    }
  });

  it("fields 合法字符串端口 '14330' → 14330（前端原样发字符串，不得回退）", async () => {
    const raw = await openMysqlRaw(fieldsConn('14330'));
    try {
      expect(cfgPort(raw)).toBe(14330);
    } finally {
      await raw.pool.end();
    }
  });

  it("URL 端口段 ':0' 抛中文错误（不再被 Number()|| 静默改写 3306）", async () => {
    await expect(createMysqlAdapter(connByUrl('mysql://u:p@127.0.0.1:0/dbx'))).rejects.toThrow(
      'mysql 连接的端口取值非法："0"',
    );
  });

  it('connOptions 开启 supportBigNumbers，保证 19 位雪花 ID 等 BIGINT 不丢失精度且安全整数仍为 number', async () => {
    const captured: Array<{ supportBigNumbers?: boolean; bigNumberStrings?: boolean; database?: string }> = [];
    const snowflake = '1234567890123456789';
    const fakeDriver = {
      createPool: (opts: { supportBigNumbers?: boolean; bigNumberStrings?: boolean; database?: string }) => {
        captured.push(opts);
        return {
          on: () => {},
          end: async () => {},
          query: async () => [
            [{ id: opts.supportBigNumbers ? snowflake : Number(snowflake), cnt: 42 }],
            [{ name: 'id' }, { name: 'cnt' }],
          ],
        } as unknown as import('mysql2/promise').Pool;
      },
    };
    const a = await createMysqlAdapter(connByUrl('mysql://u:p@127.0.0.1:3326/dbx'), { driver: fakeDriver });
    try {
      const res = await a.query('SELECT id, cnt FROM t', [], 'other_db');
      expect(res.rows[0]?.[0]).toBe(snowflake);
      expect(res.rows[0]?.[1]).toBe(42);
    } finally {
      await a.close();
    }
    expect(captured.length).toBeGreaterThanOrEqual(2);
    for (const opts of captured) {
      expect(opts.supportBigNumbers).toBe(true);
      expect(opts.bigNumberStrings).not.toBe(true);
    }
  });
});
