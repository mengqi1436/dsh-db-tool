/**
 * MCP server 入口（mcp/index.ts）协议级测试：SDK Client + InMemoryTransport
 * 连到 createDbToolServer，覆盖工具注册（DatabaseManager 六 action 枚举 + DbToolApi）、
 * list_connections 最小化出口、危险操作 NEEDS_CONFIRMATION 与携 challenge_id 重试语义
 * （含一次性重放拒绝）、错误出口 redactError 生效。
 */
import { afterAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { normalizeProjectKey, DbToolStore } from '../../lib/store/index.js';
import { DbToolService } from '../../lib/manager.js';
import { ChallengeStore } from '../../lib/guard/index.js';
import { createDbToolServer } from '../../mcp/index.js';
import { CONN_ID, CONN_URL, fakeAdapter, makeFixture, type Fixture } from './fixture.js';
import { makeTempHome, cleanupDir } from '../store/helpers.js';

let fx: Fixture;
afterAll(async () => {
  await fx?.dispose();
});

/** 建一对已连接的（client, server）；projectPath 权威注入 fixture 已授权项目 */
async function connect(): Promise<Client> {
  if (!fx) fx = await makeFixture();
  const client = new Client({ name: 'mcp-test', version: '0.0.0' });
  const server = createDbToolServer(fx.service, { projectPath: () => normalizeProjectKey(fx.projectA) });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
}

interface ToolText {
  text: string;
  isError: boolean;
}

async function callAction(client: Client, args: Record<string, unknown>): Promise<ToolText> {
  const result = (await client.callTool({ name: 'DatabaseManager', arguments: args })) as {
    content?: Array<{ type: string; text?: string }>;
    isError?: boolean;
  };
  const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
  expect(text, '工具响应必须含 text 内容').not.toBe('');
  return { text, isError: result.isError === true };
}

describe('DatabaseManager 工具注册', () => {
  it('tools/list 含 DatabaseManager 且 action 枚举完整', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === 'DatabaseManager');
    expect(tool, 'DatabaseManager 未注册').toBeDefined();
    const enumValues = (tool?.inputSchema as { properties?: { action?: { enum?: string[] } } })?.properties?.action?.enum;
    expect(enumValues).toEqual(['list_connections', 'query', 'execute', 'schema', 'preview', 'run_script']);
    expect(tool?.description).toContain('NEEDS_CONFIRMATION');
  });

  it('tools/list 含 DbToolApi（HTTP 面白名单桥，无 _meta.ui 面板绑定）', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === 'DbToolApi');
    expect(tool, 'DbToolApi 未注册').toBeDefined();
    expect(tool?.description).toContain('FORBIDDEN_PATH');
    expect(tool?._meta, '无面板形态：不应有 _meta.ui 绑定').toBeUndefined();
  });

  it('server info 名称为 dsh-db-tool', async () => {
    const client = await connect();
    expect(client.getServerVersion()?.name).toBe('dsh-db-tool');
  });
});

describe('list_connections 最小化出口', () => {
  it('仅返回 id/kind/name，不泄露 URL 机密', async () => {
    const client = await connect();
    const { text, isError } = await callAction(client, { action: 'list_connections' });
    expect(isError).toBe(false);
    const connections = JSON.parse(text) as Array<{ id: string; kind: string }>;
    expect(connections).toEqual([expect.objectContaining({ id: CONN_ID, kind: 'mysql' })]);
    // manager.ts 契约：模型出口最小化——仅 id/kind/name，去掉 safeUrl/host/user/database 等连接细节
    for (const c of connections) {
      expect(Object.keys(c).every((k) => ['id', 'kind', 'name'].includes(k))).toBe(true);
    }
    expect(text).not.toContain('s3cret');
    expect(text).not.toContain(CONN_URL);
  });
});

describe('危险操作确认', () => {
  const DROP = 'DROP TABLE users';

  it('未带 challenge_id 的 DDL 返回 NEEDS_CONFIRMATION + challenge_id', async () => {
    const client = await connect();
    const { text, isError } = await callAction(client, { action: 'execute', conn_id: CONN_ID, statement: DROP });
    // NEEDS_CONFIRMATION 不是失败（对齐 handleToolAction：isError=true 仅用于被拒/失败）
    expect(isError).toBe(false);
    const parsed = JSON.parse(text) as { ok: boolean; code: string; challengeId: string };
    expect(parsed.ok).toBe(false);
    expect(parsed.code).toBe('NEEDS_CONFIRMATION');
    expect(parsed.challengeId).toMatch(/.+/);
    expect(text).toContain('DROP TABLE users');
  });

  it('携 challenge_id 重试同一语句成功；challenge 一次性、重放被拒', async () => {
    const client = await connect();
    const first = await callAction(client, { action: 'execute', conn_id: CONN_ID, statement: DROP });
    const { challengeId } = JSON.parse(first.text) as { challengeId: string };

    const retry = await callAction(client, {
      action: 'execute',
      conn_id: CONN_ID,
      statement: DROP,
      challenge_id: challengeId,
    });
    expect(retry.isError).toBe(false);
    expect(JSON.parse(retry.text)).toEqual(expect.objectContaining({ affectedRows: 1 }));

    const replay = await callAction(client, {
      action: 'execute',
      conn_id: CONN_ID,
      statement: DROP,
      challenge_id: challengeId,
    });
    expect(replay.isError).toBe(true);
    expect(replay.text).toContain('INVALID_CHALLENGE');
  });
});

describe('错误出口脱敏', () => {
  it('驱动错误经 redactError：URL 密码不泄露', async () => {
    // 独立 service：adapterResolver 注入抛含 URL 机密错误的假适配器（fixture 主 service 不动）
    const home = makeTempHome();
    const store = new DbToolStore(home);
    store.connections.create({ id: CONN_ID, kind: 'mysql', url: CONN_URL });
    store.grants.grant(normalizeProjectKey(fx?.projectA ?? home), CONN_ID, 'rw');
    const service = new DbToolService(store, {
      adapterResolver: async () => (conn) =>
        Promise.resolve({
          ...fakeAdapter({ connId: conn.meta.id }),
          query: async () => {
            throw new Error(`connect ECONNREFUSED ${CONN_URL}`);
          },
        }),
      challenges: new ChallengeStore({ sweepIntervalMs: 0 }),
    });
    const client = new Client({ name: 'mcp-redact-test', version: '0.0.0' });
    const server = createDbToolServer(service, { projectPath: () => normalizeProjectKey(fx?.projectA ?? home) });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
    try {
      const { text, isError } = await callAction(client, { action: 'query', conn_id: CONN_ID, sql: 'SELECT 1' });
      expect(isError).toBe(true);
      expect(text).toContain('DRIVER_ERROR');
      expect(text).not.toContain('s3cret');
      expect(text).toContain('***');
    } finally {
      await service.dispose();
      cleanupDir(home);
    }
  });
});
