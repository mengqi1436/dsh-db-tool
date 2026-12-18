/**
 * 进程内令牌保险库：模型出口把真实值换成 dbtok_ 令牌，绑定 params 回填时按
 * projectKey + connId 还原。令牌不出进程、不落盘；过期/撤销/未知一律 resolve 返回
 * undefined（由调用方统一映射 TOKEN_INVALID，避免泄露绑定细节）。
 *
 * 内存上限：默认最多 100000 条，超限先清过期再按插入顺序淘汰最旧条目，
 * 防止长会话持续查询导致进程内存膨胀。
 */
import { randomBytes } from 'node:crypto';

export const TOKEN_PREFIX = 'dbtok_';
export const TOKEN_PATTERN = /^dbtok_[A-Za-z0-9_-]+$/;
export const DEFAULT_MAX_TOKEN_ENTRIES = 100_000;
export const DEFAULT_TOKEN_TTL_MS = 600_000;

export interface TokenIssueOptions {
  projectKey: string;
  connId: string;
  table?: string;
  column?: string;
  /** 绝对过期时间（ms）；缺省 now + ttlMs */
  expiresAt?: number;
}

export interface TokenBinding {
  projectKey: string;
  connId: string;
}

export interface TokenEntry {
  token: string;
  value: unknown;
  projectKey: string;
  connId: string;
  table?: string;
  column?: string;
  createdAt: number;
  expiresAt: number;
}

export interface TokenVaultOptions {
  /** 令牌存活时间（ms，默认 600000） */
  ttlMs?: number;
  /** 最大条目数（默认 100000） */
  maxEntries?: number;
  /** 时钟注入（测试用，默认 Date.now） */
  now?: () => number;
}

export class TokenVault {
  private readonly entries = new Map<string, TokenEntry>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(opts?: TokenVaultOptions) {
    const ttl = Number(opts?.ttlMs);
    this.ttlMs = Number.isFinite(ttl) && ttl >= 1 ? Math.floor(ttl) : DEFAULT_TOKEN_TTL_MS;
    const max = Number(opts?.maxEntries);
    this.maxEntries = Number.isFinite(max) && max >= 1 ? Math.floor(max) : DEFAULT_MAX_TOKEN_ENTRIES;
    this.now = opts?.now ?? Date.now;
  }

  /** 签发令牌：随机 base64url，绑定 projectKey/connId（及可选表/列定位信息） */
  issue(value: unknown, opts: TokenIssueOptions): string {
    const now = this.now();
    this.sweepExpired(now);
    this.ensureCapacity(now);
    let token = '';
    do {
      token = `${TOKEN_PREFIX}${randomBytes(18).toString('base64url')}`;
    } while (this.entries.has(token));
    const expiresAt = opts.expiresAt !== undefined ? opts.expiresAt : now + this.ttlMs;
    const entry: TokenEntry = {
      token,
      value,
      projectKey: opts.projectKey,
      connId: opts.connId,
      ...(opts.table !== undefined ? { table: opts.table } : {}),
      ...(opts.column !== undefined ? { column: opts.column } : {}),
      createdAt: now,
      expiresAt,
    };
    this.entries.set(token, entry);
    return token;
  }

  /**
   * 解析令牌：不存在、已过期、跨项目或跨连接统一返回 undefined。
   * 过期条目惰性删除。
   */
  resolve(token: string, binding: TokenBinding): unknown | undefined {
    if (typeof token !== 'string' || token === '') return undefined;
    const entry = this.entries.get(token);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(token);
      return undefined;
    }
    if (entry.projectKey !== binding.projectKey || entry.connId !== binding.connId) return undefined;
    return entry.value;
  }

  /** 撤销某连接的全部令牌（连接配置变更/删除时调用） */
  revokeByConn(connId: string): number {
    let removed = 0;
    for (const [token, entry] of this.entries) {
      if (entry.connId === connId) {
        this.entries.delete(token);
        removed += 1;
      }
    }
    return removed;
  }

  /** 撤销某项目的全部令牌（授权变更/撤销时调用） */
  revokeByProject(projectKey: string): number {
    let removed = 0;
    for (const [token, entry] of this.entries) {
      if (entry.projectKey === projectKey) {
        this.entries.delete(token);
        removed += 1;
      }
    }
    return removed;
  }

  /** 清空全部令牌（服务关闭时调用） */
  dispose(): void {
    this.entries.clear();
  }

  /** 当前存活条目数（触发惰性过期清理） */
  get size(): number {
    this.sweepExpired(this.now());
    return this.entries.size;
  }

  /** 清理所有已过期条目，返回清理数量 */
  sweepExpired(now: number = this.now()): number {
    let removed = 0;
    for (const [token, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.entries.delete(token);
        removed += 1;
      }
    }
    return removed;
  }

  /** 容量保护：满额时先清过期，仍满则淘汰最旧插入的条目 */
  private ensureCapacity(now: number): void {
    if (this.entries.size < this.maxEntries) return;
    this.sweepExpired(now);
    while (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
  }
}
