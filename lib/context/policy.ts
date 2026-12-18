/**
 * 模型上下文数据保护策略（Phase 1 P0）。
 *
 * 四种模式：
 *  - balanced（默认）：命中 rules 的列按规则处理；未命中时仅内置敏感列 mask（***），
 *    非敏感列原样返回——保证结构化数据可正常查看，只对敏感列默认脱敏。
 *    balanced 下显式 allow 规则可放行指定敏感列（由用户配置决定）；
 *  - strict：所有单元格/叶子值一律 token 化，真实值不出进程；
 *  - allowlist：仅 rules 中 action='allow' 的列原样返回，其余按规则 token/mask/hide，
 *    未命中列默认 token；内置敏感列即使被 allow 规则命中也不放行（强制 token）；
 *  - off：关闭出口治理，原样返回，并在出口审计记录 egress=off。
 *
 * 规则按声明顺序匹配，首条命中生效；column/table/database/schema 缺省为通配，
 * 名称比较大小写不敏感，支持 '*' 通配。环境变量 DSH_DB_TOOL_EGRESS_MODE 可覆盖
 * 默认 mode（仅 balanced/strict/allowlist/off，非法值忽略；显式传入的 mode 优先）。
 */
export type EgressMode = 'balanced' | 'strict' | 'allowlist' | 'off';
export type EgressAction = 'token' | 'mask' | 'allow' | 'hide';

export interface ContextRule {
  column?: string;
  table?: string;
  database?: string;
  schema?: string;
  action: EgressAction;
}

export interface ContextPolicy {
  mode: EgressMode;
  rules: ContextRule[];
  /** 单次结果最多返回行数（默认 200） */
  maxRows: number;
  /** 单次结果序列化后的最大字节数（UTF-8，默认 262144） */
  maxBytes: number;
  /** 单个单元格字符串最大字符数（默认 4096） */
  maxCellChars: number;
  /** 令牌存活时间（毫秒，默认 600000） */
  tokenTtlMs: number;
}

export const DEFAULT_EGRESS_MODE: EgressMode = 'balanced';
export const DEFAULT_MAX_ROWS = 200;
export const DEFAULT_MAX_BYTES = 262144;
export const DEFAULT_MAX_CELL_CHARS = 4096;
export const DEFAULT_TOKEN_TTL_MS = 600_000;
export const EGRESS_MODE_ENV = 'DSH_DB_TOOL_EGRESS_MODE';

export const DEFAULT_CONTEXT_POLICY: Readonly<ContextPolicy> = Object.freeze({
  mode: DEFAULT_EGRESS_MODE,
  rules: [],
  maxRows: DEFAULT_MAX_ROWS,
  maxBytes: DEFAULT_MAX_BYTES,
  maxCellChars: DEFAULT_MAX_CELL_CHARS,
  tokenTtlMs: DEFAULT_TOKEN_TTL_MS,
});

const MODES: ReadonlySet<string> = new Set<EgressMode>(['balanced', 'strict', 'allowlist', 'off']);
const ACTIONS: ReadonlySet<string> = new Set<EgressAction>(['token', 'mask', 'allow', 'hide']);

function isMode(v: unknown): v is EgressMode {
  return typeof v === 'string' && MODES.has(v);
}

function isAction(v: unknown): v is EgressAction {
  return typeof v === 'string' && ACTIONS.has(v);
}

function positiveInt(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

function normalizeRules(input: unknown): ContextRule[] {
  if (!Array.isArray(input)) return [];
  const rules: ContextRule[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const r = raw as Record<string, unknown>;
    if (!isAction(r['action'])) continue;
    const rule: ContextRule = { action: r['action'] };
    for (const key of ['column', 'table', 'database', 'schema'] as const) {
      const val = r[key];
      if (typeof val === 'string' && val.trim() !== '') rule[key] = val.trim();
    }
    rules.push(rule);
  }
  return rules;
}

/** 环境变量中的出口模式：非法值忽略（返回 undefined） */
export function envEgressMode(env: NodeJS.ProcessEnv = process.env): EgressMode | undefined {
  const raw = env[EGRESS_MODE_ENV];
  return isMode(raw) ? raw : undefined;
}

/**
 * 归一化策略：缺省字段补默认值，非法 mode/action 忽略，数值钳制为正整数。
 * 未显式给出 mode 时读 DSH_DB_TOOL_EGRESS_MODE（合法才覆盖默认 balanced）。
 */
export function normalizeContextPolicy(input?: unknown, env: NodeJS.ProcessEnv = process.env): ContextPolicy {
  const base: Record<string, unknown> =
    input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const mode = isMode(base['mode']) ? base['mode'] : (envEgressMode(env) ?? DEFAULT_EGRESS_MODE);
  return {
    mode,
    rules: normalizeRules(base['rules']),
    maxRows: positiveInt(base['maxRows'], DEFAULT_MAX_ROWS),
    maxBytes: positiveInt(base['maxBytes'], DEFAULT_MAX_BYTES),
    maxCellChars: positiveInt(base['maxCellChars'], DEFAULT_MAX_CELL_CHARS),
    tokenTtlMs: positiveInt(base['tokenTtlMs'], DEFAULT_TOKEN_TTL_MS),
  };
}

/** 解析策略（别名：供调用方传入部分策略/未知输入时统一归一） */
export function resolveContextPolicy(input?: unknown): ContextPolicy {
  return normalizeContextPolicy(input);
}

/** 内置敏感列词表（整词匹配） */
const SENSITIVE_WORDS: ReadonlySet<string> = new Set([
  'password', 'passwd', 'pwd', 'secret', 'token',
  'authorization', 'cookie',
  'phone', 'mobile', 'tel', 'email', 'mail', 'address',
  '身份证', '银行卡', '手机号', '邮箱', '住址',
]);

/** 去分隔符后做包含匹配的词（覆盖 id_card / bank_card / api_key / 驼峰组合等） */
const SENSITIVE_COMPACT: readonly string[] = [
  'password', 'passwd', 'pwd', 'secret', 'token',
  'apikey', 'accesskey', 'privatekey',
  'authorization', 'cookie',
  'idcard', 'idno', 'bankcard', 'cardno',
  'phone', 'mobile', 'email', 'mail', 'address',
  '身份证', '银行卡', '手机号', '邮箱', '住址',
];

/** 列名拆词：驼峰与 _/-/空白都视为分隔符，统一小写 */
function columnWords(column: string): string[] {
  return column
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase()
    .split(/[_\-\s]+/)
    .filter((w) => w.length > 0);
}

/** 内置敏感列识别：大小写不敏感，归一 _/-/驼峰 */
export function isSensitiveColumn(column: string): boolean {
  const words = columnWords(column);
  if (words.some((w) => SENSITIVE_WORDS.has(w))) return true;
  const compact = words.join('');
  return SENSITIVE_COMPACT.some((s) => compact.includes(s));
}

export interface ColumnContext {
  column?: string;
  table?: string;
  database?: string;
  schema?: string;
}

function sameName(pattern: string, value: string | undefined): boolean {
  if (pattern === '*') return true;
  if (value === undefined) return false;
  return pattern.toLowerCase() === value.toLowerCase();
}

/** 规则是否匹配当前列/键上下文（缺省字段为通配；指定字段时上下文缺失则不匹配） */
export function matchContextRule(rule: ContextRule, ctx: ColumnContext): boolean {
  if (rule.column !== undefined && !sameName(rule.column, ctx.column)) return false;
  if (rule.table !== undefined && !sameName(rule.table, ctx.table)) return false;
  if (rule.database !== undefined && !sameName(rule.database, ctx.database)) return false;
  if (rule.schema !== undefined && !sameName(rule.schema, ctx.schema)) return false;
  return true;
}

export interface EgressDecision {
  action: EgressAction;
  /** allowlist 下 allow 规则命中内置敏感列 → 强制改判 token（其余模式恒 false） */
  sensitiveBlocked: boolean;
}

/** 计算某列/键的最终动作与敏感列拦截标记 */
export function resolveEgressDecision(policy: ContextPolicy, ctx: ColumnContext): EgressDecision {
  if (policy.mode === 'off') return { action: 'allow', sensitiveBlocked: false };
  if (policy.mode === 'strict') return { action: 'token', sensitiveBlocked: false };
  const rule = policy.rules.find((r) => matchContextRule(r, ctx));
  if (rule) {
    const action = rule.action;
    if (action === 'allow' && policy.mode === 'allowlist' && ctx.column !== undefined && isSensitiveColumn(ctx.column)) {
      return { action: 'token', sensitiveBlocked: true };
    }
    return { action, sensitiveBlocked: false };
  }
  if (policy.mode === 'allowlist') return { action: 'token', sensitiveBlocked: false };
  // balanced：未命中规则时只默认脱敏内置敏感列，其余列原样返回，保证数据可正常查看
  if (ctx.column !== undefined && isSensitiveColumn(ctx.column)) return { action: 'mask', sensitiveBlocked: false };
  return { action: 'allow', sensitiveBlocked: false };
}

/** 计算某列/键的最终动作（不带敏感列标记） */
export function resolveEgressAction(policy: ContextPolicy, ctx: ColumnContext): EgressAction {
  return resolveEgressDecision(policy, ctx).action;
}
