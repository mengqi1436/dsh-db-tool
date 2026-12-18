/**
 * row-ref.ts 单测：签发/解析、绑定校验、TTL 过期、撤销、容量淘汰、dispose。
 */
import { describe, expect, it } from 'vitest';
import { ROW_REF_TTL_MS, RowRefVault } from '../../lib/context/row-ref.js';

describe('RowRefVault', () => {
  it('issue 返回 rr_ 前缀 ref 与默认 30 分钟过期时间；resolve 还原元数据', () => {
    const now = 1_000_000;
    const v = new RowRefVault({ now: () => now });
    const meta = {
      projectKey: 'proj1', connId: 'c1', database: 'shop', schema: 'public', table: 'users',
      conds: { id: 7 },
    };
    const { ref, expiresAt } = v.issue(meta);
    expect(ref).toMatch(/^rr_[A-Za-z0-9_-]+$/);
    expect(expiresAt).toBe(now + ROW_REF_TTL_MS);
    expect(ROW_REF_TTL_MS).toBe(30 * 60 * 1000);
    const got = v.resolve(ref, { projectKey: 'proj1', connId: 'c1' });
    expect(got).toMatchObject({ ...meta, ref, createdAt: now, expiresAt });
    expect(v.size).toBe(1);
  });

  it('每次签发 ref 不同（随机不可预测）', () => {
    const v = new RowRefVault();
    const meta = { projectKey: 'p', connId: 'c', table: 't', conds: { id: 1 } };
    const a = v.issue(meta).ref;
    const b = v.issue(meta).ref;
    expect(a).not.toBe(b);
  });

  it('跨项目 / 跨连接 / 未知 / 非字符串 ref 一律 undefined，且跨绑定不删除原条目', () => {
    const v = new RowRefVault();
    const { ref } = v.issue({ projectKey: 'p1', connId: 'c1', table: 't', conds: { id: 1 } });
    expect(v.resolve(ref, { projectKey: 'p2', connId: 'c1' })).toBeUndefined();
    expect(v.resolve(ref, { projectKey: 'p1', connId: 'c2' })).toBeUndefined();
    expect(v.resolve('rr_unknown', { projectKey: 'p1', connId: 'c1' })).toBeUndefined();
    expect(v.resolve('', { projectKey: 'p1', connId: 'c1' })).toBeUndefined();
    // 原绑定仍可解析
    expect(v.resolve(ref, { projectKey: 'p1', connId: 'c1' })?.table).toBe('t');
  });

  it('TTL 过期：到期即失效且被惰性删除；自定义 expiresAt 生效', () => {
    let now = 10_000;
    const v = new RowRefVault({ now: () => now, ttlMs: 1000 });
    const a = v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {} });
    const b = v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {}, expiresAt: now + 100 });
    expect(a.expiresAt).toBe(now + 1000);
    expect(b.expiresAt).toBe(now + 100);
    now += 100;
    expect(v.resolve(b.ref, { projectKey: 'p', connId: 'c' })).toBeUndefined();
    expect(v.size).toBe(1); // b 已被惰性删除
    expect(v.resolve(a.ref, { projectKey: 'p', connId: 'c' })?.table).toBe('t');
    now += 900;
    expect(v.resolve(a.ref, { projectKey: 'p', connId: 'c' })).toBeUndefined();
    expect(v.size).toBe(0);
  });

  it('issue 时惰性清理过期条目，并清理后可继续签发', () => {
    let now = 0;
    const v = new RowRefVault({ now: () => now, ttlMs: 10, maxEntries: 2 });
    v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {} });
    v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {} });
    now = 20;
    const { ref } = v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: { id: 3 } });
    expect(v.size).toBe(1);
    expect(v.resolve(ref, { projectKey: 'p', connId: 'c' })?.conds).toEqual({ id: 3 });
  });

  it('revokeByConn / revokeByProject 只撤销匹配项并返回条数', () => {
    const v = new RowRefVault();
    const a = v.issue({ projectKey: 'p1', connId: 'c1', table: 't', conds: {} }).ref;
    const b = v.issue({ projectKey: 'p1', connId: 'c2', table: 't', conds: {} }).ref;
    const c = v.issue({ projectKey: 'p2', connId: 'c1', table: 't', conds: {} }).ref;
    expect(v.revokeByConn('c1')).toBe(2); // a + c
    expect(v.resolve(a, { projectKey: 'p1', connId: 'c1' })).toBeUndefined();
    expect(v.resolve(c, { projectKey: 'p2', connId: 'c1' })).toBeUndefined();
    expect(v.resolve(b, { projectKey: 'p1', connId: 'c2' })).toBeDefined();
    expect(v.revokeByProject('p1')).toBe(1);
    expect(v.size).toBe(0);
    expect(v.revokeByProject('nope')).toBe(0);
  });

  it('容量上限：满时淘汰最旧条目，最新条目可用', () => {
    let now = 0;
    const v = new RowRefVault({ now: () => now, maxEntries: 2 });
    const a = v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: { n: 1 } }).ref;
    now += 1;
    const b = v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: { n: 2 } }).ref;
    now += 1;
    const c = v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: { n: 3 } }).ref;
    expect(v.size).toBe(2);
    expect(v.resolve(a, { projectKey: 'p', connId: 'c' })).toBeUndefined();
    expect(v.resolve(b, { projectKey: 'p', connId: 'c' })?.conds).toEqual({ n: 2 });
    expect(v.resolve(c, { projectKey: 'p', connId: 'c' })?.conds).toEqual({ n: 3 });
  });

  it('dispose 清空并停止签发；resolve 恒 undefined', () => {
    const v = new RowRefVault();
    const { ref } = v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {} });
    v.dispose();
    expect(v.size).toBe(0);
    expect(v.resolve(ref, { projectKey: 'p', connId: 'c' })).toBeUndefined();
    expect(() => v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {} })).toThrow(/已关闭/);
  });

  it('入参校验：空绑定字段 / 非法 expiresAt / 非法构造参数抛错', () => {
    const v = new RowRefVault();
    expect(() => v.issue({ projectKey: ' ', connId: 'c', table: 't', conds: {} })).toThrow(/projectKey/);
    expect(() => v.issue({ projectKey: 'p', connId: '', table: 't', conds: {} })).toThrow(/connId/);
    expect(() => v.issue({ projectKey: 'p', connId: 'c', table: '', conds: {} })).toThrow(/table/);
    expect(() => v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {}, expiresAt: Number.NaN })).toThrow(/expiresAt/);
    expect(() => v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {}, expiresAt: Date.now() - 1 })).toThrow(/expiresAt/);
    expect(() => new RowRefVault({ ttlMs: 0 })).toThrow(/ttlMs/);
    expect(() => new RowRefVault({ maxEntries: 0 })).toThrow(/maxEntries/);
  });

  it('sweep 主动清理过期条目并返回条数', () => {
    let now = 0;
    const v = new RowRefVault({ now: () => now, ttlMs: 50 });
    v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {} });
    v.issue({ projectKey: 'p', connId: 'c', table: 't', conds: {} });
    now = 50;
    expect(v.sweep()).toBe(2);
    expect(v.size).toBe(0);
  });
});
