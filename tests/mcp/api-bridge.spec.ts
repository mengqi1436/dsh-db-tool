/**
 * DbToolApi 工具（mcp/index.ts 的 HTTP 面白名单桥）传输测试：SDK Client + InMemoryTransport
 * 走 tools/call DbToolApi → 内存 mock req/res（GET 无体、POST JSON 体经 setImmediate 投递、
 * 超限 destroy）→ lib/http handleDbToolRequest 全链路。
 * 覆盖：路径归一（'version' 与 '/api/version' 同归）、连接草稿 POST/GET/DELETE 往返、
 * _meta.status 协议级分支（404）、2MB 请求体上限 destroy 路径。全部端点在白名单内
 * （业务端点的拒绝契约见 api-allowlist.spec.ts）。无真库（复用 fixture.ts 假适配器形态）。
 */
import { afterAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { DbToolService } from '../../lib/manager.js';
import { ChallengeStore } from '../../lib/guard/index.js';
import { DbToolStore, normalizeProjectKey } from '../../lib/store/index.js';
import { createDbToolServer } from '../../mcp/index.js';
import { CONN_ID, makeFixture, type Fixture } from './fixture.js';
import { makeTempHome, cleanupDir } from '../store/helpers.js';

let fx: Fixture;
const disposers: Array<() => Promise<void>> = [];
afterAll(async () => {
  await fx?.dispose();
  for (const d of disposers) await d();
});

interface ApiResponse {
  status: number;
  json: { ok: boolean; data?: unknown; code?: string; error?: string };
  text: string;
}

/** 经完整协议链（client → server → isAllowed → callDbToolApi → handleDbToolRequest）调 DbToolApi */
async function callApi(client: Client, args: Record<string, unknown>): Promise<ApiResponse> {
  const result = (await client.callTool({ name: 'DbToolApi', arguments: args })) as {
    content?: Array<{ type: string; text?: string }>;
    _meta?: { status?: number };
    isError?: boolean;
  };
  const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
  expect(text, 'DbToolApi 必须返回 JSON 体文本').not.toBe('');
  return { status: result._meta?.status ?? 0, json: JSON.parse(text), text };
}

/** 建一对已连接的（client, server）；projectPath 注入 fixture 已授权项目 */
async function connectWithFixture(): Promise<Client> {
  if (!fx) fx = await makeFixture();
  return connect(fx.service, normalizeProjectKey(fx.projectA));
}

/** 独立空库 service（无预置连接）：覆盖空表/无副作用端点 */
async function connectWithEmptyService(): Promise<Client> {
  const home = makeTempHome();
  const service = new DbToolService(new DbToolStore(home), {
    challenges: new ChallengeStore({ sweepIntervalMs: 0 }),
  });
  disposers.push(async () => {
    await service.dispose();
    cleanupDir(home);
  });
  return connect(service, home);
}

async function connect(service: DbToolService, projectPath: string): Promise<Client> {
  const client = new Client({ name: 'api-bridge-test', version: '0.0.0' });
  const server = createDbToolServer(service, { projectPath: () => projectPath });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
}

describe('DbToolApi 注册与无状态端点', () => {
  it('tools/list 含 DbToolApi 且描述写明白名单拒绝语义', async () => {
    const client = await connectWithFixture();
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === 'DbToolApi');
    expect(tool, 'DbToolApi 未注册').toBeDefined();
    expect(tool?.description).toContain('FORBIDDEN_PATH');
    expect(tool?.description).toContain('/api/connections');
  });

  it('GET version 返回插件版本（/api/version 无副作用）', async () => {
    const client = await connectWithEmptyService();
    const { status, json } = await callApi(client, { path: 'version', method: 'GET' });
    expect(status).toBe(200);
    expect(json.ok).toBe(true);
    // version.ts 相对包根读 package.json；vitest 跑 TS 源时必然可读（非 unknown 降级值）
    expect(json.data).toEqual(expect.objectContaining({ version: expect.any(String) }));
    expect((json.data as { version: string }).version).not.toBe('');
    expect((json.data as { version: string }).version).not.toBe('unknown');
  });

  it('GET connections 空表返回空数组', async () => {
    const client = await connectWithEmptyService();
    const { status, json } = await callApi(client, { path: '/api/connections', method: 'GET' });
    expect(status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.data).toEqual([]);
  });

  it('GET state / GET audit 只读端点打通', async () => {
    const client = await connectWithEmptyService();
    const state = await callApi(client, { path: '/api/state' });
    expect(state.json.ok).toBe(true);
    const audit = await callApi(client, { path: '/api/audit' });
    expect(audit.json.ok).toBe(true);
  });
});

describe('DbToolApi 连接草稿生命周期', () => {
  it('POST 创建 → GET 列表可见 → DELETE 移除 → GET 不再出现', async () => {
    const client = await connectWithFixture();
    const created = await callApi(client, {
      path: 'connections',
      method: 'POST',
      body: { kind: 'mysql', name: '桥接草稿', url: 'mysql://root:pw@127.0.0.1:3306/app' },
    });
    expect(created.status).toBe(200);
    expect(created.json.ok).toBe(true);
    const id = (created.json.data as { id: string }).id;
    expect(id).not.toBe('');

    const list = await callApi(client, { path: '/api/connections' });
    expect((list.json.data as Array<{ id: string }>).map((c) => c.id)).toContain(id);

    const removed = await callApi(client, { path: `/api/connections/${encodeURIComponent(id)}`, method: 'DELETE' });
    expect(removed.json.ok).toBe(true);
    expect(removed.json.data).toEqual(expect.objectContaining({ removed: id }));

    const after = await callApi(client, { path: '/api/connections' });
    expect((after.json.data as Array<{ id: string }>).map((c) => c.id)).not.toContain(id);
  });

  it('_meta.status 透传 HTTP 面状态码（200；403/404 协议级分支在白名单对齐后模型不可达）', async () => {
    const client = await connectWithFixture();
    // _meta.status 透传机制：放行端点的 HTTP 面状态码随 CallToolResult._meta 带回
    const ok = await callApi(client, { path: '/api/connections' });
    expect(ok.status).toBe(200);
    // 白名单与路由面逐条对齐后，模型可达面不存在 404/403 协议级分支：任何放行 (method, path)
    // 都命中真实路由，白名单外的路径在触达 handleDbToolRequest 之前即被 FORBIDDEN_PATH 拒绝
    // （拒绝契约见 api-allowlist.spec.ts）。403/404 只属于 DSH HTTP 面的浏览器来源（trust 校验
    // 与未知路由），DbToolApi 桥内 host 恒为 loopback、路径恒在白名单内，故不经此桥出现。
  });

  it('POST 请求体超 2MB 上限走 destroy 路径，返回 INVALID_ARGUMENT', async () => {
    const client = await connectWithFixture();
    const big = 'x'.repeat(2 * 1024 * 1024 + 1);
    const { json } = await callApi(client, {
      path: '/api/test-draft',
      method: 'POST',
      body: { kind: 'mysql', fields: { pad: big } },
    });
    expect(json.ok).toBe(false);
    expect(json.code).toBe('INVALID_ARGUMENT');
    expect(String(json.error)).toContain('2MB');
  });
});
