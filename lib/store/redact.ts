/**
 * 审计/日志脱敏原语：SQL 词法级脱敏、搜索/筛选值、数据库错误、自由文本 PII。
 * 纯函数、无外部依赖；任何异常都降级为安全占位，绝不抛错。
 */
import { createHash } from 'node:crypto';

const SQL_KEYWORDS = new Set([
  'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'REPLACE', 'CREATE', 'ALTER', 'DROP', 'TRUNCATE',
  'RENAME', 'WITH', 'EXPLAIN', 'ANALYZE', 'SHOW', 'SET', 'RESET', 'BEGIN', 'START', 'COMMIT',
  'ROLLBACK', 'SAVEPOINT', 'RELEASE', 'GRANT', 'REVOKE', 'CALL', 'EXEC', 'EXECUTE', 'DECLARE',
  'USE', 'COPY', 'VACUUM', 'PRAGMA', 'ATTACH', 'DETACH', 'VALUES', 'TABLE', 'LOCK', 'UNLOCK',
  'PREPARE', 'DEALLOCATE', 'DO', 'LISTEN', 'NOTIFY', 'COMMENT', 'REFRESH', 'REINDEX', 'CLUSTER',
  'CHECKPOINT', 'LOAD', 'IMPORT', 'EXPORT', 'UPSERT',
]);

function sha256Hex(input: string): string {
  try {
    return createHash('sha256').update(input, 'utf8').digest('hex');
  } catch {
    return '0'.repeat(64);
  }
}

/** 原文 sha256 前 12 位（statementHash / lastKeyHash 等不可逆指纹） */
export function hashValue(v: string): string {
  return sha256Hex(String(v)).slice(0, 12);
}

function isIdentStart(ch: string): boolean {
  if (ch === '') return false;
  const c = ch.charCodeAt(0);
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || ch === '_' || c > 127;
}

function isIdentPart(ch: string): boolean {
  if (ch === '') return false;
  const c = ch.charCodeAt(0);
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || ch === '_' || ch === '$' || c > 127;
}

/** 跳过空白/注释/前导括号后的首个关键字（用于判定是否 SQL 与 fallback） */
function leadingKeyword(src: string): string {
  let i = 0;
  for (;;) {
    while (i < src.length && /\s/.test(src.charAt(i))) i++;
    if (src.startsWith('--', i)) {
      const nl = src.indexOf('\n', i + 2);
      if (nl < 0) return '';
      i = nl + 1;
      continue;
    }
    if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) return '';
      i = end + 2;
      continue;
    }
    if (src.charAt(i) === '(') {
      i++;
      continue;
    }
    break;
  }
  const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
  return m ? m[0] : '';
}

const COMMENT_MAX = 80;
function truncateComment(body: string): string {
  return body.length <= COMMENT_MAX ? body : body.slice(0, COMMENT_MAX) + '…';
}

/** 从 start（开引号位置）扫描到闭引号之后；支持双写引号与反斜杠转义；未闭合返回 -1 */
function consumeQuoted(src: string, start: number, quote: string): number {
  let i = start + 1;
  const n = src.length;
  while (i < n) {
    const ch = src.charAt(i);
    if (ch === '\\' && quote !== '`') {
      if (i + 1 >= n) return -1;
      i += 2;
      continue;
    }
    if (ch === quote) {
      if (src.charAt(i + 1) === quote) {
        i += 2;
        continue;
      }
      return i + 1;
    }
    i++;
  }
  return -1;
}

const VALUE_KEYWORDS = /\b(?:LIKE|ILIKE|RLIKE|REGEXP|IN|BETWEEN|VALUES|SET|THEN|ELSE|WHEN|DEFAULT)\s*$/i;
const VALUE_OPERATOR = /(?:=|<>|!=|<=|>=|<|>|\|\||&&)\s*$/;

/** 双引号在 PG/SQLite/Oracle 是标识符、在 MySQL 可作字符串：按前文位置保守判定 */
function isDoubleQuotedValueContext(out: string): boolean {
  const trimmed = out.replace(/\s+$/, '');
  if (trimmed === '') return false;
  if (VALUE_OPERATOR.test(trimmed)) return true;
  if (VALUE_KEYWORDS.test(trimmed)) return true;
  if (/[,(]$/.test(trimmed)) {
    const tail = trimmed.slice(0, -1);
    const re = /\b(VALUES|SET|IN|SELECT|FROM|WHERE|INSERT|UPDATE|JOIN|ON|BY|GROUP|ORDER)\b/gi;
    let last = '';
    let m: RegExpExecArray | null;
    while ((m = re.exec(tail)) !== null) last = m[1] ?? '';
    return /^(VALUES|SET|IN)$/i.test(last);
  }
  return false;
}

/** 词法扫描 SQL；未闭合字符串/注释/美元引号返回 null（由调用方走 fallback） */
function scanSql(src: string): string | null {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src.charAt(i);
    if (/\s/.test(ch)) {
      out += ch;
      i++;
      continue;
    }
    if (ch === '-' && src.charAt(i + 1) === '-') {
      const nl = src.indexOf('\n', i + 2);
      const end = nl < 0 ? n : nl;
      out += '--' + truncateComment(src.slice(i + 2, end));
      i = end;
      if (nl >= 0) {
        out += '\n';
        i = nl + 1;
      }
      continue;
    }
    if (ch === '/' && src.charAt(i + 1) === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) return null;
      out += '/*' + truncateComment(src.slice(i + 2, end)) + '*/';
      i = end + 2;
      continue;
    }
    if (ch === "'") {
      const next = consumeQuoted(src, i, "'");
      if (next < 0) return null;
      out += '?';
      i = next;
      continue;
    }
    if (ch === '"') {
      const next = consumeQuoted(src, i, '"');
      if (next < 0) return null;
      const token = src.slice(i, next);
      out += isDoubleQuotedValueContext(out) ? '?' : token;
      i = next;
      continue;
    }
    if (ch === '`') {
      const next = consumeQuoted(src, i, '`');
      if (next < 0) return null;
      out += src.slice(i, next);
      i = next;
      continue;
    }
    if (ch === '[' && isIdentStart(src.charAt(i + 1))) {
      let j = i + 1;
      let closed = -1;
      while (j < n) {
        if (src.charAt(j) === ']') {
          if (src.charAt(j + 1) === ']') {
            j += 2;
            continue;
          }
          closed = j;
          break;
        }
        j++;
      }
      if (closed >= 0) {
        out += src.slice(i, closed + 1);
        i = closed + 1;
        continue;
      }
      out += ch;
      i++;
      continue;
    }
    if (ch === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(src.slice(i));
      if (m) {
        const tag = m[0];
        const close = src.indexOf(tag, i + tag.length);
        if (close < 0) return null;
        out += '?';
        i = close + tag.length;
        continue;
      }
      if (/[0-9]/.test(src.charAt(i + 1))) {
        let j = i + 1;
        while (j < n && /[0-9]/.test(src.charAt(j))) j++;
        out += src.slice(i, j);
        i = j;
        continue;
      }
      out += ch;
      i++;
      continue;
    }
    if (ch === '0' && (src.charAt(i + 1) === 'x' || src.charAt(i + 1) === 'X') && /[0-9A-Fa-f]/.test(src.charAt(i + 2))) {
      let j = i + 2;
      while (j < n && /[0-9A-Fa-f]/.test(src.charAt(j))) j++;
      out += '?';
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src.charAt(i + 1)))) {
      let j = i;
      if (ch === '.') j++;
      while (j < n && /[0-9]/.test(src.charAt(j))) j++;
      if (src.charAt(j) === '.') {
        j++;
        while (j < n && /[0-9]/.test(src.charAt(j))) j++;
      }
      if (src.charAt(j) === 'e' || src.charAt(j) === 'E') {
        let k = j + 1;
        if (src.charAt(k) === '+' || src.charAt(k) === '-') k++;
        if (/[0-9]/.test(src.charAt(k))) {
          while (k < n && /[0-9]/.test(src.charAt(k))) k++;
          j = k;
        }
      }
      out += '?';
      i = j;
      continue;
    }
    if (/[EeNnXxBb]/.test(ch) && src.charAt(i + 1) === "'") {
      const next = consumeQuoted(src, i + 1, "'");
      if (next < 0) return null;
      out += '?';
      i = next;
      continue;
    }
    if (isIdentStart(ch) || ch === '$') {
      let j = i + 1;
      while (j < n && isIdentPart(src.charAt(j))) j++;
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (ch === ':') {
      let j = i + 1;
      if (src.charAt(j) === ':') {
        out += '::';
        i = j + 1;
        continue;
      }
      if (isIdentStart(src.charAt(j)) || /[0-9]/.test(src.charAt(j))) {
        j++;
        while (j < n && isIdentPart(src.charAt(j))) j++;
        out += src.slice(i, j);
        i = j;
        continue;
      }
      out += ch;
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function clampText(text: string, limit: number, hash: string): { text: string; hash: string; truncated: boolean } {
  if (text.length <= limit) return { text, hash, truncated: false };
  return { text: text.slice(0, limit) + '…', hash, truncated: true };
}

/**
 * SQL 语句脱敏：替换字符串/数字/十六进制/美元引号字面量为 ?，保留关键字、标识符、表名、
 * 占位符、注释与结构（注释超 80 字符截断）。hash 始终对原文计算 sha256 前 12 位。
 * 非 SQL 的短审计描述（PREVIEW/SEARCH/中文说明等）原样保留（仅按 maxLen 截断）。
 */
export function redactStatement(sql: string, maxLen = 512): { text: string; hash: string; truncated: boolean } {
  const src = typeof sql === 'string' ? sql : String(sql ?? '');
  const hash = hashValue(src);
  const limit = Number.isFinite(maxLen) && maxLen > 0 ? Math.floor(maxLen) : 512;
  try {
    const kw = leadingKeyword(src);
    if (kw === '' || !SQL_KEYWORDS.has(kw.toUpperCase())) {
      return clampText(src, limit, hash);
    }
    const scanned = scanSql(src);
    if (scanned === null) {
      return clampText(`${kw.toUpperCase()} ‹redacted sha256:${hash} len=${src.length}›`, limit, hash);
    }
    return clampText(scanned, limit, hash);
  } catch {
    return clampText(`SQL ‹redacted sha256:${hash} len=${src.length}›`, limit, hash);
  }
}

/** 搜索关键字指纹（不落原文）：search(sha256:xxxxxxxxxxxx,len=11) */
export function redactSearchValue(v: string): string {
  const s = typeof v === 'string' ? v : String(v ?? '');
  return `search(sha256:${hashValue(s)},len=${s.length})`;
}

const FILTER_VALUE_KEYS = new Set(['value', 'value2', 'values', 'val', 'keyword', 'search', 'text']);
const FILTER_STRUCT_KEYS = new Set(['column', 'op', 'connector', 'logic', 'logics', 'operator', 'type']);
const FILTER_RECURSE_KEYS = new Set(['conditions', 'filters', 'items', 'rules', 'and', 'or', 'not', 'negate']);

function sanitizeFilterNode(v: unknown, depth: number): unknown {
  if (depth > 8) return '***';
  if (Array.isArray(v)) return v.map((x) => sanitizeFilterNode(x, depth + 1));
  if (v !== null && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      const lk = k.toLowerCase();
      if (FILTER_VALUE_KEYS.has(lk)) {
        out[k] = '***';
      } else if (FILTER_RECURSE_KEYS.has(lk)) {
        out[k] = val !== null && typeof val === 'object' ? sanitizeFilterNode(val, depth + 1) : val;
      } else if (FILTER_STRUCT_KEYS.has(lk)) {
        out[k] = typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean' || val === null ? val : '***';
      } else {
        out[k] = '***';
      }
    }
    return out;
  }
  if (v === null || v === undefined) return v;
  return '***';
}

/** 筛选条件脱敏（用于审计描述）：仅保留 column/op/connector 等结构，value/value2 → '***' */
export function redactFilters(filters: unknown): string {
  try {
    if (filters === null || filters === undefined) return '';
    if (typeof filters === 'string') {
      try {
        return JSON.stringify(sanitizeFilterNode(JSON.parse(filters), 0));
      } catch {
        return '***';
      }
    }
    return JSON.stringify(sanitizeFilterNode(filters, 0));
  } catch {
    return '***';
  }
}

const SENSITIVE_KEY = 'password|passwd|pwd|token|secret|api_key|access_token|auth|credential';
const KEY_VALUE_RE = new RegExp(`(\\b(?:${SENSITIVE_KEY})\\s*[=:]\\s*)(?:"[^"]*"|'[^']*'|[^\\s&;,'"]+)`, 'gi');
const JSON_DOUBLE_RE = new RegExp(`("(?:${SENSITIVE_KEY})"\\s*:\\s*)"[^"]*"`, 'gi');
const JSON_SINGLE_RE = new RegExp(`('(?:${SENSITIVE_KEY})'\\s*:\\s*)'[^']*'`, 'gi');

function redactCommonPatterns(text: string): string {
  let out = text;
  // URL userinfo 密码：scheme://user:pass@host
  out = out.replace(/\b([a-z][a-z0-9+.-]*:\/\/[^:@/\s]*:)([^@/\s]+)(@)/gi, '$1***$3');
  // Bearer / 裸 JWT
  out = out.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer ***');
  out = out.replace(/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g, '***');
  // JSON / key=value 形态
  out = out.replace(JSON_DOUBLE_RE, '$1"***"');
  out = out.replace(JSON_SINGLE_RE, "$1'***'");
  out = out.replace(KEY_VALUE_RE, '$1***');
  return out;
}

function truncateHard(s: string, max: number): string {
  if (max <= 0) return '';
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + '…';
}

/**
 * 错误文本脱敏：PG/MySQL/SQL Server/Mongo 错误模式 + URL 密码/敏感参数/Bearer/JWT，
 * 保留错误码、约束名、表名；截断 500 字符。
 */
export function redactError(e: unknown, maxLen = 500): string {
  try {
    let msg: string;
    if (e instanceof Error) {
      msg = e.message;
    } else if (typeof e === 'string') {
      msg = e;
    } else if (e !== null && typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string') {
      msg = (e as { message: string }).message;
    } else {
      msg = String(e ?? '');
    }
    let out = msg;
    // PostgreSQL：Key (col)=(value) / Failing row contains (...)
    out = out.replace(/\bKey\s*\(([^)]*)\)\s*=\s*\(([^)]*)\)/gi, (_m, cols: string) => `Key (${cols})=(***)`);
    out = out.replace(/Failing row contains\s*\([^)]*\)/gi, 'Failing row contains (***)');
    // MySQL：Duplicate entry '...' for key '...'
    out = out.replace(/(Duplicate entry\s+)'(?:[^'\\]|\\.)*'(\s+for key)/gi, "$1'***'$2");
    out = out.replace(/(Duplicate entry\s+)"(?:[^"\\]|\\.)*"(\s+for key)/gi, '$1"***"$2');
    // SQL Server：The duplicate key value is (...)
    out = out.replace(/(The duplicate key value is\s*)\([^)]*\)/gi, '$1(***)');
    out = out.replace(/(The duplicate key value is\s*)'[^']*'/gi, "$1'***'");
    // MongoDB：dup key: { field: value }
    out = out.replace(/(dup key:\s*\{)([^}]*)(\})/gi, (_m, pre: string, body: string, post: string) => {
      if (body.includes('{')) return `${pre} *** ${post}`;
      return `${pre}${body.replace(/:\s*[^,}]+/g, ': ***')}${post}`;
    });
    out = redactCommonPatterns(out);
    return truncateHard(out, Number.isFinite(maxLen) && maxLen > 0 ? Math.floor(maxLen) : 500);
  } catch {
    return '‹redacted error›';
  }
}

/**
 * 自由文本脱敏：邮箱、18 位身份证、16-19 位银行卡、中国大陆手机号、Bearer/JWT、
 * 常见 password/token key=value、URL 密码；截断 512 字符。
 */
export function redactText(text: string): string {
  try {
    let out = typeof text === 'string' ? text : String(text ?? '');
    out = redactCommonPatterns(out);
    out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '***');
    out = out.replace(/(?<![0-9A-Za-z])[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?![0-9A-Za-z])/g, '***');
    out = out.replace(/(?<!\d)\d{16,19}(?!\d)/g, '***');
    out = out.replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, '***');
    return truncateHard(out, 512);
  } catch {
    return '***';
  }
}
