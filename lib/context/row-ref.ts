/**
 * row-ref.ts：行引用保险库（进程内 Map，纯模块，不依赖 manager/http）。
 *
 * 数据浏览返回的行可签发一个不可预测的引用（rr_<base64url 随机>），后续按引用操作该行
 * （查看/编辑）时由调用方 resolve 还原绑定元数据，避免把库/表/定位条件直接暴露给模型。
 *
 * 安全边界：
 *  - ref 只保存在进程内 Map，进程重启即全部失效（不落盘）；
 *  - 绑定 projectKey + connId：跨项目/跨连接 resolve 一律 undefined（不泄露存在性、不删除原条目）；
 *  - 默认 TTL 30 分钟，过期条目惰性清理；容量上限 maxEntries 满时先清过期，再淘汰最旧条目；
 *  - dispose 后不再签发，resolve 恒 undefined。
 */
import { randomBytes } from 'node:crypto';

/** 行引用默认 TTL：30 分钟 */
export const ROW_REF_TTL_MS = 30 * 60 * 1000;
/** 行引用默认容量上限 */
export const ROW_REF_MAX_ENTRIES = 10_000;

/** 签发入参：绑定作用域 + 行定位元数据 */
export interface RowRefMeta<C = unknown> {
  projectKey: string;
  connId: string;
  database?: string;
  schema?: string;
  table: string;
  /** 行定位条件（原样保存，不解析；调用方按自身契约组织，如列→值或 BrowseFilter[]） */
  conds: C;
  /** 绝对过期时间戳（毫秒）；缺省 = 签发时刻 + ttlMs，须晚于当前时刻 */
  expiresAt?: number;
}

/** 签发结果 */
export interface RowRefIssueResult {
  ref: string;
  expiresAt: number;
}

/** resolve 的绑定作用域 */
export interface RowRefBinding {
  projectKey: string;
  connId: string;
}

/** 保险库内保存的完整条目 */
export interface RowRefEntry<C = unknown> extends RowRefMeta<C> {
  ref: string;
  createdAt: number;
  expiresAt: number;
}

export interface RowRefVaultOptions {
  /** TTL 毫秒，默认 30 分钟 */
  ttlMs?: number;
  /** 容量上限，默认 10000；满时先清过期，再淘汰最旧（插入序）条目 */
  maxEntries?: number;
  /** 注入时钟（测试过期） */
  now?: () => number;
}

export class RowRefVault<C = unknown> {
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly nowFn: () => number;
  private readonly map = new Map<string, RowRefEntry<C>>();
  private disposed = false;

  constructor(opts?: RowRefVaultOptions) {
    const ttl = opts?.ttlMs ?? ROW_REF_TTL_MS;
    if (!Number.isFinite(ttl) || ttl <= 0) throw new Error('RowRefVault ttlMs 必须是正数');
    const max = opts?.maxEntries ?? ROW_REF_MAX_ENTRIES;
    if (!Number.isInteger(max) || max <= 0) throw new Error('RowRefVault maxEntries 必须是正整数');
    this.ttlMs = ttl;
    this.maxEntries = max;
    this.nowFn = opts?.now ?? (() => Date.now());
  }

  /** 当前条目数（过期条目可能尚未惰性清理） */
  get size(): number {
    return this.map.size;
  }

  /** 签发行引用：校验绑定字段非空，ref 为 rr_ + 18 字节随机 base64url（不可预测） */
  issue(meta: RowRefMeta<C>): RowRefIssueResult {
    if (this.disposed) throw new Error('RowRefVault 已关闭');
    if (typeof meta.projectKey !== 'string' || meta.projectKey.trim() === '') throw new Error('RowRefVault projectKey 不能为空');
    if (typeof meta.connId !== 'string' || meta.connId.trim() === '') throw new Error('RowRefVault connId 不能为空');
    if (typeof meta.table !== 'string' || meta.table.trim() === '') throw new Error('RowRefVault table 不能为空');
    const now = this.nowFn();
    let expiresAt: number;
    if (meta.expiresAt !== undefined) {
      if (typeof meta.expiresAt !== 'number' || !Number.isFinite(meta.expiresAt)) {
        throw new Error('RowRefVault expiresAt 必须是有限数字（毫秒时间戳）');
      }
      if (meta.expiresAt <= now) throw new Error('RowRefVault expiresAt 必须晚于当前时刻');
      expiresAt = meta.expiresAt;
    } else {
      expiresAt = now + this.ttlMs;
    }
    // 惰性清理：过期条目先出队，再按容量淘汰最旧（Map 迭代顺序 = 插入顺序）
    this.sweep(now);
    while (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next();
      if (oldest.done === true) break;
      this.map.delete(oldest.value);
    }
    let ref = 'rr_' + randomBytes(18).toString('base64url');
    while (this.map.has(ref)) ref = 'rr_' + randomBytes(18).toString('base64url');
    const entry: RowRefEntry<C> = { ...meta, ref, createdAt: now, expiresAt };
    this.map.set(ref, entry);
    return { ref, expiresAt };
  }

  /**
   * 按引用还原条目：未知/非字符串/过期/跨项目/跨连接一律返回 undefined。
   * 过期条目顺手删除；跨绑定不删除原条目（防探测破坏）。
   */
  resolve(ref: string, bind: RowRefBinding): RowRefEntry<C> | undefined {
    if (typeof ref !== 'string' || ref === '') return undefined;
    const entry = this.map.get(ref);
    if (entry === undefined) return undefined;
    const now = this.nowFn();
    if (now >= entry.expiresAt) {
      this.map.delete(ref);
      return undefined;
    }
    if (entry.projectKey !== bind.projectKey || entry.connId !== bind.connId) return undefined;
    return { ...entry };
  }

  /** 撤销某连接的全部行引用，返回删除条数 */
  revokeByConn(connId: string): number {
    let n = 0;
    for (const [ref, entry] of this.map) {
      if (entry.connId === connId) { this.map.delete(ref); n++; }
    }
    return n;
  }

  /** 撤销某项目的全部行引用，返回删除条数 */
  revokeByProject(projectKey: string): number {
    let n = 0;
    for (const [ref, entry] of this.map) {
      if (entry.projectKey === projectKey) { this.map.delete(ref); n++; }
    }
    return n;
  }

  /** 清理过期条目，返回清理条数 */
  sweep(now: number = this.nowFn()): number {
    let n = 0;
    for (const [ref, entry] of this.map) {
      if (now >= entry.expiresAt) { this.map.delete(ref); n++; }
    }
    return n;
  }

  /** 关闭保险库：清空全部条目，之后 issue 抛错、resolve 恒 undefined */
  dispose(): void {
    this.disposed = true;
    this.map.clear();
  }
}
