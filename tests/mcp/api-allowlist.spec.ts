/**
 * DbToolApi 路径白名单契约测试（mcp/api-allowlist.ts，新增安全面的裁判）：
 *  - 纯函数层：放行表逐条命中；拒绝表逐条不命中；
 *  - 协议层：SDK Client callTool('DbToolApi', …) 走完整链——白名单拒绝在触达
 *    handleDbToolRequest 之前返回 isError + FORBIDDEN_PATH；放行端点正常透传。
 * 按契约写不放宽（AGENTS.md：测试是裁判）。
 */
import { afterAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { normalizeProjectKey } from '../../lib/store/index.js';
import { isAllowed, ALLOWLIST } from '../../mcp/api-allowlist.js';
import { createDbToolServer } from '../../mcp/index.js';
import { CONN_ID, makeFixture, type Fixture } from './fixture.js';

let fx: Fixture;
afterAll(async () => {
  await fx?.dispose();
});

async function connect(): Promise<{ client: Client }> {
  if (!fx) fx = await makeFixture();
  const client = new Client({ name: 'allowlist-test', version: '0.0.0' });
  const server = createDbToolServer(fx.service, { projectPath: () => normalizeProjectKey(fx.projectA) });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return { client };
}

/** 经完整协议链调 DbToolApi，返回 { isError, json } */
async function callApi(client: Client, args: Record<string, unknown>): Promise<{ isError: boolean; json: unknown; text: string }> {
  const result = (await client.callTool({ name: 'DbToolApi', arguments: args })) as {
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { isError: result.isError === true, json, text };
}

describe('isAllowed 纯函数层：放行表', () => {
  it('放行表逐条命中（含路径归一形态）', () => {
    // 只读状态端点
    expect(isAllowed('GET', '/api/version')).toBe(true);
    expect(isAllowed('GET', 'version')).toBe(true); // 省略 /api 前缀同归
    expect(isAllowed('GET', '/api/state')).toBe(true);
    expect(isAllowed('GET', '/api/audit')).toBe(true);
    // 连接管理
    expect(isAllowed('GET', '/api/connections')).toBe(true);
    expect(isAllowed('POST', '/api/connections')).toBe(true);
    expect(isAllowed('PUT', '/api/connections/c-abc123')).toBe(true);
    expect(isAllowed('DELETE', '/api/connections/c-abc123')).toBe(true);
    expect(isAllowed('POST', '/api/connections/c-abc123/test')).toBe(true);
    expect(isAllowed('POST', '/api/test-draft')).toBe(true);
    expect(isAllowed('POST', '/api/connections/import')).toBe(true);
    // 授权只读查看
    expect(isAllowed('GET', '/api/grants')).toBe(true);
  });

  it('放行端点带 query 参数仍放行（只按 pathname 判定）', () => {
    expect(isAllowed('GET', '/api/grants?project=%2Fhome%2Fdemo')).toBe(true);
    expect(isAllowed('GET', '/api/audit?limit=100')).toBe(true);
    expect(isAllowed('GET', '/api/state?project=x')).toBe(true);
    // query 不改变路由目标：pathname 仍需命中放行表
    expect(isAllowed('GET', '/api/query?sql=SELECT')).toBe(false);
  });

  it('ALLOWLIST 常量与放行表一致（方法全大写、模式锚定 /api 开头）', () => {
    expect(ALLOWLIST.length).toBeGreaterThan(0);
    for (const rule of ALLOWLIST) {
      for (const m of rule.methods) expect(m).toBe(m.toUpperCase());
      expect(rule.pattern.source.startsWith('^\\/api\\/')).toBe(true);
    }
  });
});

describe('isAllowed 纯函数层：拒绝表', () => {
  it('业务操作端点全方法拒绝（模型必须走 DatabaseManager）', () => {
    for (const path of ['/api/query', '/api/execute', '/api/script', '/api/preview', '/api/schema', '/api/tables', '/api/schemas', '/api/databases', '/api/search-tables']) {
      for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
        expect(isAllowed(method, path), `${method} ${path} 应拒绝`).toBe(false);
      }
    }
  });

  it('控制台 / 传输 / 授权写 / 项目上下文端点拒绝', () => {
    for (const path of ['/api/console/begin', '/api/console/exec', '/api/console/commit', '/api/console/rollback']) {
      for (const method of ['GET', 'POST']) {
        expect(isAllowed(method, path), `${method} ${path} 应拒绝`).toBe(false);
      }
    }
    for (const path of ['/api/transfer/start', '/api/transfer/t1/cancel', '/api/transfer/t1', '/api/transfer/live', '/api/transfer-log', '/api/transfer-history', '/api/transfer-history/clear']) {
      for (const method of ['GET', 'POST']) {
        expect(isAllowed(method, path), `${method} ${path} 应拒绝`).toBe(false);
      }
    }
    // 授权写与传输配置写：授权变更不模型化
    expect(isAllowed('PUT', '/api/grants')).toBe(false);
    expect(isAllowed('DELETE', '/api/grants')).toBe(false);
    expect(isAllowed('PUT', '/api/transfer-config')).toBe(false);
    expect(isAllowed('GET', '/api/transfer-config')).toBe(false);
    expect(isAllowed('POST', '/api/project-context')).toBe(false);
  });

  it('深层路径与未知路径拒绝（白名单是显式 allowlist）', () => {
    expect(isAllowed('GET', '/api/connections/c1/sub/deeper')).toBe(false);
    expect(isAllowed('GET', '/api/nonexistent')).toBe(false);
    expect(isAllowed('GET', '/api')).toBe(false);
    expect(isAllowed('', '')).toBe(false);
  });

  it('连接导出动作拒绝（库内机密交付不经模型），导入保持放行', () => {
    // F3 收窄：导出动作（POST，HTTP 面唯一形态）包含全部连接凭据，只在 DSH 面板人工操作；
    // GET 从未放行；PUT/DELETE 命中的是「编辑/删除连接 :id」单层路由规则（既有行为，与导出动作无关）
    expect(isAllowed('POST', '/api/connections/export')).toBe(false);
    expect(isAllowed('GET', '/api/connections/export')).toBe(false);
    expect(isAllowed('POST', '/api/connections/import')).toBe(true);
  });
});

describe('DbToolApi 协议层', () => {
  it('拒绝端点返回 isError:true 且 code=FORBIDDEN_PATH（不触达业务路由）', async () => {
    const { client } = await connect();
    const { isError, json } = await callApi(client, { path: '/api/query', method: 'POST', body: { connId: CONN_ID, sql: 'SELECT 1' } });
    expect(isError).toBe(true);
    expect(json).toEqual(expect.objectContaining({ ok: false, code: 'FORBIDDEN_PATH' }));
  });

  it('放行端点 GET /api/connections 返回连接 JSON 数组（fixture 已建连接）', async () => {
    const { client } = await connect();
    const { isError, json } = await callApi(client, { path: '/api/connections' });
    expect(isError).toBe(false);
    const list = json as { ok: boolean; data: Array<{ id: string }> };
    expect(list.ok).toBe(true);
    expect(list.data.map((c) => c.id)).toContain(CONN_ID);
  });

  it('授权写端点 PUT /api/grants 被拒', async () => {
    const { client } = await connect();
    const { isError, json } = await callApi(client, {
      path: '/api/grants',
      method: 'PUT',
      body: { projectPath: fx?.projectA, connId: CONN_ID, mode: 'rw' },
    });
    expect(isError).toBe(true);
    expect(json).toEqual(expect.objectContaining({ ok: false, code: 'FORBIDDEN_PATH' }));
  });

  it('连接导出 POST /api/connections/export 返回 FORBIDDEN_PATH（导入保持放行命中）', async () => {
    const { client } = await connect();
    const denied = await callApi(client, { path: '/api/connections/export', method: 'POST', body: { passphrase: 'p@ssw0rd1' } });
    expect(denied.isError).toBe(true);
    expect(denied.json).toEqual(expect.objectContaining({ ok: false, code: 'FORBIDDEN_PATH' }));
    // 放行命中 = 不返回协议级 FORBIDDEN_PATH（import 的业务结果不在本用例契约内，写路径副作用由 store 测试覆盖）
    const imported = await callApi(client, { path: '/api/connections/import', method: 'POST', body: { json: '{}', passphrase: 'p@ssw0rd1' } });
    expect(imported.isError).toBe(false);
    expect((imported.json as { code?: string }).code).not.toBe('FORBIDDEN_PATH');
  });

  it('只读端点 GET /api/grants 放行', async () => {
    const { client } = await connect();
    const { isError, json } = await callApi(client, { path: '/api/grants' });
    expect(isError).toBe(false);
    expect(json).toEqual(expect.objectContaining({ ok: true }));
  });
});
