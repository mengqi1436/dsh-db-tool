/** TokenVault：不透明令牌签发/解析/绑定/TTL/撤销/容量 */
import { describe, expect, it } from 'vitest';
import { TokenVault } from '../../lib/context/token-vault.js';

const bind = { projectKey: 'p1', connId: 'c1' };

describe('TokenVault', () => {
  it('签发 dbtok_ 令牌并可解析原值，令牌不含原值', () => {
    const v = new TokenVault();
    const token = v.issue('13800138000', bind);
    expect(token).toMatch(/^dbtok_[A-Za-z0-9_-]+$/);
    expect(token).not.toContain('13800138000');
    expect(v.resolve(token, bind)).toBe('13800138000');
  });
  it('绑定 projectKey+connId：跨项目/跨连接/未知令牌一律 undefined', () => {
    const v = new TokenVault();
    const token = v.issue('secret', bind);
    expect(v.resolve(token, { projectKey: 'p2', connId: 'c1' })).toBeUndefined();
    expect(v.resolve(token, { projectKey: 'p1', connId: 'c2' })).toBeUndefined();
    expect(v.resolve('dbtok_unknown', bind)).toBeUndefined();
    expect(v.resolve('not-a-token', bind)).toBeUndefined();
  });
  it('TTL 过期后解析失败并惰性清理', () => {
    let now = 1000;
    const v = new TokenVault({ ttlMs: 100, now: () => now });
    const token = v.issue('value', bind);
    expect(v.resolve(token, bind)).toBe('value');
    now = 1100;
    expect(v.resolve(token, bind)).toBeUndefined();
    expect(v.size).toBe(0);
  });
  it('发签发时 expiresAt 覆盖 ttl；过期立即失败', () => {
    let now = 1000;
    const v = new TokenVault({ ttlMs: 100000, now: () => now });
    const token = v.issue('v', { ...bind, expiresAt: 1500 });
    now = 1499;
    expect(v.resolve(token, bind)).toBe('v');
    now = 1500;
    expect(v.resolve(token, bind)).toBeUndefined();
  });
  it('revokeByConn / revokeByProject / dispose 清理', () => {
    const v = new TokenVault();
    const a = v.issue('a', { projectKey: 'p1', connId: 'c1' });
    const b = v.issue('b', { projectKey: 'p1', connId: 'c2' });
    const c = v.issue('c', { projectKey: 'p2', connId: 'c1' });
    expect(v.revokeByConn('c1')).toBe(2);
    expect(v.resolve(a, { projectKey: 'p1', connId: 'c1' })).toBeUndefined();
    expect(v.resolve(b, { projectKey: 'p1', connId: 'c2' })).toBe('b');
    expect(v.resolve(c, { projectKey: 'p2', connId: 'c1' })).toBeUndefined();
    const d = v.issue('d', { projectKey: 'p1', connId: 'c2' });
    expect(v.revokeByProject('p1')).toBe(2);
    expect(v.resolve(d, { projectKey: 'p1', connId: 'c2' })).toBeUndefined();
    const e = v.issue('e', bind);
    v.dispose();
    expect(v.resolve(e, bind)).toBeUndefined();
  });
  it('容量上限：满额先清过期，仍满则淘汰最旧令牌', () => {
    let now = 1000;
    const v = new TokenVault({ maxEntries: 2, ttlMs: 100, now: () => now });
    const t1 = v.issue('1', bind);
    const t2 = v.issue('2', bind);
    const t3 = v.issue('3', bind);
    expect(v.resolve(t1, bind)).toBeUndefined();
    expect(v.resolve(t2, bind)).toBe('2');
    expect(v.resolve(t3, bind)).toBe('3');
    expect(v.size).toBe(2);
    now = 1200;
    const t4 = v.issue('4', bind);
    expect(v.resolve(t4, bind)).toBe('4');
    expect(v.size).toBe(1);
  });
});