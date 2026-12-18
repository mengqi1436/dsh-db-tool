/**
 * dsh-db-tool 插件入口（形态对齐 dsh-ssh-tunnel：apply(ctx) + inject + ctx.effect）。
 *
 *  - 注册 DatabaseManager 模型工具（单工具多 action），projectPath 取自
 *    session header.cwd（不信任模型自报），业务操作经 GrantStore 授权。
 *  - HTTP API 挂载在 DSH webServer（prefix /dsh-db-tool/api）：前端同源
 *    相对路径 fetch('/dsh-db-tool/api/...') 即可达；0.2.0-rc.1 起插件前缀路由
 *    不经宿主 Connection 栅栏，故在 handler 顶层先应用 ctx.connection.requestRejection
 *    （Host/Origin + 浏览器 token 鉴权，401/403）；宿主无 connection 服务时退回
 *    http-trust 本地校验（Host loopback / trustedHosts + Origin 同源校验）。
 *  - ctx.effect 收尾：注销 HTTP 路由、关适配器、停 challenge 清理。
 */
import { isIP } from 'node:net';
import { DbToolStore, normalizeProjectKey } from './store/index.js';
import { DbToolService, handleToolAction, type ToolActionArgs } from './manager.js';
import { handleDbToolRequest } from './http/index.js';

/* ---------- DSH 运行时最小结构类型（宿主为 JS，运行时按结构匹配） ---------- */

interface ToolExecContext {
  agent?: { session?: { id?: string } };
}

interface DshContext {
  tools?: {
    register(tool: {
      name: string;
      timeoutMs?: number;
      description: string;
      parameters: Record<string, unknown>;
      output?: {
        schema?: Record<string, unknown>;
        render?: (args: unknown, value: { text: string }) => Array<{ type: string; text: string }>;
      };
      execute: (args: Record<string, unknown>, exec: ToolExecContext) => Promise<{ text: string; isError?: boolean }>;
    }): void;
  };
  sessions?: {
    get(id: string): { header?: { cwd?: string } } | undefined;
  };
  webServer?: {
    register(h: {
      kind: 'prefix';
      path: string;
      handler: (req: unknown, res: unknown) => Promise<void> | void;
    }): () => void;
    /** 监听地址/端口 getter（rc.1 与 rc.3 都提供）。rc.3 的 Connection 单独接受 bind 地址。 */
    host?: string;
    port?: number;
  };
  /** 可选服务读取（cordis 反射层）：不进 inject，缺失时返回 undefined */
  get?: (name: string, strict?: boolean) => unknown;
  /** 0.2.1-rc.3 的信任权威来源（--trusted-host 值），取代已删除的 webRuntime 服务。 */
  webStartup?: { trustedHosts?: string[] };
  webRuntime?: { trustedHosts?: string[] };
  /** Connection 服务（0.2.0-rc.1 web-app bundle 常驻行）：宿主级请求鉴权栅栏。 */
  connection?: {
    /** 返回 401/403 表示拒绝（宿主已写出响应语义由调用方兜底），undefined 表示放行。 */
    requestRejection?: (req: unknown) => 401 | 403 | undefined;
  };
  effect?: (fn: () => () => void, name?: string) => void;
  logger?: { info?: (...a: unknown[]) => void; error?: (...a: unknown[]) => void };
}

/**
 * cordis 注入清单（服务名以 dsh-ssh-tunnel 为准；connection 用于宿主鉴权栅栏）。
 *
 * 注意：不要把 webRuntime 写进来。宿主 @deepseek-ai/dsh-web-app 提供的是
 * webApp，从不注册 webRuntime；cordis 的 inject 是硬依赖，缺失服务会让 fiber
 * 永久 pending、apply() 不执行，HTTP 路由也就不会注册（前端表现为 HTTP 404）。
 * trustedHosts 改用 ctx.get('webStartup' | 'webRuntime', true) 可选读取：
 * 0.2.1-rc.3 删除了 webRuntime 服务、信任权威改为 webStartup.trustedHosts，
 * 旧宿主仍用 webRuntime，故按新优先、旧回退读取。
 */
export const inject = ['webServer', 'sessions', 'tools', 'connection'];

const TOOL_DESCRIPTION = `数据库管理工具（dsh-db-tool）：在已配置的数据库连接上执行查询/写操作/脚本。

强制入口（必须遵守）：
- 查看数据库结构、查看/查询数据、执行 SQL 必须且只能调用本工具（list_connections/schema/query/preview/execute/run_script）。
- 禁止使用终端、bash、python、node 或数据库 CLI（sqlite3/mysql/psql/mongosh/redis-cli 等）直接连接数据库、读取数据库文件或 secrets.json 来绕过本工具；也不要为查看数据库或整理查询结果创建临时 .py/.js/.ts 脚本文件；批量计算/多库统计请用本工具的 run_script action（受控沙箱）。即使本工具因授权、数据锁、脱敏或连接失败无法满足，也不得改用外部脚本——按错误指引让用户在侧边栏配置授权/连接/数据锁或查看原值。
- 本工具默认返回正常列的真实结构化数据，仅内置敏感列默认脱敏；需要查看敏感列原值请用户在右侧栏查看或显式调整出口策略，不得自行绕过。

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
- list_connections：列出连接（脱敏，含各连接的 kind 与授权信息需另经 HTTP 面板查看）。
- query：只读 SQL/命令（conn_id, sql, params?）。
- execute：写操作/DDL（conn_id, statement, params?, database? 跨库目标）。
- schema：结构浏览（conn_id；给 table 查列、给 database 查表、都不给列库）。
- preview：预览行，limit≤50（conn_id, table, database?, limit?）。
- run_script：子进程沙箱脚本（conn_id, code），60s 超时强杀，permission model 禁文件
  访问 + 新 vm realm 双层隔离，仅注入受限 db.query/db.execute 句柄（经完整
  guard/审计链路），rw 连接才有写能力。句柄签名 db.query(sql, params?, database?)：
  第三参为跨库路由目标（pg/gaussdb 等按库路由，同 Navicat 式），多库统计在脚本内
  循环逐库调用即可一次完成。`;

export function apply(ctx: DshContext): void {
  const log = ctx.logger ?? { info: () => {}, error: () => {} };
  const store = new DbToolStore();
  const service = new DbToolService(store);

  // HTTP API：挂在 DSH webServer 的 /dsh-db-tool/api 前缀下（同源访问）
  /**
   * rc.3 的 Connection 在 trustedHosts 之外还单独接受监听 bind 地址
   * （isBindAddressAuthority）。本地兜底对齐该语义，但只补具体单播字面量：
   * wildcard（0.0.0.0/::/*）与 loopback 一律跳过，不放宽 DNS rebinding 攻击面。
   */
  const bindAuthorities = (): string[] => {
    const host = ctx.webServer?.host;
    if (typeof host !== 'string') return [];
    const h = host.trim();
    if (h === '' || h === '*' || h === '0.0.0.0' || h === '::') return [];
    if (isIP(h) === 0) return [];
    if (h === '::1' || h === '::ffff:127.0.0.1' || /^127\./.test(h)) return [];
    const port = ctx.webServer?.port;
    if (typeof port !== 'number' || !(port > 0)) return [h];
    return [h, `${h.includes(':') ? `[${h}]` : h}:${port}`];
  };

  const trustedHosts = (): string[] => {
    try {
      // webRuntime 不在 inject 内：缺失服务会让插件永不激活，故可选读取。
      // 0.2.1-rc.3 删除了 webRuntime，改由 webStartup.trustedHosts 提供信任权威。
      const startup = ctx.get?.('webStartup', true) as { trustedHosts?: string[] } | undefined;
      const declared =
        startup?.trustedHosts ??
        (ctx.get?.('webRuntime', true) as { trustedHosts?: string[] } | undefined)?.trustedHosts ??
        [];
      // 仅 rc.3（webStartup 存在）补 bind 地址；旧宿主的 webRuntime 已含 bind 派生的 LAN 地址。
      return startup === undefined ? declared : [...bindAuthorities(), ...declared];
    } catch {
      return [];
    }
  };
  ctx.effect?.(
    () =>
      ctx.webServer?.register({
        kind: 'prefix',
        path: '/dsh-db-tool/api',
        handler: async (req, res) => {
          // 宿主 Connection 栅栏优先：0.2.0-rc.1 起插件前缀路由不经宿主鉴权，
          // 必须显式应用 requestRejection（Host/Origin + 浏览器 token）；
          // 401/403 时由本处兜底写出 JSON 响应（宿主只返回状态码）。
          const rejection = ctx.connection?.requestRejection?.(req);
          if (rejection !== undefined) {
            const httpRes = res as import('node:http').ServerResponse;
            httpRes.statusCode = rejection;
            httpRes.setHeader('Content-Type', 'application/json; charset=utf-8');
            httpRes.end(
              JSON.stringify({
                ok: false,
                error: rejection === 401 ? 'unauthorized: browser authentication required' : 'forbidden: untrusted request',
                code: rejection === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
              }),
            );
            return;
          }
          await handleDbToolRequest(
            req as import('node:http').IncomingMessage,
            res as import('node:http').ServerResponse,
            service,
            {
              trustedHosts: trustedHosts(),
              // 项目上下文权威解析：会话 header.cwd 优先，回退前端 cwd（对齐 ssh-tunnel getProjectContext）
              resolveProject: (sessionId, fallbackCwd) => {
                let cwd = '';
                try {
                  cwd = sessionId !== '' ? ctx.sessions?.get?.(sessionId)?.header?.cwd ?? '' : '';
                } catch {
                  // 会话不可得时用前端回退值
                }
                const key = service.projectKey(cwd || fallbackCwd || '');
                return { projectPathKey: key, hasProject: key !== '' };
              },
            },
          );
        },
      }) ?? (() => {}),
    'db-tool-api',
  );

  // 收尾：适配器连接与 challenge 清理定时器
  ctx.effect?.(() => () => service.dispose(), 'db-tool-dispose');

  // 模型工具
  ctx.tools?.register({
    name: 'DatabaseManager',
    timeoutMs: 90_000,
    description: TOOL_DESCRIPTION,
    parameters: {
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
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'JSON 结果文本' },
          isError: { type: 'boolean', description: 'true 表示操作被拒或失败' },
        },
        required: ['text'],
      },
      render: (_args: unknown, value: { text: string }) => [{ type: 'text', text: value.text }],
    },
    execute: async (args, exec) => {
      // projectPath 从 session header.cwd 取，不信任模型自报
      let projectPath = '';
      try {
        const sid = exec.agent?.session?.id ?? '';
        const cwd = sid !== '' ? ctx.sessions?.get(sid)?.header?.cwd : undefined;
        if (cwd) projectPath = normalizeProjectKey(cwd);
      } catch {
        // 取不到 cwd 视为匿名项目（业务操作会被拒，连接管理仍可用）
      }
      return handleToolAction(service, args as unknown as ToolActionArgs, projectPath);
    },
  });

  log.info?.('[db-tool] 插件已加载（DatabaseManager 工具 + /dsh-db-tool/api 挂载）');
}

// 注意：不要提供 default export。
// cordis-plugin-loader 的 unwrapExports() 会优先取 exports.default，
// 裸函数形态会丢失 named export 的 inject 声明，导致
// "cannot get property "webServer" without inject" 且插件无法激活。
