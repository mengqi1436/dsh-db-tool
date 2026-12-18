/**
 * 模型出口数据治理（纯逻辑 + 薄接入）。
 *
 * applyModelEgress：
 *  - QueryResult：逐列按策略 token/mask/allow/hide；NULL 保持 null；balanced 下非敏感列
 *    原样返回（对象/数组保留结构），敏感列默认 mask；strict/allowlist 下 token/mask 折叠
 *    敏感值；hide 删除列并同步 rows 索引；保留 columns/rowCount/truncated/total，
 *    附加 _meta:{resultId, mode, policy, tokenCount, redactions}；
 *  - 任意 JSON（run_script 返回值）：递归叶子值，对象键名作为列上下文匹配规则；
 *    顶层对象附加 _meta，顶层数组包装为 { data, _meta }。
 *  - 先按 maxRows/maxCellChars 截断，再按 maxBytes 做序列化字节预算裁剪，
 *    截断时标 truncated:true 并给出 hint。
 *  - off 模式原样返回，并通过 ctx.audit 记录 egress=off。
 *
 * applySchemaEgress：schema/表清单结果的 default/comment 脱敏（strict 与未放行
 * 的 allowlist/敏感列固定 ***；balanced 下非敏感列原样；off 原样）。
 */
import { randomUUID } from 'node:crypto';
import type { QueryResult } from '../adapters/types.js';
import {
  normalizeContextPolicy,
  resolveEgressDecision,
  type ContextPolicy,
  type EgressDecision,
  type EgressMode,
} from './policy.js';
import type { TokenVault } from './token-vault.js';

export const EGRESS_MASK = '***';
export const EGRESS_BASE_HINT =
  '模型工具结果为按策略治理后的视图：敏感列以 *** 或 dbtok_ 令牌表示（取决于策略，balanced 默认仅敏感列 mask）；令牌仅可放入 params 绑定参数回填（SQL/statement 文本内不解引用），禁止写入长期记忆或文件。禁止改用终端/bash/python/数据库 CLI 直连数据库绕过本工具；敏感列原值请让用户在右侧栏查看或调整策略。';
export const EGRESS_TRUNCATED_HINT = '结果已按策略预算截断（maxRows/maxBytes/maxCellChars），请缩小查询范围或分页。';

export interface EgressContext {
  projectKey: string;
  connId: string;
  table?: string;
  database?: string;
  schema?: string;
  /** 结果 id 生成（测试可注入确定性实现） */
  nextResultId?: () => string;
  /** 审计回调：off 模式必须收到 ('egress', 'mode=off') */
  audit?: (action: string, statement: string) => void;
}

export interface EgressRedactions {
  token: number;
  mask: number;
  hidden: number;
  sensitiveBlocked: number;
  truncatedCells: number;
  truncatedRows: number;
}

export interface EgressMeta {
  resultId: string;
  mode: EgressMode;
  policy: { mode: EgressMode; maxRows: number; maxBytes: number; maxCellChars: number; tokenTtlMs: number };
  tokenCount: number;
  redactions: EgressRedactions;
  truncated?: boolean;
  hint?: string;
  returnedRows?: number;
  originalRowCount?: number;
}

export type GovernedQueryResult = QueryResult & {
  truncated: boolean;
  hint?: string;
  _meta: EgressMeta;
};

interface Counters {
  token: number;
  mask: number;
  hidden: number;
  sensitiveBlocked: number;
  truncatedCells: number;
  truncatedRows: number;
}

function emptyCounters(): Counters {
  return { token: 0, mask: 0, hidden: 0, sensitiveBlocked: 0, truncatedCells: 0, truncatedRows: 0 };
}

interface GovernState {
  pol: ContextPolicy;
  vault: TokenVault;
  ctx: EgressContext;
  counters: Counters;
}

const HIDE_SENTINEL: unique symbol = Symbol('egress-hide');

/** QueryResult 结构识别（columns/rows/rowCount 三者齐备） */
export function isQueryResult(v: unknown): v is QueryResult {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const r = v as Record<string, unknown>;
  return Array.isArray(r['columns']) && Array.isArray(r['rows']) && typeof r['rowCount'] === 'number';
}

function serializedBytes(v: unknown): number {
  return Buffer.byteLength(JSON.stringify(v) ?? '', 'utf8');
}

/** 按 UTF-8 字节安全截断字符串（不切断多字节字符） */
function truncateUtf8(s: string, maxBytes: number): string {
  if (Buffer.byteLength(s, 'utf8') <= maxBytes) return s;
  let out = '';
  let bytes = 0;
  for (const ch of s) {
    const b = Buffer.byteLength(ch, 'utf8');
    if (bytes + b > maxBytes) break;
    out += ch;
    bytes += b;
  }
  return out;
}

function nextResultId(ctx: EgressContext): string {
  return ctx.nextResultId ? ctx.nextResultId() : `egr_${randomUUID()}`;
}

function truncateCellString(s: string, st: GovernState): string {
  if (s.length <= st.pol.maxCellChars) return s;
  st.counters.truncatedCells += 1;
  return s.slice(0, st.pol.maxCellChars);
}

function issueToken(value: unknown, column: string | undefined, st: GovernState, decision: EgressDecision): string {
  const token = st.vault.issue(value, {
    projectKey: st.ctx.projectKey,
    connId: st.ctx.connId,
    ...(st.ctx.table !== undefined ? { table: st.ctx.table } : {}),
    ...(column !== undefined ? { column } : {}),
  });
  st.counters.token += 1;
  if (decision.sensitiveBlocked) st.counters.sensitiveBlocked += 1;
  return token;
}

function buildMeta(
  pol: ContextPolicy,
  resultId: string,
  counters: Counters,
  truncated: boolean,
  budgetHit: boolean,
  returnedRows?: number,
  originalRowCount?: number,
): EgressMeta {
  const hint = truncated
    ? `${EGRESS_BASE_HINT} ${EGRESS_TRUNCATED_HINT}${budgetHit ? '（已达到字节预算上限）' : ''}`
    : EGRESS_BASE_HINT;
  const meta: EgressMeta = {
    resultId,
    mode: pol.mode,
    policy: {
      mode: pol.mode,
      maxRows: pol.maxRows,
      maxBytes: pol.maxBytes,
      maxCellChars: pol.maxCellChars,
      tokenTtlMs: pol.tokenTtlMs,
    },
    tokenCount: counters.token,
    redactions: {
      token: counters.token,
      mask: counters.mask,
      hidden: counters.hidden,
      sensitiveBlocked: counters.sensitiveBlocked,
      truncatedCells: counters.truncatedCells,
      truncatedRows: counters.truncatedRows,
    },
    hint,
    ...(truncated ? { truncated: true } : {}),
    ...(returnedRows !== undefined ? { returnedRows } : {}),
    ...(originalRowCount !== undefined ? { originalRowCount } : {}),
  };
  return meta;
}

/** 单元格治理：NULL 保持 null；对象/BLOB/数组整体 token；字符串按策略截断 */
function governCell(raw: unknown, decision: EgressDecision, column: string, st: GovernState): unknown {
  if (raw === null || raw === undefined) return raw;
  if (decision.action === 'mask') {
    st.counters.mask += 1;
    return EGRESS_MASK;
  }
  if (decision.action === 'allow') {
    if (typeof raw === 'string') return truncateCellString(raw, st);
    // balanced 下非敏感列的对象/数组（JSON 列、文档型结果）保留原始结构，不折叠成令牌
    return raw;
  }
  if (
    typeof raw === 'object' ||
    typeof raw === 'string' ||
    typeof raw === 'number' ||
    typeof raw === 'boolean' ||
    typeof raw === 'bigint'
  ) {
    return issueToken(raw, column, st, decision);
  }
  return raw;
}

function governQueryResult(result: QueryResult, pol: ContextPolicy, vault: TokenVault, ctx: EgressContext): GovernedQueryResult {
  const st: GovernState = { pol, vault, ctx, counters: emptyCounters() };
  const resultId = nextResultId(ctx);
  const originalRowCount = result.rowCount;
  const decisions = result.columns.map((col) =>
    resolveEgressDecision(pol, { column: col, table: ctx.table, database: ctx.database, schema: ctx.schema }),
  );
  const kept: number[] = [];
  const outColumns: string[] = [];
  decisions.forEach((d, i) => {
    if (d.action === 'hide') {
      st.counters.hidden += 1;
      return;
    }
    kept.push(i);
    outColumns.push(result.columns[i] ?? '');
  });
  let rows: unknown[][] = result.rows.map((row) =>
    kept.map((idx) => {
      const decision = decisions[idx]!;
      const raw = (row as unknown[])[idx];
      return governCell(raw ?? null, decision, result.columns[idx] ?? '', st);
    }),
  );
  let truncated = result.truncated === true;
  if (rows.length > pol.maxRows) {
    st.counters.truncatedRows = rows.length - pol.maxRows;
    rows = rows.slice(0, pol.maxRows);
    truncated = true;
  }
  if (st.counters.truncatedCells > 0) truncated = true;

  const build = (
    columns: string[],
    rowSlice: unknown[][],
    isTruncated: boolean,
    budgetHit: boolean,
  ): GovernedQueryResult => {
    const meta = buildMeta(pol, resultId, st.counters, isTruncated, budgetHit, rowSlice.length, originalRowCount);
    const out: Record<string, unknown> = {
      columns,
      rows: rowSlice,
      rowCount: originalRowCount,
      truncated: isTruncated,
    };
    if (result.total !== undefined) out['total'] = result.total;
    out['_meta'] = meta;
    if (isTruncated) out['hint'] = meta.hint;
    return out as unknown as GovernedQueryResult;
  };

  let finalColumns = outColumns;
  let finalRows = rows;
  let budgetHit = false;
  let out = build(finalColumns, finalRows, truncated, budgetHit);
  if (serializedBytes(out) > pol.maxBytes) {
    budgetHit = true;
    truncated = true;
    // 二分查找预算内可保留的最大行数（保留原行顺序前缀）
    let lo = 0;
    let hi = rows.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const candidate = build(finalColumns, rows.slice(0, mid), true, true);
      if (serializedBytes(candidate) <= pol.maxBytes) lo = mid;
      else hi = mid - 1;
    }
    finalRows = rows.slice(0, lo);
    out = build(finalColumns, finalRows, true, true);
    if (serializedBytes(out) > pol.maxBytes) {
      // 单行仍超预算（列数极多）：放弃列与行，只保留元数据
      finalColumns = [];
      finalRows = [];
      out = build(finalColumns, finalRows, true, true);
    }
  }
  return out;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** 递归治理任意 JSON：对象键名作为列上下文；容器保留结构，叶子按策略 token/mask/allow */
function walkJson(v: unknown, column: string | undefined, st: GovernState): unknown {
  if (v === null || v === undefined) return v;
  const decision = resolveEgressDecision(st.pol, {
    column,
    table: st.ctx.table,
    database: st.ctx.database,
    schema: st.ctx.schema,
  });
  if (decision.action === 'hide') {
    st.counters.hidden += 1;
    return HIDE_SENTINEL;
  }
  if (decision.action === 'mask') {
    st.counters.mask += 1;
    return EGRESS_MASK;
  }
  if (Array.isArray(v)) return v.map((el) => walkJson(el, column, st));
  if (isPlainObject(v)) {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) {
      if (k === '_meta') continue; // 保留键位给出口元数据，避免脚本伪造/冲突
      const governed = walkJson(val, k, st);
      if (governed !== HIDE_SENTINEL) out[k] = governed;
    }
    return out;
  }
  if (decision.action === 'allow') {
    if (typeof v === 'string') return truncateCellString(v, st);
    // BLOB/Date/Buffer 等非普通对象：即使 allow 也整体 token 化，不泄露字节
    if (typeof v === 'object') return issueToken(v, column, st, decision);
    return v;
  }
  if (
    typeof v === 'object' ||
    typeof v === 'string' ||
    typeof v === 'number' ||
    typeof v === 'boolean' ||
    typeof v === 'bigint'
  ) {
    return issueToken(v, column, st, decision);
  }
  return v;
}

function governJson(value: unknown, pol: ContextPolicy, vault: TokenVault, ctx: EgressContext): unknown {
  const st: GovernState = { pol, vault, ctx, counters: emptyCounters() };
  const resultId = nextResultId(ctx);
  const governed = walkJson(value, undefined, st);
  if (governed === HIDE_SENTINEL) {
    return { _meta: buildMeta(pol, resultId, st.counters, true, false), truncated: true, hint: EGRESS_BASE_HINT + ' ' + EGRESS_TRUNCATED_HINT };
  }
  if (governed === null || typeof governed !== 'object') {
    if (typeof governed === 'string' && serializedBytes(governed) > pol.maxBytes) {
      st.counters.truncatedCells += 1;
      return truncateUtf8(governed, pol.maxBytes);
    }
    return governed;
  }
  const wrapped: Record<string, unknown> = Array.isArray(governed) ? { data: governed } : (governed as Record<string, unknown>);
  let truncated = st.counters.truncatedCells > 0;
  let budgetHit = false;
  const makeOut = (data: Record<string, unknown>, isTruncated: boolean, budget: boolean): Record<string, unknown> => {
    const meta = buildMeta(pol, resultId, st.counters, isTruncated, budget);
    const out: Record<string, unknown> = { ...data, _meta: meta };
    if (isTruncated) {
      out['truncated'] = true;
      out['hint'] = meta.hint;
    }
    return out;
  };
  let out = makeOut(wrapped, truncated, false);
  if (serializedBytes(out) > pol.maxBytes) {
    budgetHit = true;
    truncated = true;
    const clone: Record<string, unknown> = { ...wrapped };
    if (Array.isArray(clone['data'])) {
      const arr = clone['data'] as unknown[];
      let lo = 0;
      let hi = arr.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        const candidate = makeOut({ ...clone, data: arr.slice(0, mid) }, true, true);
        if (serializedBytes(candidate) <= pol.maxBytes) lo = mid;
        else hi = mid - 1;
      }
      clone['data'] = arr.slice(0, lo);
    }
    out = makeOut(clone, true, true);
    if (serializedBytes(out) > pol.maxBytes) {
      const keys = Object.keys(clone).filter((k) => k !== 'data' && k !== 'hint' && k !== 'truncated');
      for (let i = keys.length - 1; i >= 0 && serializedBytes(out) > pol.maxBytes; i--) {
        delete clone[keys[i]!];
        out = makeOut(clone, true, true);
      }
    }
    if (serializedBytes(out) > pol.maxBytes && Array.isArray(clone['data']) && clone['data'].length === 0) {
      delete clone['data'];
      out = makeOut(clone, true, true);
    }
  }
  return out;
}

function maskSchemaValue(v: unknown, decision: EgressDecision, pol: ContextPolicy): unknown {
  if (v === '') return '';
  if (pol.mode === 'strict') return EGRESS_MASK;
  if (decision.action === 'allow') return v;
  return EGRESS_MASK;
}

/**
 * 模型出口统一入口：QueryResult 或任意 JSON。
 * off 模式原样返回并通过 ctx.audit 审计 egress=off。
 */
export function applyModelEgress(
  value: unknown,
  policy: ContextPolicy,
  vault: TokenVault,
  ctx: EgressContext,
): unknown {
  const pol = normalizeContextPolicy(policy);
  if (pol.mode === 'off') {
    ctx.audit?.('egress', 'mode=off');
    return value;
  }
  if (isQueryResult(value)) return governQueryResult(value, pol, vault, ctx);
  return governJson(value, pol, vault, ctx);
}

/**
 * schema/表清单结果治理：ColumnInfo 的 default/comment、TableInfo 的 comment 脱敏；
 * strict 或 allowlist 未放行的列固定 ***，allowlist 显式 allow 的列原样，off 原样。
 */
export function applySchemaEgress(
  value: unknown,
  policy: ContextPolicy,
  vault: TokenVault,
  ctx: EgressContext,
): unknown {
  const pol = normalizeContextPolicy(policy);
  if (pol.mode === 'off') {
    ctx.audit?.('egress', 'mode=off');
    return value;
  }
  if (!Array.isArray(value)) return applyModelEgress(value, pol, vault, ctx);
  if (value.length === 0 || value.every((x) => typeof x === 'string')) return value;
  const out: unknown[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      out.push(item);
      continue;
    }
    const rec = item as Record<string, unknown>;
    const colName = typeof rec['name'] === 'string' ? rec['name'] : undefined;
    const decision = resolveEgressDecision(pol, {
      column: colName,
      table: ctx.table,
      database: ctx.database,
      schema: ctx.schema,
    });
    if (decision.action === 'hide') continue;
    const copy: Record<string, unknown> = { ...rec };
    if ('dataType' in rec) {
      for (const field of ['default', 'comment'] as const) {
        if (copy[field] !== undefined && copy[field] !== null) {
          copy[field] = maskSchemaValue(copy[field], decision, pol);
        }
      }
    } else if (copy['comment'] !== undefined && copy['comment'] !== null) {
      copy['comment'] = maskSchemaValue(copy['comment'], decision, pol);
    }
    out.push(copy);
  }
  return out;
}
