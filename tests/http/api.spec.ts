/** HTTP 层：trust 校验（isTrustedRequest 语义）、路由、NEEDS_CONFIRMATION 流程、脱敏 */
import { describe, expect, it, afterAll } from 'vitest';
import { EventEmitter } from 'node:events';
import * as http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DbToolHttpServer, handleDbToolRequest, isTrustedRequest } from '../../lib/http/index.js';
import type { DbToolService } from '../../lib/manager.js';
import type { Fixture } from '../tool/fixture.js';
import { CONN_ID, makeFixture } from '../tool/fixture.js';

let fx: Fixture | null = null;
let server: DbToolHttpServer | null = null;
let base = '';

async function ensureStarted(): Promise<{ fx: Fixture; base: string }> {
  if (!server) {
    fx = await makeFixture('rw');
    server = new DbToolHttpServer(fx.service);
    const addr = await server.start();
    base = addr.url;
  }
  return { fx: fx as Fixture, base };
}

/** 绕过 fetch 的受控 Host 头限制，直接发原始请求 */
function rawRequest(url: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request(
      { host: '127.0.0.1', port: u.port, path: u.pathname, method: 'GET', headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

async function get(pathname: string, headers?: Record<string, string>): Promise<{ status: number; json: any }> {
  const { base } = await ensureStarted();
  const res = await fetch(base + pathname, { headers });
  return { status: res.status, json: (await res.json()) as any };
}

async function post(pathname: string, body: unknown, headers?: Record<string, string>): Promise<{ status: number; json: any }> {
  const { base } = await ensureStarted();
  const res = await fetch(base + pathname, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(headers ?? {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as any };
}

afterAll(async () => {
  await server?.stop();
  await fx?.dispose();
});

describe('fenced 校验', () => {
  it('跨站 Origin → 403 FORBIDDEN', async () => {
    const { status, json } = await get('/api/connections', { origin: 'https://evil.example' });
    expect(status).toBe(403);
    expect(json).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('伪造 Host（DNS rebinding）→ 403', async () => {
    const { base } = await ensureStarted();
    const res = await rawRequest(base + '/api/connections', { Host: 'evil.example' });
    expect(res.status).toBe(403);
    expect(res.body).toContain('FORBIDDEN');
  });

  it('loopback Origin 端口不一致 → 403', async () => {
    const { status, json } = await get('/api/connections', { origin: 'http://127.0.0.1:5173' });
    expect(status).toBe(403);
    expect(json.code).toBe('FORBIDDEN');
  });

  it('loopback Origin 同端口放行', async () => {
    const { base } = await ensureStarted();
    const { status, json } = await get('/api/connections', { origin: base });
    expect(status).toBe(200);
    expect(json.ok).toBe(true);
  });

  it('无 Origin/Referer（本地脚本）放行', async () => {
    const { json } = await get('/api/state');
    expect(json.ok).toBe(true);
  });

  it('跨站 Origin 同默认端口（Host 无端口）→ 403', async () => {
    // Host 不带端口时 reqPort 回退 '80'，与 http:// 跨站 Origin 的默认端口相同：
    // 同端口判定只对 loopback 生效，跨站主机必须走 trustedHosts
    const { base } = await ensureStarted();
    const res = await rawRequest(base + '/api/connections', { Host: '127.0.0.1', Origin: 'http://evil.example' });
    expect(res.status).toBe(403);
    expect(res.body).toContain('FORBIDDEN');
  });

  it('loopback Origin 隐式默认端口（http → :80）与服务端口不同 → 403', async () => {
    // originHostPort 对 http/https 回填默认端口：无显式端口的 Origin 仍是 :80，与服务端口不同即拒
    const { status } = await get('/api/connections', { origin: 'http://127.0.0.1' });
    expect(status).toBe(403);
  });

  it('loopback Origin 端口无法比较（非 http/https 协议，port 为空）→ 放行', async () => {
    // port='' 时不做端口比较（对齐 dsh-ssh-tunnel http-trust 既有语义）
    const { status } = await get('/api/connections', { origin: 'ftp://127.0.0.1' });
    expect(status).toBe(200);
  });

  it('IPv6 loopback [::1] Origin 同端口 → 放行', async () => {
    const { base } = await ensureStarted();
    const { status } = await get('/api/connections', { origin: base.replace('127.0.0.1', '[::1]') });
    expect(status).toBe(200);
  });

  it('OPTIONS 预检 → 204 + Access-Control-Max-Age', async () => {
    const { base } = await ensureStarted();
    const res = await fetch(base + '/api/connections', { method: 'OPTIONS', headers: { origin: base } });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-max-age')).toBe('600');
  });
});

/* ---------- mock req/res 直打 handleDbToolRequest（webServer handler 同一路径） ---------- */

function mockReq(method: string, url: string, headers: Record<string, string>, body?: unknown): IncomingMessage {
  const req = new EventEmitter() as unknown as IncomingMessage;
  (req as unknown as { headers: Record<string, string> }).headers = headers;
  (req as unknown as { method: string }).method = method;
  (req as unknown as { url: string }).url = url;
  // readBody 超限时会 req.destroy()；EventEmitter 形态需补空实现
  (req as unknown as { destroy: () => void }).destroy = () => {};
  queueMicrotask(() => {
    if (body !== undefined) (req as unknown as EventEmitter).emit('data', Buffer.from(JSON.stringify(body)));
    (req as unknown as EventEmitter).emit('end');
  });
  return req;
}

class MockRes {
  statusCode = 200;
  body = '';
  headersSent = false;
  headers: Record<string, string> = {};
  writeHead(status: number, hdrs?: Record<string, string>): this {
    this.statusCode = status;
    this.headersSent = true;
    Object.assign(this.headers, hdrs ?? {});
    return this;
  }
  setHeader(k: string, v: string): void {
    this.headers[k] = v;
  }
  end(b?: unknown): void {
    if (b !== undefined) this.body = String(b);
  }
}

async function callHandler(
  method: string,
  url: string,
  headers: Record<string, string>,
  body?: unknown,
  trustedHosts?: string[],
  resolveProject?: (sessionId: string, fallbackCwd: string) => { projectPathKey: string; hasProject: boolean },
): Promise<{ status: number; body: Record<string, unknown> }> {
  const { fx } = await ensureStarted();
  const res = new MockRes();
  await handleDbToolRequest(
    mockReq(method, url, headers, body),
    res as unknown as ServerResponse,
    fx.service,
    { ...(trustedHosts ? { trustedHosts } : {}), ...(resolveProject ? { resolveProject } : {}) },
  );
  return { status: res.statusCode, body: JSON.parse(res.body || '{}') as Record<string, unknown> };
}

describe('handleDbToolRequest 直调（prefix 挂载形态 + trust）', () => {
  it('非 loopback Host → 403 FORBIDDEN', async () => {
    const r = await callHandler('GET', '/dsh-db-tool/api/state', { host: 'evil.example' });
    expect(r.status).toBe(403);
    expect(r.body).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('恶意 Origin → 403', async () => {
    const r = await callHandler('GET', '/dsh-db-tool/api/state', {
      host: '127.0.0.1:3080', origin: 'https://evil.example',
    });
    expect(r.status).toBe(403);
  });

  it('loopback 同端口 + prefix 路径 /dsh-db-tool/api/state → 200', async () => {
    const r = await callHandler('GET', '/dsh-db-tool/api/state', { host: '127.0.0.1:3080' });
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
  });

  it('trustedHosts 条目放行（非 loopback Host + 受信 Origin）', async () => {
    const ok = await callHandler('GET', '/api/state', {
      host: 'dsh.internal:3080', origin: 'http://dsh.internal:3080',
    }, undefined, ['dsh.internal']);
    expect(ok.status).toBe(200);
    expect(ok.body.ok).toBe(true);

    // 同样请求，未提供 trustedHosts → 403
    const denied = await callHandler('GET', '/api/state', {
      host: 'dsh.internal:3080', origin: 'http://dsh.internal:3080',
    });
    expect(denied.status).toBe(403);
  });

  it('请求体超过 2MB 上限 → INVALID_ARGUMENT', async () => {
    const r = await callHandler('POST', '/api/project-context', { host: '127.0.0.1' }, {
      x: 'a'.repeat(2 * 1024 * 1024),
    });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
    expect(String(r.body.error)).toContain('2MB');
  });

  it('isTrustedRequest 纯函数：0.0.0.0 非 loopback；空 Host 拒绝', () => {
    const req = (host?: string, origin?: string) =>
      ({ headers: { ...(host !== undefined ? { host } : {}), ...(origin !== undefined ? { origin } : {}) } }) as Pick<IncomingMessage, 'headers'>;
    expect(isTrustedRequest(req('0.0.0.0'))).toBe(false);
    expect(isTrustedRequest(req('localhost:3080'))).toBe(true);
    expect(isTrustedRequest(req())).toBe(false);
    expect(isTrustedRequest(req('127.0.0.1', 'http://[::1]:9'))).toBe(false);
  });

  it('POST /api/project-context：resolveProject 权威解析（sessionId 优先语义由 host 端保证）', async () => {
    const r = await callHandler('POST', '/api/project-context', { host: '127.0.0.1:3080' },
      { sessionId: 's1', cwd: 'E:\\Code\\my-app' }, undefined,
      (sid, fb) => {
        expect(sid).toBe('s1');
        // host 端模拟「会话命中」，返回归一化 key
        return sid ? { projectPathKey: 'e:/code/real-session', hasProject: true } : { projectPathKey: fb, hasProject: !!fb };
      });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ sessionId: 's1', projectPathKey: 'e:/code/real-session', hasProject: true });
  });

  it('POST /api/project-context：未提供 resolveProject → 回退 service.projectKey 归一化', async () => {
    const win = process.platform === 'win32';
    const cwd = win ? { cwd: 'E:\\Code\\My-App\\' } : { cwd: '/tmp/My-App/' };
    const r = await callHandler('POST', '/api/project-context', { host: '127.0.0.1:3080' }, cwd);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject(
      // Windows 全路径小写归一（NTFS 大小写不敏感）；POSIX 保留大小写
      win ? { projectPathKey: 'e:/code/my-app', hasProject: true } : { projectPathKey: '/tmp/My-App', hasProject: true },
    );
  });

  it('POST body 直打：query 路由经 handler 正常返回', async () => {
    const { fx } = await ensureStarted();
    const r = await callHandler('POST', '/dsh-db-tool/api/query', {
      host: '127.0.0.1', 'content-type': 'application/json',
    }, { projectPath: fx.projectA, connId: CONN_ID, sql: 'SELECT 1' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true });
  });
});

describe('连接管理与授权路由', () => {
  it('GET /api/connections 脱敏（无密码，含 ***）', async () => {
    const { json } = await get('/api/connections');
    expect(json.ok).toBe(true);
    const text = JSON.stringify(json);
    expect(text).not.toContain('s3cret');
    expect(text).toContain('***');
  });

  it('POST /api/connections 创建 + PUT 更新 + DELETE 删除', async () => {
    const { fx } = await ensureStarted();
    const created = await post('/api/connections', { id: 'c2', kind: 'sqlite', fields: { file: 'x.db' }, url: 'sqlite://./x.db' });
    expect(created.json.ok).toBe(true);
    expect(created.json.data.safeUrl).not.toContain('s3cret');

    const updated = await fetch(`${(await ensureStarted()).base}/api/connections/c2`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'renamed' }),
    });
    expect(((await updated.json()) as any).data.name).toBe('renamed');

    const del = await fetch(`${(await ensureStarted()).base}/api/connections/c2`, { method: 'DELETE' });
    expect(((await del.json()) as any).ok).toBe(true);
    expect(fx.service.listConnections()).toHaveLength(1);
  });

  it('POST /api/connections id 留空 → 自动生成 c-* id', async () => {
    const a = await post('/api/connections', { kind: 'sqlite', fields: { file: 'auto1.db' } });
    expect(a.status).toBe(200);
    expect(String(a.json.data.id)).toMatch(/^c-/);
    const b = await post('/api/connections', { kind: 'sqlite', fields: { file: 'auto2.db' } });
    expect(String(b.json.data.id)).toMatch(/^c-/);
    expect(b.json.data.id).not.toBe(a.json.data.id); // 随机 id 不冲突
    // 清理，恢复单连接基线
    await fetch(`${(await ensureStarted()).base}/api/connections/${encodeURIComponent(a.json.data.id)}`, { method: 'DELETE' });
    await fetch(`${(await ensureStarted()).base}/api/connections/${encodeURIComponent(b.json.data.id)}`, { method: 'DELETE' });
  });

  it('POST /api/test-draft：草稿测试走通；缺 kind → 400', async () => {
    const ok = await post('/api/test-draft', { kind: 'mysql', url: 'mysql://u:p@127.0.0.1:3306/d' });
    expect(ok.json).toMatchObject({ ok: true, data: { ok: true, serverInfo: 'fake-8.0' } });
    const noKind = await post('/api/test-draft', { url: 'mysql://u:p@h/d' });
    expect(noKind.status).toBe(400);
    expect(noKind.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
  });

  it('grants PUT/GET/DELETE', async () => {
    const { fx } = await ensureStarted();
    const put = await fetch(`${(await ensureStarted()).base}/api/grants`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectPath: fx.projectA, connId: CONN_ID, mode: 'ro' }),
    });
    expect(((await put.json()) as any).ok).toBe(true);
    const list = await get(`/api/grants?project=${encodeURIComponent(fx.projectA)}`);
    expect(list.json.data).toEqual([{ connId: CONN_ID, mode: 'ro' }]);

    const del = await fetch(`${(await ensureStarted()).base}/api/grants`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectPath: fx.projectA, connId: CONN_ID }),
    });
    expect(((await del.json()) as any).ok).toBe(true);
    // 恢复授权供后续用例
    const restore = await fetch(`${(await ensureStarted()).base}/api/grants`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectPath: fx.projectA, connId: CONN_ID, mode: 'rw' }),
    });
    expect(((await restore.json()) as any).ok).toBe(true);
  });

  it('mode 非法 → INVALID_ARGUMENT', async () => {
    const { fx } = await ensureStarted();
    const res = await fetch(`${(await ensureStarted()).base}/api/grants`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectPath: fx.projectA, connId: CONN_ID, mode: 'root' }),
    });
    expect(((await res.json()) as any).code).toBe('INVALID_ARGUMENT');
  });

  it('grants PUT dataScope：合法配置落盘回显；非法结构 400；tables 附带 locked 标记；测毕清锁', async () => {
    const { fx } = await ensureStarted();
    const put = async (body: Record<string, unknown>): Promise<{ status: number; json: any }> => {
      const res = await fetch(`${(await ensureStarted()).base}/api/grants`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: res.status, json: (await res.json()) as any };
    };
    const scope = {
      level: 'scoped',
      databases: ['app'],
      tables: { app: ['users'] },
      sampleRules: [{ database: 'app', table: 'users' }],
    };
    const ok = await put({ projectPath: fx.projectA, connId: CONN_ID, mode: 'rw', dataScope: scope });
    expect(ok.json).toMatchObject({ ok: true });
    const list = await get(`/api/grants?project=${encodeURIComponent(fx.projectA)}`);
    expect(list.json.data[0]).toMatchObject({ connId: CONN_ID, mode: 'rw', dataScope: { level: 'scoped' } });

    // tables 路由附带 locked 标记（前端隐藏翻页依据）
    const tables = await get(`/api/tables?connId=${CONN_ID}&database=app&project=${encodeURIComponent(fx.projectA)}`);
    expect(tables.json.data[0]).toMatchObject({ name: 'users', locked: 'sample' });

    // 非法结构 → 400（数组 dataScope / 非法 level / 越权表规则）
    const bad1 = await put({ projectPath: fx.projectA, connId: CONN_ID, mode: 'rw', dataScope: ['x'] });
    expect(bad1.status).toBe(400);
    const bad2 = await put({ projectPath: fx.projectA, connId: CONN_ID, mode: 'rw', dataScope: { level: 'wat' } });
    expect(bad2.status).toBe(400);
    const bad3 = await put({
      projectPath: fx.projectA, connId: CONN_ID, mode: 'rw',
      dataScope: {
        level: 'scoped', databases: ['app'], tables: { app: ['users'] },
        dateRules: [{ database: 'app', table: 'nope', column: 'c', days: 1 }],
      },
    });
    expect(bad3.status).toBe(400);

    // 三级读取范围：合法配置（库/表 full）落盘回显；非法 mode 值与规则/full 矛盾 400；
    // mysql 连接（无 schema 层）拒绝 "db.schema" 表键
    const modeScope = {
      level: 'scoped',
      databases: ['app'],
      databaseModes: { app: 'full' },
      tables: { app: [{ name: 'users', mode: 'full' }, { name: 'logs', mode: 'partial' }] },
    };
    const ok2 = await put({ projectPath: fx.projectA, connId: CONN_ID, mode: 'rw', dataScope: modeScope });
    expect(ok2.json).toMatchObject({ ok: true });
    const list2 = await get(`/api/grants?project=${encodeURIComponent(fx.projectA)}`);
    expect(list2.json.data[0]?.dataScope).toMatchObject({ level: 'scoped', databaseModes: { app: 'full' }, tables: { app: [{ name: 'users', mode: 'full' }, { name: 'logs', mode: 'partial' }] } });
    const bad4 = await put({
      projectPath: fx.projectA, connId: CONN_ID, mode: 'rw',
      dataScope: { level: 'scoped', databases: ['app'], databaseModes: { app: 'wat' } },
    });
    expect(bad4.status).toBe(400);
    const bad5 = await put({
      projectPath: fx.projectA, connId: CONN_ID, mode: 'rw',
      dataScope: {
        level: 'scoped', databases: ['app'],
        tables: { app: [{ name: 'users', mode: 'full' }] },
        dateRules: [{ database: 'app', table: 'users', column: 'c', days: 1 }],
      },
    });
    expect(bad5.status).toBe(400);
    const bad6 = await put({
      projectPath: fx.projectA, connId: CONN_ID, mode: 'rw',
      dataScope: { level: 'scoped', databases: ['app'], tables: { 'app.public': [{ name: 'users' }] } },
    });
    expect(bad6.status).toBe(400);

    // 测毕清锁（显式 all），避免影响后续用例
    const clear = await put({ projectPath: fx.projectA, connId: CONN_ID, mode: 'rw', dataScope: { level: 'all' } });
    expect(clear.json).toMatchObject({ ok: true });
    const after = await get(`/api/grants?project=${encodeURIComponent(fx.projectA)}`);
    expect(after.json.data[0]?.dataScope).toBeUndefined();
  });
});

describe('业务路由与确认流程', () => {
  it('未授权项目 → UNAUTHORIZED_PROJECT', async () => {
    const { fx } = await ensureStarted();
    const { json } = await post('/api/query', { projectPath: fx.projectB, connId: CONN_ID, sql: 'SELECT 1' });
    expect(json).toMatchObject({ ok: false, code: 'UNAUTHORIZED_PROJECT' });
  });

  it('GET /api/databases、/api/tables、/api/schema、/api/preview', async () => {
    const { fx } = await ensureStarted();
    const q = `project=${encodeURIComponent(fx.projectA)}&connId=${CONN_ID}`;
    expect((await get(`/api/databases?${q}`)).json.data).toEqual(['app', 'test']);
    expect((await get(`/api/schemas?${q}&database=app`)).json.data).toEqual(['public', 'app']);
    expect((await get(`/api/tables?${q}`)).json.data).toHaveLength(1);
    expect((await get(`/api/schema?${q}&table=users`)).json.data).toHaveLength(1);
    expect((await get(`/api/preview?${q}&table=users&limit=999`)).json.ok).toBe(true);
    expect((await get(`/api/databases?project=${encodeURIComponent(fx.projectA)}`)).json.code).toBe('INVALID_ARGUMENT');
  });

  it('GET /api/preview total=1：适配器无 countRows 时响应缺 total（前端退化为无总页数模式）', async () => {
    const { fx } = await ensureStarted();
    const q = `project=${encodeURIComponent(fx.projectA)}&connId=${CONN_ID}`;
    const r = await get(`/api/preview?${q}&table=users&total=1`);
    expect(r.json.ok).toBe(true);
    expect(r.json.data.total).toBeUndefined();
  });

  it('GET /api/preview search=：适配器无 searchRows（KV 型）报 INVALID_ARGUMENT', async () => {
    const { fx } = await ensureStarted();
    const q = `project=${encodeURIComponent(fx.projectA)}&connId=${CONN_ID}`;
    const r = await get(`/api/preview?${q}&table=users&search=abc`);
    expect(r.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
    expect(r.json.error).toContain('不支持数据浏览内容搜索');
  });

  it('GET /api/search-tables：适配器无原生实现时走逐库回退过滤', async () => {
    const { fx } = await ensureStarted();
    const q = `project=${encodeURIComponent(fx.projectA)}&connId=${CONN_ID}`;
    // fake adapter：app/test 两库各含 users 表 → 关键词命中两条，database 字段区分来源
    const all = await get(`/api/search-tables?${q}&keyword=users`);
    expect(all.json.ok).toBe(true);
    expect(all.json.data).toEqual([
      expect.objectContaining({ database: 'app', name: 'users', type: 'TABLE' }),
      expect.objectContaining({ database: 'test', name: 'users', type: 'TABLE' }),
    ]);
    // 限定库：只搜 app
    const one = await get(`/api/search-tables?${q}&keyword=users&database=app`);
    expect(one.json.data).toEqual([expect.objectContaining({ database: 'app', name: 'users' })]);
    // 关键词缺失 → INVALID_ARGUMENT；未授权项目 → UNAUTHORIZED_PROJECT
    expect((await get(`/api/search-tables?${q}`)).json.code).toBe('INVALID_ARGUMENT');
    const denied = await get(`/api/search-tables?project=${encodeURIComponent(fx.projectB)}&connId=${CONN_ID}&keyword=users`);
    expect(denied.json.code).toBe('UNAUTHORIZED_PROJECT');
  });

  it('危险 execute → NEEDS_CONFIRMATION；携 challengeId 重发放行；重放被拒', async () => {
    const { fx } = await ensureStarted();
    const first = await post('/api/execute', { projectPath: fx.projectA, connId: CONN_ID, statement: 'DROP TABLE users' });
    expect(first.json).toMatchObject({ ok: false, code: 'NEEDS_CONFIRMATION', statement: 'DROP TABLE users', danger: 'danger' });
    expect(first.json.challengeId).toMatch(/^c_[0-9a-f]{24}$/);
    expect(first.json.reason).toContain('不可回滚');

    const second = await post('/api/execute', {
      projectPath: fx.projectA, connId: CONN_ID, statement: 'DROP TABLE users', challengeId: first.json.challengeId,
    });
    expect(second.json).toMatchObject({ ok: true });

    const replay = await post('/api/execute', {
      projectPath: fx.projectA, connId: CONN_ID, statement: 'DROP TABLE users', challengeId: first.json.challengeId,
    });
    expect(replay.json).toMatchObject({ ok: false, code: 'INVALID_CHALLENGE' });
  });

  it('query 危险读（FOR UPDATE）→ NEEDS_CONFIRMATION；携 challengeId 重发放行；篡改语句与重放均被拒', async () => {
    const { fx } = await ensureStarted();
    const sql = 'SELECT * FROM users FOR UPDATE';
    const first = await post('/api/query', { projectPath: fx.projectA, connId: CONN_ID, sql });
    expect(first.json).toMatchObject({ ok: false, code: 'NEEDS_CONFIRMATION', statement: sql, danger: 'danger' });
    expect(first.json.challengeId).toMatch(/^c_[0-9a-f]{24}$/);

    const second = await post('/api/query', {
      projectPath: fx.projectA, connId: CONN_ID, sql, challengeId: first.json.challengeId,
    });
    expect(second.json).toMatchObject({ ok: true, data: { rowCount: 1 } });

    // challenge 已消费：篡改语句重放 → INVALID_CHALLENGE（consume 无论成败都取走，防探测）
    const tampered = await post('/api/query', {
      projectPath: fx.projectA, connId: CONN_ID, sql: 'SELECT * FROM other FOR UPDATE', challengeId: first.json.challengeId,
    });
    expect(tampered.json).toMatchObject({ ok: false, code: 'INVALID_CHALLENGE' });

    const replay = await post('/api/query', {
      projectPath: fx.projectA, connId: CONN_ID, sql, challengeId: first.json.challengeId,
    });
    expect(replay.json).toMatchObject({ ok: false, code: 'INVALID_CHALLENGE' });
  });

  it('改语句带原 challengeId → INVALID_CHALLENGE', async () => {
    const { fx } = await ensureStarted();
    const first = await post('/api/execute', { projectPath: fx.projectA, connId: CONN_ID, statement: 'DROP TABLE old' });
    const second = await post('/api/execute', {
      projectPath: fx.projectA, connId: CONN_ID, statement: 'DROP TABLE other', challengeId: first.json.challengeId,
    });
    expect(second.json).toMatchObject({ ok: false, code: 'INVALID_CHALLENGE' });
  });

  it('POST /api/script：正常脚本与 NEEDS_CONFIRMATION（message JSON 还原为扁平响应）', async () => {
    const { fx } = await ensureStarted();
    const ok = await post('/api/script', { projectPath: fx.projectA, connId: CONN_ID, code: 'return await db.query("SELECT 1")' });
    expect(ok.json).toMatchObject({ ok: true });

    const confirm = await post('/api/script', { projectPath: fx.projectA, connId: CONN_ID, code: 'await db.execute("DROP TABLE users")' });
    expect(confirm.json).toMatchObject({ ok: false, code: 'NEEDS_CONFIRMATION' });
    expect(confirm.json.challengeId).toMatch(/^c_[0-9a-f]{24}$/);

    // 携 challengeId 重发脚本 → 脚本内 consume 成功放行
    const pass = await post('/api/script', {
      projectPath: fx.projectA, connId: CONN_ID, code: 'await db.execute("DROP TABLE users")', challengeId: confirm.json.challengeId,
    });
    expect(pass.json).toMatchObject({ ok: true });
  });

  it('GET /api/audit 与 /api/state', async () => {
    const { fx } = await ensureStarted();
    const audit = await get(`/api/audit?project=${encodeURIComponent(fx.projectA)}&limit=10`);
    expect(audit.json.ok).toBe(true);
    expect(audit.json.data.length).toBeGreaterThan(0);
    expect(audit.json.data[0]).toHaveProperty('statement');

    const state = await get(`/api/state?project=${encodeURIComponent(fx.projectA)}`);
    expect(state.json.data).toMatchObject({ grants: [{ connId: CONN_ID, mode: 'rw' }] });
    expect(JSON.stringify(state.json)).not.toContain('s3cret');
  });

  it('未知路由 → 404；坏 JSON → INVALID_ARGUMENT', async () => {
    const { base } = await ensureStarted();
    const nf = await get('/api/nope');
    expect(nf.status).toBe(404);
    const bad = await fetch(base + '/api/query', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops',
    });
    expect(((await bad.json()) as any).code).toBe('INVALID_ARGUMENT');
  });
});

describe('连接导出/导入路由', () => {
  it('happy path：建连接 → 导出 → 删除 → 导入恢复', async () => {
    const { fx } = await ensureStarted();
    // 经 HTTP 建一个一次性连接
    const created = await post('/api/connections', {
      id: 'c-exp', kind: 'sqlite', url: 'sqlite://./exp.db',
    });
    expect(created.json.ok).toBe(true);
    const before = fx.service.listConnections().map((m) => m.id).sort();

    // 导出
    const exp = await post('/api/connections/export', { passphrase: 'p@ss-短语12' });
    expect(exp.json.ok).toBe(true);
    const enc = exp.json.data.json as string;
    expect(typeof enc).toBe('string');
    expect(enc.length).toBeGreaterThan(0);
    // 密文不得含明文连接串
    expect(enc).not.toContain('sqlite://./exp.db');

    // 全部删除后导入恢复
    for (const id of before) {
      await fetch(`${(await ensureStarted()).base}/api/connections/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
    expect(fx.service.listConnections()).toHaveLength(0);

    const imp = await post('/api/connections/import', { json: enc, passphrase: 'p@ss-短语12' });
    expect(imp.json.ok).toBe(true);
    expect(imp.json.data.imported).toBe(before.length);
    const after = fx.service.listConnections().map((m) => m.id).sort();
    expect(after).toEqual(before);

    // 清理一次性连接，恢复基线（c1 是 fixture 基线连接，保留）
    if (after.includes('c-exp')) {
      await fetch(`${(await ensureStarted()).base}/api/connections/c-exp`, { method: 'DELETE' });
    }
  });

  it('缺/空 passphrase → 400 INVALID_ARGUMENT', async () => {
    const missing = await post('/api/connections/export', {});
    expect(missing.status).toBe(400);
    expect(missing.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });

    const empty = await post('/api/connections/export', { passphrase: '' });
    expect(empty.status).toBe(400);
    expect(empty.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });

    const impMissing = await post('/api/connections/import', { json: 'x' });
    expect(impMissing.status).toBe(400);
    expect(impMissing.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });

    const impNoJson = await post('/api/connections/import', { passphrase: 'p' });
    expect(impNoJson.status).toBe(400);
    expect(impNoJson.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
  });

  it('坏密文导入 → INVALID_ARGUMENT（口令错误或文件已损坏）', async () => {
    const bad = await post('/api/connections/import', { json: 'not-a-valid-payload', passphrase: 'valid-pass' });
    expect(bad.json).toMatchObject({
      ok: false,
      code: 'INVALID_ARGUMENT',
      error: '口令错误或文件已损坏',
    });
  });
});

/* ---------------- 响应序列化兜底（任一适配器漏出 bigint 不得崩掉整个响应） ---------------- */

describe('send 序列化兜底：payload 中的 bigint 转字符串', () => {
  it('GET /api/schema 返回含 bigint 的结构 → 200 ok，bigint 以字符串呈现（用户浏览不再见 "Do not know how to serialize a BigInt"）', async () => {
    const res = new MockRes();
    const fakeService = {
      schema: () => [
        { name: 'BIG_COL', dataType: 'NUMBER(38)', nullable: true, key: 'PRI', default: 99999999999999999999n },
        { name: 'AMT', dataType: 'NUMBER(19,0)', nullable: true, key: undefined, default: null, comment: undefined },
      ],
    } as unknown as DbToolService;
    await handleDbToolRequest(
      mockReq('GET', '/dsh-db-tool/api/schema?project=p&connId=c1&table=BIG_TAB&database=D', { host: '127.0.0.1' }, undefined),
      res as unknown as ServerResponse,
      fakeService,
      { trustedHosts: ['127.0.0.1'] },
    );
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as { ok: boolean; data: Array<{ default: string | null; key: string }> };
    expect(body.ok).toBe(true);
    const first = body.data[0] ?? ({} as { default?: string; key?: string });
    expect(first.default).toBe('99999999999999999999'); // bigint → 字符串保精度
    expect(first.key).toBe('PRI');
    expect(res.body).not.toContain('Do not know how to serialize');
  });

  it('嵌套位置的 bigint（如行内字段）同样字符串化', async () => {
    const res = new MockRes();
    const fakeService = {
      schema: () => [
        { name: 'C', dataType: 'NUMBER', nullable: true, extra: { total: 2n } },
      ],
    } as unknown as DbToolService;
    await handleDbToolRequest(
      mockReq('GET', '/dsh-db-tool/api/schema?project=p&connId=c1&table=T', { host: '127.0.0.1' }, undefined),
      res as unknown as ServerResponse,
      fakeService,
      { trustedHosts: ['127.0.0.1'] },
    );
    const body = JSON.parse(res.body) as { ok: boolean; data: Array<{ extra: { total: string } }> };
    expect(body.ok).toBe(true);
    expect(body.data[0]?.extra.total).toBe('2');
  });
});

/* ---------------- 插件版本接口（前端面板显示版本号） ---------------- */

describe('/api/version 插件版本', () => {
  it('返回真实的 package.json 版本，而不是写死常量或 unknown', async () => {
    const { json } = await get('/api/version');
    expect(json.ok).toBe(true);
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    // 必须与 package.json 一致：发版时版本号三处同步，接口跟着走，杜绝界面显示过期版本
    expect(json.data.version).toBe(pkg.version);
    expect(json.data.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('非 GET 不匹配该路由（保持 REST 语义，不误接 POST）', async () => {
    const { json } = await post('/api/version', {});
    expect(json.ok).toBe(false);
    expect(String(json.error)).toMatch(/未知路由/);
  });
});

/* ---------------- 传输页配置（项目级持久化的 HTTP 契约） ---------------- */

const DEFAULT_CFG = {
  sourceConnId: '',
  targetConnId: '',
  writeMode: 'insert',
  batchSize: 1000,
  tableConcurrency: 4,
  shardConcurrency: 4,
  overwriteStructure: false,
};

async function putCfg(pathname: string, body: unknown): Promise<{ status: number; json: any }> {
  const { base } = await ensureStarted();
  const res = await fetch(base + pathname, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as any };
}

describe('/api/transfer-config 传输页配置', () => {
  it('GET 无存档 → 完整默认 7 项；PUT 往返；按项目隔离', async () => {
    const { fx } = await ensureStarted();
    // 前面的导出/导入用例删除连接时会级联清理 c1 授权，这里恢复 rw 供失效校验用
    await putCfg('/api/grants', { projectPath: fx.projectA, connId: CONN_ID, mode: 'rw' });
    const before = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectB)}`);
    expect(before.json).toMatchObject({ ok: true, data: DEFAULT_CFG });

    const cfg = {
      sourceConnId: CONN_ID, targetConnId: CONN_ID, writeMode: 'replace',
      batchSize: 250, tableConcurrency: 8, shardConcurrency: 12, overwriteStructure: true,
    };
    const put = await putCfg('/api/transfer-config', { projectPath: fx.projectA, ...cfg });
    expect(put.json).toMatchObject({ ok: true, data: { saved: true } });
    const after = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectA)}`);
    expect(after.json.data).toEqual(cfg); // projectA 的 c1 授权为 rw：源 ro 与目标 rw 均通过
    const other = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectB)}`);
    expect(other.json.data).toEqual(DEFAULT_CFG);
  });

  it('project 别名取参；跨站 Origin 仍 403', async () => {
    const { fx } = await ensureStarted();
    const put = await putCfg('/api/transfer-config', {
      project: fx.projectB, sourceConnId: 'x', targetConnId: 'y',
    });
    expect(put.json.ok).toBe(true);
    const denied = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectA)}`, { origin: 'https://evil.example' });
    expect(denied.status).toBe(403);
    expect(denied.json.code).toBe('FORBIDDEN');
  });

  it('非法字段钳制：writeMode 回退 insert、数字按前端范围、布尔严格判等', async () => {
    const { fx } = await ensureStarted();
    const put = await putCfg('/api/transfer-config', {
      projectPath: fx.projectB,
      sourceConnId: 'a', targetConnId: 'b', writeMode: 'bogus',
      batchSize: 99999, tableConcurrency: 0, shardConcurrency: 999,
      overwriteStructure: 'true',
    });
    expect(put.json.ok).toBe(true);
    const got = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectB)}`);
    expect(got.json.data).toMatchObject({
      writeMode: 'insert', batchSize: 5000, tableConcurrency: 1,
      shardConcurrency: 32, overwriteStructure: false,
    });
  });

  it('缺 projectPath → INVALID_ARGUMENT；空 project 的 GET 返回默认值且不写盘', async () => {
    const put = await putCfg('/api/transfer-config', { sourceConnId: 'a' });
    expect(put.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
    const empty = await get('/api/transfer-config');
    expect(empty.json.data).toEqual(DEFAULT_CFG);
  });

  it('连接不存在/被删除/授权撤销与降级时，失效 id 就地回退为空串', async () => {
    const { fx } = await ensureStarted();
    const base = (await ensureStarted()).base;
    await putCfg('/api/grants', { projectPath: fx.projectA, connId: CONN_ID, mode: 'rw' });

    // 幽灵连接：GET 即回退，其余选项字段保留
    await putCfg('/api/transfer-config', {
      projectPath: fx.projectA, sourceConnId: 'ghost', targetConnId: CONN_ID,
      batchSize: 77, tableConcurrency: 3, shardConcurrency: 5,
      writeMode: 'ignore', overwriteStructure: true,
    });
    const ghost = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectA)}`);
    expect(ghost.json.data).toMatchObject({ sourceConnId: '', targetConnId: CONN_ID, batchSize: 77 });

    // 真连接：建连接 → 授权 rw → 存档可用 → 降级 ro → 目标 id 回退 → 删除连接 → 授权级联清理
    await post('/api/connections', { id: 'cfg-tmp', kind: 'sqlite', fields: { file: 'cfg-tmp.db' } });
    await putCfg('/api/grants', { projectPath: fx.projectA, connId: 'cfg-tmp', mode: 'rw' });
    await putCfg('/api/transfer-config', { projectPath: fx.projectA, sourceConnId: 'cfg-tmp', targetConnId: 'cfg-tmp' });
    const alive = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectA)}`);
    expect(alive.json.data).toMatchObject({ sourceConnId: 'cfg-tmp', targetConnId: 'cfg-tmp' });

    // 项目键大小写变体：授权按归一化键查，GET 不得把有效连接误判为失效（锁住 service 层的 normalizeProjectKey）
    const variant = fx.projectA.charAt(0).toUpperCase() + fx.projectA.slice(1);
    const variantRes = await get(`/api/transfer-config?project=${encodeURIComponent(variant)}`);
    expect(variantRes.json.data).toMatchObject({ sourceConnId: 'cfg-tmp', targetConnId: 'cfg-tmp' });

    await putCfg('/api/grants', { projectPath: fx.projectA, connId: 'cfg-tmp', mode: 'ro' });
    const downgraded = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectA)}`);
    expect(downgraded.json.data).toMatchObject({ sourceConnId: 'cfg-tmp', targetConnId: '' }); // 源 ro 可，目标 rw 不可

    await fetch(`${base}/api/grants`, {
      method: 'DELETE', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectPath: fx.projectA, connId: 'cfg-tmp' }),
    });
    const revoked = await get(`/api/transfer-config?project=${encodeURIComponent(fx.projectA)}`);
    expect(revoked.json.data).toMatchObject({ sourceConnId: '', targetConnId: '' });

    await fetch(`${base}/api/connections/cfg-tmp`, { method: 'DELETE' }); // 清理一次性连接
  });

  it('非 GET/PUT 方法 → 404（不误接 transfer/:id 通配）', async () => {
    const post404 = await post('/api/transfer-config', {});
    expect(post404.status).toBe(404);
    expect(post404.json.code).toBe('NOT_FOUND');
    const { base } = await ensureStarted();
    const del = await fetch(`${base}/api/transfer-config`, { method: 'DELETE' });
    expect(del.status).toBe(404);
  });
});

describe('GET /api/preview filters=（字段筛选，Navicat「Filter & Sort」对齐）', () => {
  it('适配器无 filterRows（KV 型）报 INVALID_ARGUMENT', async () => {
    const { fx } = await ensureStarted();
    const q = `project=${encodeURIComponent(fx.projectA)}&connId=${CONN_ID}`;
    const filters = encodeURIComponent(JSON.stringify([{ column: 'id', op: 'eq', value: '1' }]));
    const r = await get(`/api/preview?${q}&table=users&filters=${filters}`);
    expect(r.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
    expect(r.json.error).toContain('不支持数据浏览字段筛选');
  });

  it('filters 非法 JSON → INVALID_ARGUMENT', async () => {
    const { fx } = await ensureStarted();
    const q = `project=${encodeURIComponent(fx.projectA)}&connId=${CONN_ID}`;
    const r = await get(`/api/preview?${q}&table=users&filters=%5Bbroken`);
    expect(r.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
    expect(r.json.error).toContain('filters/logics 必须是合法 JSON');
  });

  it('空条件数组 → INVALID_ARGUMENT；未知操作符 → INVALID_ARGUMENT', async () => {
    const { fx } = await ensureStarted();
    const q = `project=${encodeURIComponent(fx.projectA)}&connId=${CONN_ID}`;
    const empty = await get(`/api/preview?${q}&table=users&filters=${encodeURIComponent('[]')}`);
    expect(empty.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
    expect(empty.json.error).toContain('筛选条件不能为空');
    const badOp = await get(`/api/preview?${q}&table=users&filters=${encodeURIComponent(JSON.stringify([{ column: 'id', op: 'drop', value: 'x' }]))}`);
    expect(badOp.json).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' });
    expect(badOp.json.error).toContain('未知筛选操作符');
  });

  it('支持筛选的适配器：filterRows 收到解析后条件与 logic，total 来自 countRows 筛选计数', async () => {
    const seen: { filters?: unknown; logic?: string; limit?: number; offset?: number } = {};
    const localFx = await makeFixture('rw', {
      filterRows: async (_t, filters, logic, limit, _db, offset) => {
        seen.filters = filters;
        seen.logic = logic;
        seen.limit = limit;
        seen.offset = offset;
        return { columns: ['id'], rows: [[7]], rowCount: 1, total: 3 };
      },
      countRows: async (_t, _db, _search, filters, logic) => {
        expect(filters).toEqual([{ column: 'name', op: 'contains', value: 'ali' }, { column: 'age', op: 'ge', value: '18' }]);
        expect(logic).toBe('or');
        return 3;
      },
    });
    const localServer = new DbToolHttpServer(localFx.service);
    const addr = await localServer.start();
    try {
      const q = `project=${encodeURIComponent(localFx.projectA)}&connId=${CONN_ID}`;
      const filters = encodeURIComponent(JSON.stringify([
        { column: 'name', op: 'contains', value: 'ali' },
        { column: 'age', op: 'ge', value: '18' },
      ]));
      const r = await fetch(`${addr.url}/api/preview?${q}&table=users&filters=${filters}&logic=or&limit=20&offset=20`);
      const json = (await r.json()) as any;
      expect(json.ok).toBe(true);
      expect(json.data).toMatchObject({ rowCount: 1, total: 3 });
      expect(seen.filters).toEqual([
        { column: 'name', op: 'contains', value: 'ali' },
        { column: 'age', op: 'ge', value: '18' },
      ]);
      expect(seen.logic).toBe('or');
      expect(seen.limit).toBe(20);
      expect(seen.offset).toBe(20);
    } finally {
      await localServer.stop();
      await localFx.dispose();
    }
  });
});
