/**
 * 达梦 LOB 列浏览回归：dmdb 默认 LobMode=1 时 TEXT/IMAGE/BLOB/CLOB 列的行值是 Lob
 * 流对象，内部含 BigInt 字段（blobId/bytesLength 等），旧实现把非基本类型行值交给
 * JSON.stringify 兜底，必抛 "Do not know how to serialize a BigInt"，再被
 * humanizeDmError 包成「请检查连接串/凭据」的误导提示——含 LOB 列的表浏览必红、
 * 无 LOB 列的表正常，即用户看到的「查看某些表时报错」。
 *
 * 契约：
 *  1. previewRows/query 把 LOB 行值转文本（CLOB→string 截断、BLOB→0x hex 前缀），不再抛；
 *  2. LOB 读取必须发生在连接归还之前：dmdb 归还连接时不冻结 Lob，归还后再读取会
 *     与池内其他借出方并发复用同一条连接（协议竞态）。用「归还后 getData 必须不可调」
 *     的假 Lob 锁定顺序。
 *
 * 驱动未导出 Lob 类（require('dmdb').Lob === undefined），实现只能按
 * getData/getLength 双方法鸭子判定；本文件的 fakeLob 与真实 Lob 的这两个方法同形。
 */
import { describe, expect, it, vi } from 'vitest';
import { createDmAdapter } from '../../lib/adapters/dmdb/index.js';
import type { ResolvedConnection } from '../../lib/adapters/types.js';

/** 与 dmdb Lob 同形的假对象：getData/getLength 异步可用；连接归还后调用即抛
 * （复刻真实 out-of-row Lob 在连接复用场景下不可安全读取的事实）。 */
function fakeLob(
  data: string | Buffer,
  state: { released: boolean },
): { getData(): Promise<string | Buffer>; getLength(): Promise<number>; blobId: bigint } {
  return {
    blobId: BigInt(1),
    getLength: async () => data.length,
    getData: async () => {
      if (state.released) throw new Error('ECJS_LOB_FREED: connection already released');
      return data;
    },
  };
}

function makePool(rows: Record<string, unknown>[]): {
  getConnection: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  released: { value: boolean };
} {
  const released = { value: false };
  return {
    released,
    getConnection: vi.fn(async () => ({
      execute: vi.fn(async () => ({ rows, metaData: [{ name: 'ID' }, { name: 'CONTENT' }], rowsAffected: 0 })),
      commit: vi.fn(async () => undefined),
      rollback: vi.fn(async () => undefined),
      close: vi.fn(async () => {
        released.value = true;
      }),
    })),
    close: vi.fn(async () => undefined),
  };
}

function mkConn(): ResolvedConnection {
  return { meta: { id: 'c-lob', kind: 'dmdb' }, url: 'dm://SYSDBA:SYSDBA@localhost:5236' };
}

describe('达梦 LOB 列浏览（BigInt 序列化崩溃回归）', () => {
  it('previewRows 把 CLOB 行值转为文本，不再抛 Do not know how to serialize a BigInt', async () => {
    const pool = makePool([{ ID: 1, CONTENT: fakeLob('员工合同扫描文本', { released: false }) }]);
    const a = await createDmAdapter(mkConn(), { pool });
    const r = await a.previewRows('T_CONTRACT', 10);
    expect(r.columns).toEqual(['ID', 'CONTENT']);
    expect(r.rows[0]).toEqual([1, '员工合同扫描文本']);
    await a.close();
  });

  it('previewRows 把 BLOB 行值转为 0x hex 前缀', async () => {
    const pool = makePool([{ ID: 2, CONTENT: fakeLob(Buffer.from([0xde, 0xad, 0xbe, 0xef]), { released: false }) }]);
    const a = await createDmAdapter(mkConn(), { pool });
    const r = await a.previewRows('T_PHOTO', 10);
    expect(r.rows[0]).toEqual([2, '0xdeadbeef']);
    await a.close();
  });

  it('LOB 读取发生在连接归还之前（归还后 getData 不可调）', async () => {
    const pool = makePool([{ ID: 3, CONTENT: fakeLob('稍后读取', { released: false }) }]);
    const a = await createDmAdapter(mkConn(), { pool });
    await a.previewRows('T_ANY', 10);
    expect(pool.released.value).toBe(true);
    await a.close();
  });

  it('query（控制台 SELECT）同样把 LOB 行值转文本', async () => {
    const pool = makePool([{ ID: 4, CONTENT: fakeLob('控制台读取', { released: false }) }]);
    const a = await createDmAdapter(mkConn(), { pool });
    const r = await a.query('SELECT * FROM "T_ANY"');
    expect(r.rows[0]).toEqual([4, '控制台读取']);
    await a.close();
  });
});
