/**
 * DbToolApi 路径白名单（mcp/index.ts 的模型可达 HTTP 面闸门，纯函数模块）。
 *
 * 设计依据：DSH 侧 HTTP 面是面板（人）专属，模型可达的业务面只有 DatabaseManager
 * （经 guard 风险分级 / challenge 确认 / 项目授权 / 模型出口脱敏的完整链路；HTTP 面的
 * 业务端点没有出口治理）。本白名单让无 DSH 宿主的 ZCode 用户经模型完成连接配置，
 * 同时保住两条线：
 *   1. 「授权是人的决定」——/api/grants 的 PUT|DELETE 与 /api/transfer-config 的 PUT
 *      不放行，授权与数据锁变更不可由模型发起；
 *   2. 「业务操作必走确认链」——query/execute/script/preview/schema/console/transfer
 *      一律拒绝，模型业务操作只能走 DatabaseManager。
 *
 * 放行表逐条对应 lib/http/index.ts route() 的路由面（白名单是显式 allowlist，
 * 新增路由不会自动放行——扩权必须改这里并同步 tests/mcp/api-allowlist.spec.ts）。
 */

export interface AllowRule {
  /** HTTP 方法（已归一为大写） */
  methods: string[];
  /** 路径模式（归一化后必以 /api 开头、无尾斜杠） */
  pattern: RegExp;
  /** 放行理由（文档性） */
  note: string;
}

export const ALLOWLIST: readonly AllowRule[] = [
  { methods: ['GET'], pattern: /^\/api\/version$/, note: '插件版本号（无副作用）' },
  { methods: ['GET'], pattern: /^\/api\/state$/, note: '连接/授权状态只读视图' },
  { methods: ['GET'], pattern: /^\/api\/audit$/, note: '审计日志只读查看' },
  { methods: ['GET', 'POST'], pattern: /^\/api\/connections$/, note: '连接清单 / 新建连接' },
  { methods: ['PUT', 'DELETE'], pattern: /^\/api\/connections\/[^/]+$/, note: '编辑 / 删除连接' },
  { methods: ['POST'], pattern: /^\/api\/connections\/[^/]+\/test$/, note: '连通性测试' },
  { methods: ['POST'], pattern: /^\/api\/test-draft$/, note: '保存前测试连接草稿（不落库）' },
  // 连接导出（/api/connections/export）不放行：导出包含全部连接凭据，属库内机密交付路径，
  // 只在 DSH 面板人工操作、不经模型（契约见 tests/mcp/api-allowlist.spec.ts）
  { methods: ['POST'], pattern: /^\/api\/connections\/import$/, note: '连接导入（口令加密包；导出不在此桥，仅 DSH 面板人工操作）' },
  { methods: ['GET'], pattern: /^\/api\/grants$/, note: '授权只读查看（PUT|DELETE 拒绝：授权是人的决定）' },
];

/** 归一路径：'version'、'/api/version'、'api/version' 同归 '/api/version'（与 mcp/index.ts 桥同口径） */
export function normalizeApiPath(rawPath: string): string {
  const p = String(rawPath ?? '').replace(/^\/+/, '');
  return p === 'api' || p.startsWith('api/') ? `/${p}` : `/api/${p}`;
}

/** DbToolApi 是否放行该 method+path（纯函数，供 mcp/index.ts 在触达 handleDbToolRequest 之前调用） */
export function isAllowed(method: string, rawPath: string): boolean {
  const m = String(method ?? 'GET').toUpperCase();
  // 只按 pathname 判定：放行端点的 query 参数（如 /api/grants?project=…、/api/audit?limit=…）
  // 拼在 path 内传给 HTTP 面，不改变路由目标；HTTP 面用 URL 解析后同口径
  const path = normalizeApiPath(String(rawPath ?? '').split('?')[0]!).replace(/\/+$/, '') || '/api';
  return ALLOWLIST.some((rule) => rule.methods.includes(m) && rule.pattern.test(path));
}
