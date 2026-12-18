/** 模型出口治理（balanced 默认/strict/allowlist/off、token 回填、错误脱敏、预算、连接最小化） */
import { describe, expect, it } from 'vitest';
import { handleToolAction } from '../../lib/manager.js';
import { applySchemaEgress } from '../../lib/context/egress.js';
import { normalizeContextPolicy } from '../../lib/context/policy.js';
import { TokenVault } from '../../lib/context/token-vault.js';
import { normalizeProjectKey } from '../../lib/store/index.js';
import { CONN_ID, CONN_URL, makeFixture } from './fixture.js';

const j = (text: string) => JSON.parse(text) as Record<string, any>;
const SENSITIVE_ROWS = {
  columns: ['id', 'name', 'phone', 'password'],
  rows: [[1, '张三', '13800138000', 'p@ssw0rd'], [2, '李四', '13900139000', 'x-secret']],
  rowCount: 2,
};

describe('模型出口治理：模式', () => {
  it('默认 balanced：非敏感列原样返回、敏感列默认 mask，保留 columns/rowCount/_meta', async () => {
    const fx = await makeFixture('ro', { query: async () => SENSITIVE_ROWS });
    try {
      const r = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT * FROM users' }, fx.projectA);
      expect(r.isError).toBe(false);
      expect(r.text).toContain('张三');
      expect(r.text).not.toContain('13800138000');
      expect(r.text).not.toContain('p@ssw0rd');
      const body = j(r.text);
      expect(body.columns).toEqual(SENSITIVE_ROWS.columns);
      expect(body.rowCount).toBe(2);
      expect(body.rows[0][0]).toBe(1);
      expect(body.rows[0][1]).toBe('张三');
      expect(body.rows[0][2]).toBe('***');
      expect(body.rows[0][3]).toBe('***');
      expect(body._meta.mode).toBe('balanced');
      expect(body._meta.resultId).toMatch(/^egr_/);
    } finally { await fx.dispose(); }
  });

  it('显式 strict：所有单元格 token 化，模型 text 不含真实值', async () => {
    const fx = await makeFixture('ro', { query: async () => SENSITIVE_ROWS }, { contextPolicy: { mode: 'strict' } });
    try {
      const r = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT * FROM users' }, fx.projectA);
      expect(r.text).not.toContain('张三');
      expect(r.text).not.toContain('13800138000');
      expect(r.text).not.toContain('p@ssw0rd');
      const body = j(r.text);
      expect(body.rows[0][1]).toMatch(/^dbtok_/);
      expect(body._meta.mode).toBe('strict');
    } finally { await fx.dispose(); }
  });

  it('balanced：非敏感 JSON/对象列保留原始结构（不被折叠为令牌）', async () => {
    const fx = await makeFixture('ro', { query: async () => ({ columns: ['id', 'profile'], rows: [[1, { city: '北京', tags: ['a', 'b'] }]] as any, rowCount: 1 }) });
    try {
      const r = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT id, profile FROM users' }, fx.projectA);
      const body = j(r.text);
      expect(body.rows[0][0]).toBe(1);
      expect(body.rows[0][1]).toEqual({ city: '北京', tags: ['a', 'b'] });
    } finally { await fx.dispose(); }
  });

  it('preview 默认 balanced：敏感列 mask，不泄露单元格原值', async () => {
    const fx = await makeFixture('ro', { previewRows: async () => ({ columns: ['phone', 'password'], rows: [['13800138000', 'p@ssw0rd']], rowCount: 1 }) });
    try {
      const r = await handleToolAction(fx.service, { action: 'preview', conn_id: CONN_ID, table: 'users' }, fx.projectA);
      expect(r.text).not.toContain('13800138000');
      expect(r.text).not.toContain('p@ssw0rd');
      expect(j(r.text).rows[0]).toEqual(['***', '***']);
      expect(j(r.text)._meta.mode).toBe('balanced');
    } finally { await fx.dispose(); }
  });

  it('allowlist：显式 allow 的非敏感列原样，敏感列即使 allow 也强制 token，未命中列默认 token', async () => {
    const fx = await makeFixture('ro', { query: async () => SENSITIVE_ROWS }, {
      contextPolicy: { mode: 'allowlist', rules: [{ column: 'name', action: 'allow' }, { column: 'phone', action: 'allow' }] },
    });
    try {
      const r = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT * FROM users' }, fx.projectA);
      const body = j(r.text);
      expect(body.rows[0][1]).toBe('张三');
      expect(body.rows[0][2]).toMatch(/^dbtok_/);
      expect(r.text).not.toContain('13800138000');
      expect(body.rows[0][0]).toMatch(/^dbtok_/);
    } finally { await fx.dispose(); }
  });

  it('off：返回原始值，并在审计写 egress mode=off', async () => {
    const fx = await makeFixture('ro', { query: async () => SENSITIVE_ROWS }, { contextPolicy: { mode: 'off' } });
    try {
      const r = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT * FROM users' }, fx.projectA);
      expect(r.text).toContain('张三');
      expect(r.text).toContain('13800138000');
      const tail = fx.service.auditTail(fx.projectA, 5);
      expect(tail.some((e: any) => e.action === 'egress' && String(e.statement).includes('mode=off'))).toBe(true);
    } finally { await fx.dispose(); }
  });
});

describe('模型出口治理：令牌回填与绑定', () => {
  it('token 作为 params 回填：adapter 收到真实值，返回与审计不出现原值；跨连接/跨项目拒绝', async () => {
    let seenParams: unknown[] | undefined;
    // balanced + 显式 token 规则：phone 以 dbtok_ 返回，可回填 params
    const fx = await makeFixture('ro', {
      query: async (sql, params) => {
        seenParams = params;
        if (sql.includes('FROM users')) return { columns: ['phone'], rows: [['13800138000']], rowCount: 1 };
        return { columns: ['id'], rows: [[7]], rowCount: 1 };
      },
    }, { contextPolicy: { mode: 'balanced', rules: [{ column: 'phone', action: 'token' }] } });
    try {
      const first = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT phone FROM users' }, fx.projectA);
      const token = j(first.text).rows[0][0] as string;
      expect(token).toMatch(/^dbtok_/);
      const second = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT id FROM users WHERE phone = ?', params: [token] }, fx.projectA);
      expect(seenParams).toEqual(['13800138000']);
      expect(second.isError).toBe(false);
      expect(second.text).not.toContain('13800138000');
      const auditText = JSON.stringify(fx.service.auditTail(fx.projectA, 10));
      expect(auditText).not.toContain('13800138000');

      // 跨连接：c2 已授权同一项目，但 token 绑定 c1
      fx.store.connections.create({ id: 'c2', kind: 'mysql', url: CONN_URL });
      fx.store.grants.grant(normalizeProjectKey(fx.projectA), 'c2', 'ro');
      const cross = await handleToolAction(fx.service, { action: 'query', conn_id: 'c2', sql: 'SELECT id FROM users WHERE phone = ?', params: [token] }, fx.projectA);
      expect(cross.isError).toBe(true);
      expect(j(cross.text).code).toBe('TOKEN_INVALID');
    } finally { await fx.dispose(); }
  });
});

describe('模型出口治理：错误脱敏、预算、连接最小化', () => {
  it('驱动错误含敏感值时工具返回脱敏并保留错误码', async () => {
    const fx = await makeFixture('ro', { query: async () => { throw new Error("Duplicate entry '13800138000' for key 'uk_phone'"); } });
    try {
      const r = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT 1' }, fx.projectA);
      expect(r.isError).toBe(true);
      expect(r.text).not.toContain('13800138000');
      const body = j(r.text);
      expect(body.code).toBe('DRIVER_ERROR');
      expect(body.error).toContain('***');
    } finally { await fx.dispose(); }
  });

  it('maxRows 预算：超限结果截断并标 truncated', async () => {
    const rows = [[1], [2], [3]];
    const fx = await makeFixture('ro', { query: async () => ({ columns: ['id'], rows, rowCount: 3 }) }, { contextPolicy: { mode: 'strict', maxRows: 1 } });
    try {
      const r = await handleToolAction(fx.service, { action: 'query', conn_id: CONN_ID, sql: 'SELECT id FROM t' }, fx.projectA);
      const body = j(r.text);
      expect(body.rows.length).toBe(1);
      expect(body.truncated).toBe(true);
    } finally { await fx.dispose(); }
  });

  it('list_connections 对模型最小化：仅 id/kind/name，不含 host/url/账号', async () => {
    const fx = await makeFixture('ro');
    try {
      const r = await handleToolAction(fx.service, { action: 'list_connections' }, fx.projectA);
      expect(r.text).not.toContain('127.0.0.1');
      expect(r.text).not.toContain('s3cret');
      expect(r.text).not.toContain('mysql://');
      const list = j(r.text) as unknown as Array<Record<string, unknown>>;
      expect(list[0]).toMatchObject({ id: CONN_ID, kind: 'mysql' });
      expect(Object.keys(list[0]!)).not.toContain('safeUrl');
    } finally { await fx.dispose(); }
  });

  it('schema 出口：敏感列 default/comment 脱敏；allowlist 显式 allow 的非敏感列保留', () => {
    const cols = [
      { name: 'phone', dataType: 'varchar', nullable: true, default: '13800138000', comment: '手机号' },
      { name: 'status', dataType: 'varchar', nullable: true, default: 'active', comment: '状态' },
    ];
    const strictOut = applySchemaEgress(cols, normalizeContextPolicy({ mode: 'strict' }), new TokenVault(), { projectKey: 'p', connId: CONN_ID }) as any[];
    expect(strictOut[0].default).toBe('***');
    expect(strictOut[0].comment).toBe('***');
    const allowOut = applySchemaEgress(cols, normalizeContextPolicy({ mode: 'allowlist', rules: [{ column: 'status', action: 'allow' }] }), new TokenVault(), { projectKey: 'p', connId: CONN_ID }) as any[];
    expect(allowOut[0].default).toBe('***');
    expect(allowOut[1].default).toBe('active');
    expect(allowOut[1].comment).toBe('状态');
    const balancedOut = applySchemaEgress(cols, normalizeContextPolicy({ mode: 'balanced' }), new TokenVault(), { projectKey: 'p', connId: CONN_ID }) as any[];
    expect(balancedOut[0].default).toBe('***');
    expect(balancedOut[0].comment).toBe('***');
    expect(balancedOut[1].default).toBe('active');
    expect(balancedOut[1].comment).toBe('状态');
  });
});