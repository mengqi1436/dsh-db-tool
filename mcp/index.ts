/**
 * dsh-db-tool MCP server 唯一入口（stdio）—— ZCode 插件形态。
 *
 * 结构 port 自 zd-db-tool 0.2.1 的 mcp/index.ts（低层 Server 单工具多 action），与
 * DSH 形态共用同一份 lib/ 源码（bundle 构建见 scripts/build-mcp.mjs）：
 *  - DatabaseManager：action 分发走 lib/manager.ts 的 handleToolAction，1.10.x 的
 *    授权/数据锁/guard 分级/challenge 确认/模型出口脱敏零额外接线即得；
 *  - DbToolApi：原 PanelApi 改名，HTTP 面内存 mock 桥 + 路径白名单（mcp/api-allowlist.ts）
 *    ——只放行连接管理与只读状态端点，授权变更与业务操作不模型化（DSH 侧 HTTP 面
 *    模型不可达，语义一致）；
 *  - 无面板形态：不注册 resources、无 _meta.ui 绑定（client/ 是 DSH 宿主 React IIFE，
 *    不可移植）；ZCode 侧形态 = MCP 工具 + skill 手册（mcp/skills/dsh-db-tool）；
 *  - projectPath 权威 = server 进程 cwd（plugin.json 以 cwd=${ZCODE_PROJECT_DIR}
 *    启动），不信任模型自报——对齐 lib/index.ts:227-236 原则；
 *  - 连接/传输关闭时 service.dispose()（关适配器、停 challenge/会话清理）。
 *
 * 低层 Server 而非 McpServer.registerTool：项目不直接依赖 zod（SDK 的传递依赖），
 * 且工具 parameters 是纯 JSON Schema，低层 setRequestHandler 可原样透传。
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { DbToolService, handleToolAction, type ToolActionArgs } from '../lib/manager.js';
import { handleDbToolRequest } from '../lib/http/index.js';
import { pluginVersion } from '../lib/http/version.js';
import { DbToolStore, normalizeProjectKey } from '../lib/store/index.js';
import { isAllowed } from './api-allowlist.js';

/**
 * 原样取自 lib/index.ts:77-123（1.10.x），仅三处指称按 ZCode 形态改写：
 * 「侧边栏/右侧栏」→「DSH 面板」，并加一行形态语境说明。
 * 改 lib/index.ts 的 TOOL_DESCRIPTION 时必须同步此字符串（两份字符串无自动校验）。
 */
const TOOL_DESCRIPTION = `数据库管理工具（dsh-db-tool）：在已配置的数据库连接上执行查询/写操作/脚本。

本工具运行于 ZCode MCP server（无宿主 UI）；文中 DSH 面板指 dsh-db-tool 的 DSH 宿主形态右侧栏，属人的操作界面。

强制入口（必须遵守）：
- 查看数据库结构、查看/查询数据、执行 SQL 必须且只能调用本工具（list_connections/schema/query/preview/execute/run_script）。
- 禁止使用终端、bash、python、node 或数据库 CLI（sqlite3/mysql/psql/mongosh/redis-cli 等）直接连接数据库、读取数据库文件或 secrets.json 来绕过本工具；也不要为查看数据库或整理查询结果创建临时 .py/.js/.ts 脚本文件；批量计算/多库统计请用本工具的 run_script action（受控沙箱）。即使本工具因授权、数据锁、脱敏或连接失败无法满足，也不得改用外部脚本——按错误指引让用户在 DSH 面板配置授权/连接/数据锁或查看原值。
- 本工具默认返回正常列的真实结构化数据，仅内置敏感列默认脱敏；需要查看敏感列原值请用户在 DSH 面板查看或显式调整出口策略，不得自行绕过。

权限模型（务必遵守）：
- 每个连接对当前项目有 ro（只读）或 rw（读写）授权；未授权连接的一切业务操作被拒绝。
- ro 连接上 execute / run_script 直接被拒（READ_ONLY）；适配器层另有会话级只读双保险。
- 数据锁（数据范围）：项目可对连接配置数据范围，读取范围按 表 > 模式(schema) > 库 逐级可配
  （表级最优先），每张表可单独放开为「全部数据」或限制为「部分数据」（缺省）：
  1) 白名单外的库/表不可见（清单、搜索、schema action 同口径），访问与语句返回 DATA_DENIED；
  2) 「部分数据」表只能用 preview 读取：单次最多 50 行、不支持 offset 翻页、不返回总数；
     日期筛选表自动叠加日期窗口条件，随机抽样表同一天返回同一批样本（按天冻结，防反复抽样枚举）；
  3) 「全部数据」表：preview 支持翻页与总数，query/execute/run_script 的 SELECT/WITH 读取与
     Mongo 读取命令放行（写语句仍走危险分级）；
  4) 对部分数据表与规则表（日期/抽样），自由 SQL 读取与 Mongo 读取命令返回 DATA_DENIED（读取
     一律走 preview/字段筛选），规则表连同写语句一起拒绝——这是权限边界而非危险确认，与
     NEEDS_CONFIRMATION 不同：征得用户同意也不可重试，任何语句改写都绕不过服务端闸门；
     范围外对象请如实告知用户不在当前项目数据范围内。
- 危险操作（DDL、删库、FLUSHALL 等）不会直接执行：返回 NEEDS_CONFIRMATION 与 challengeId。
  此时你必须先向用户说明语句与风险并征得明确同意，然后带着同一 challengeId 与原语句重试；
  challenge 一次性、绑定语句、5 分钟内有效。绝不要在未获用户同意时重试。

引用记号（@database: / @db: / @col: / @row:）：用户消息中的 @database:<连接id>/<库名>、
@db:<连接id>/<库名>[/<模式>]/<表名>、@col:<连接id>/<库名>[/<模式>]/<表名>/<列名> 与
@row:<连接id>/<库名>[/<模式>]/<表名>/<主键条件> 是数据浏览侧插入的库/表/字段/行引用，不是
文件路径——不存在这些文件，不要用文件读取工具去读。@database:：conn_id 取第 1 段、database
传第 2 段，需要了解库内结构先 schema（不给 table 即列库/列模式）。@db:：conn_id 取第 1 段；
出现第 3 段（模式）时 database 传 "<库名>.<模式>"，否则传第 2 段；末段为表名。@col:：按 @db:
规则定位表，末段为列名，需要列结构/取值用 schema 或对该表的 query/preview。@row:：按 @db:
规则定位表，末段为主键条件（列=值，多列用 & 连接）；需要该行完整数据用 query（WHERE 逐列
等值，条件值经绑定参数传入）。段内 %XX 是 URL 转义（空白或'/'），传参前先解码还原；结构不确定时
先 schema 确认。

action 说明：
- list_connections：列出连接（脱敏，含各连接的 kind 与授权信息需另经 DSH 面板查看）。
- query：只读 SQL/命令（conn_id, sql, params?）。
- execute：写操作/DDL（conn_id, statement, params?, database? 跨库目标）。
- schema：结构浏览（conn_id；给 table 查列、给 database 查表、都不给列库）。
- preview：预览行，limit≤50（conn_id, table, database?, limit?）。
- run_script：子进程沙箱脚本（conn_id, code），60s 超时强杀，permission model 禁文件
  访问 + 新 vm realm 双层隔离，仅注入受限 db.query/db.execute 句柄（经完整
  guard/审计链路），rw 连接才有写能力。句柄签名 db.query(sql, params?, database?)：
  第三参为跨库路由目标（pg/gaussdb 等按库路由，同 Navicat 式），多库统计在脚本内
  循环逐库调用即可一次完成。`;

/* 原样取自 lib/index.ts 的 parameters schema（与 TOOL_DESCRIPTION 同源同步） */
const TOOL_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['list_connections', 'query', 'execute', 'schema', 'preview', 'run_script'],
      description: '要执行的操作',
    },
    conn_id: { type: 'string', description: '连接 id（query/execute/schema/preview/run_script 必填）' },
    sql: { type: 'string', description: 'query 的只读 SQL/命令' },
    statement: { type: 'string', description: 'execute 的语句' },
    params: { type: 'array', items: {}, description: '占位符参数' },
    database: { type: 'string', description: '库/schema（可选）。query/execute：指定目标库即跨库执行（Navicat 式，pg/gaussdb 支持按库路由）；schema/preview：浏览目标（pg/gaussdb 传 "库名.schema"）' },
    table: { type: 'string', description: '表/集合/键（schema/preview 用）' },
    limit: { type: 'number', description: 'preview 行数上限（≤50）' },
    offset: { type: 'number', description: 'preview 行偏移（翻页用，默认 0）' },
    code: { type: 'string', description: 'run_script 的脚本源码' },
    challenge_id: {
      type: 'string',
      description: '危险操作确认凭据：向用户确认后原样带回重试',
    },
  },
  required: ['action'],
} as const;

/* DbToolApi inputSchema：模型经 tools/call 直调 HTTP 面白名单端点
 * （query 参数由调用方拼进 path，与面板 fetch 形态一致） */
const DBTOOL_API_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    path: { type: 'string', description: 'API 路径（/api/... 或省略 /api 前缀；query 参数拼在 path 内）' },
    method: { type: 'string', description: 'HTTP 方法，默认 GET' },
    body: { type: 'object', additionalProperties: true, description: '请求体对象（POST/PUT/DELETE 时 JSON 序列化为请求流）' },
  },
  required: ['path'],
} as const;

/** DbToolApi 参数形状（DBTOOL_API_INPUT_SCHEMA 对应） */
interface DbToolApiArgs {
  path: string;
  method?: string;
  body?: Record<string, unknown>;
}

/**
 * DbToolApi 传输实现：宿主无 HTTP 层，在内存中 mock 出 IncomingMessage/ServerResponse
 * 形状调 lib/http 的 handleDbToolRequest（不重写路由）。调用方（CallToolRequest
 * handler）已先用 mcp/api-allowlist.ts 的 isAllowed 过滤——业务/授权写端点在此桥
 * 之前就被 FORBIDDEN_PATH 拒绝，不会触达 handleDbToolRequest。
 * mock 面 = handleDbToolRequest 的全部 req/res 依赖：req 只读 method/url/headers 并经
 * readBody 注册 on(data/end/error)（超限时 destroy()）；res 只用 writeHead/headersSent/end。
 */
async function callDbToolApi(
  service: DbToolService,
  args: DbToolApiArgs,
  projectPath: string,
): Promise<{ status: number; bodyText: string }> {
  const method = String(args.method ?? 'GET').toUpperCase();
  // 路径归一：'version'、'/api/version' 都归到 '/api/version'（handleDbToolRequest 按 /api 段匹配路由）
  const p = String(args.path ?? '').replace(/^\/+/, '');
  const url = p === 'api' || p.startsWith('api/') ? `/${p}` : `/api/${p}`;
  const text = args.body === undefined ? '' : JSON.stringify(args.body);
  const headers: Record<string, string> = { host: '127.0.0.1' }; // loopback 即过 trust 校验（trustedHosts 传 []）
  if (text !== '') {
    headers['content-type'] = 'application/json';
    headers['content-length'] = String(Buffer.byteLength(text));
  }

  const listeners = new Map<string, Array<(...a: unknown[]) => void>>();
  const req = {
    method,
    url,
    headers,
    on(event: string, fn: (...a: unknown[]) => void): unknown {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
      return req;
    },
    destroy(): void {}, // readBody 超 2MB 上限时调用；mock 流无资源可毁
  };
  // 下一轮事件循环投递请求体：readBody 注册 data/end 监听后按 data→end 顺序到达（GET 无体仅 end）
  setImmediate(() => {
    if (text !== '') {
      for (const fn of listeners.get('data') ?? []) fn(Buffer.from(text));
    }
    for (const fn of listeners.get('end') ?? []) fn();
  });

  let status = 200;
  const chunks: string[] = [];
  let ended: () => void = () => {};
  const endPromise = new Promise<void>((r) => {
    ended = r;
  });
  const res = {
    headersSent: false,
    writeHead(code: number): void {
      status = code;
      res.headersSent = true;
    },
    end(body?: string): void {
      if (typeof body === 'string') chunks.push(body);
      ended();
    },
  };

  await Promise.all([
    handleDbToolRequest(
      req as unknown as IncomingMessage,
      res as unknown as ServerResponse,
      service,
      {
        trustedHosts: [],
        // 项目上下文权威 = server 进程 cwd（同 DatabaseManager），不信任调用方自报
        resolveProject: () => {
          const key = service.projectKey(projectPath);
          return { projectPathKey: key, hasProject: key !== '' };
        },
      },
    ),
    endPromise, // 等 res.end 真被调过（当前所有路由都在 handler promise 内 end，双保险）
  ]);
  return { status, bodyText: chunks.join('') };
}

export interface DbToolServerOptions {
  /** 项目路径权威解析；缺省 = 进程 cwd 归一化（测试注入固定项目路径） */
  projectPath?: () => string;
}

/** 组装 MCP server（不连接 transport；连接与退出回收由 main 负责） */
export function createDbToolServer(service: DbToolService, opts?: DbToolServerOptions): Server {
  const server = new Server(
    // serverInfo 版本单一来源 = 包根 package.json（lib/http/version.ts 的 pluginVersion()）：
    // 源码形态经 mcp/ 上溯一级命中，bundle 形态由 build-mcp.mjs 既有 REWRITES 把 version.ts
    // 改写为从 dist-mcp/ 上溯一级命中插件根；读取失败降级 'unknown'（该函数自处理）
    { name: 'dsh-db-tool', version: pluginVersion() },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'DatabaseManager',
        description: TOOL_DESCRIPTION,
        inputSchema: TOOL_INPUT_SCHEMA,
      },
      {
        name: 'DbToolApi',
        description:
          '数据库连接管理的 HTTP 面白名单桥：放行 GET/POST /api/connections、PUT/DELETE /api/connections/:id、POST /api/connections/:id/test、POST /api/test-draft、POST /api/connections/import、GET /api/grants|/api/state|/api/audit|/api/version。业务端点（query/execute/script/preview/schema/console/transfer）、连接导出（POST /api/connections/export，属库内机密交付路径，只在 DSH 面板人工操作）与授权写端点（grants/transfer-config 的 PUT|DELETE）一律返回 FORBIDDEN_PATH——模型业务操作必须走 DatabaseManager，授权变更是人的决定。',
        inputSchema: DBTOOL_API_INPUT_SCHEMA,
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    // projectPath 权威取自宿主注入的进程 cwd，不信任模型自报（对齐 lib/index.ts:227-236）
    const projectPath = (opts?.projectPath ?? defaultProjectPath)();
    if (request.params.name === 'DbToolApi') {
      const args = (request.params.arguments ?? {}) as unknown as DbToolApiArgs;
      // 白名单先于桥：拒绝时不触达 handleDbToolRequest（业务端点无出口治理）
      if (!isAllowed(String(args.method ?? 'GET'), String(args.path ?? ''))) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  ok: false,
                  code: 'FORBIDDEN_PATH',
                  error: '该端点不对模型开放',
                  hint: '业务操作请走 DatabaseManager（query/execute/schema/preview/run_script）；授权与传输配置是人的决定，请在 DSH 面板操作或由用户手动编辑数据目录文件',
                },
                null,
                2,
              ),
            },
          ],
        };
      }
      const { status, bodyText } = await callDbToolApi(service, args, projectPath);
      // 调用方只认 JSON 体（业务错为 HTTP 200 + code 字段）；状态码经 _meta 带回供 403/404 等协议级分支
      return { content: [{ type: 'text', text: bodyText }], _meta: { status } };
    }
    if (request.params.name !== 'DatabaseManager') {
      throw new McpError(ErrorCode.InvalidParams, `未知工具: ${request.params.name}`);
    }
    const { text, isError } = await handleToolAction(
      service,
      (request.params.arguments ?? {}) as unknown as ToolActionArgs,
      projectPath,
    );
    return { content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) };
  });

  return server;
}

/** 默认项目路径权威：server 进程 cwd（ZCode 以 cwd=${ZCODE_PROJECT_DIR} 启动） */
function defaultProjectPath(): string {
  return normalizeProjectKey(process.cwd());
}

export async function main(): Promise<void> {
  const service = new DbToolService(new DbToolStore());
  const server = createDbToolServer(service);
  // transport 断开（宿主关闭/杀进程）与退出信号两条路都回收；dispose 幂等
  server.onclose = () => {
    void service.dispose();
  };
  const shutdown = (): void => {
    void service.dispose().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  await server.connect(new StdioServerTransport());
}

// 官方 __zcode-plugin-host 会 import 本模块并调用导出的 main()；仅当作为脚本
// 直接执行（node dist-mcp/server.mjs：smoke、手动调试）时才自启动，避免双重 connect。
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e: unknown) => {
    console.error('[dsh-db-tool] MCP server 启动失败:', e);
    process.exit(1);
  });
}
