/**
 * grants.json：项目级连接授权（ro/rw）+ 数据锁（dataScope）。
 * 键是 normalizeProjectKey 归一化后的项目路径。
 *
 * dataScope（可选，缺省 = 全部数据，存量行为零变化）：
 *  - { level: 'all' } 等价于无字段；
 *  - { level: 'scoped', ... } 为部分数据白名单（库/表/日期窗口/抽样），语义见 data-scope.ts。
 */
import * as path from 'node:path';
import type { AccessMode } from '../adapters/types.js';
import { normalizeProjectKey } from './normalize.js';
import { normalizeDataScope, type DataScope } from './data-scope.js';
import { readJson, writeJsonAtomic } from './io.js';

export interface GrantEntry {
  connId: string;
  mode: AccessMode;
  grantedAt: string;
  /** 数据锁配置；缺省 = 全部数据（老文件/未配置均如此，写入时仅当 scoped 或显式 all 才落字段） */
  dataScope?: DataScope;
}

/** 迁移合并：同键两条授权列表按连接去重，rw 胜出（rw > ro，对齐 check），grantedAt 取较新；
 *  dataScope 优先取「配置了 scoped」的一方（合并场景是路径归一化撞键，scoped 配置更具体） */
function mergeGrantLists(a: GrantEntry[], b: GrantEntry[]): GrantEntry[] {
  const map = new Map<string, GrantEntry>();
  for (const g of [...a, ...b]) {
    const prev = map.get(g.connId);
    if (!prev) {
      map.set(g.connId, { ...g });
      continue;
    }
    const mode: AccessMode = prev.mode === 'rw' || g.mode === 'rw' ? 'rw' : g.mode;
    const scope = prev.dataScope?.level === 'scoped' ? prev.dataScope : g.dataScope;
    map.set(g.connId, {
      connId: g.connId,
      mode,
      grantedAt: prev.grantedAt > g.grantedAt ? prev.grantedAt : g.grantedAt,
      ...(scope !== undefined ? { dataScope: scope } : {}),
    });
  }
  return [...map.values()];
}

interface GrantsFile {
  grants: Record<string, GrantEntry[]>;
}

/** 绝对路径形态的键（盘符开头或 POSIX 根开头）：仅这类键参与迁移归一 */
const PATH_KEY = /^(?:[a-z]:\/|\/)/i;

export class GrantStore {
  private readonly file: string;

  constructor(dir: string) {
    this.file = path.join(dir, 'grants.json');
  }

  /**
   * 读入 + 兼容迁移：修复前的 grants.json 键未做 Windows 全路径小写归一
   * （仅盘符小写），同一目录可能存在多个大小写变体键。读入时把「绝对路径
   * 形态」的键统一归一化，变体合并为同一键（同连接多模式时 rw 胜出、
   * grantedAt 取最新，与 check 语义一致），下次 save 自然落盘为新键。
   * 非路径形态的键（历史遗留/测试桩，非 normalizeProjectKey 产出物）
   * 原样保留——resolve 会把它们误改写为绝对路径。归一化幂等，对新格式文件零开销。
   */
  private load(): GrantsFile {
    const raw = readJson<GrantsFile>(this.file, { grants: {} });
    const grants: GrantsFile['grants'] = {};
    for (const [k, list] of Object.entries(raw.grants ?? {})) {
      const key = PATH_KEY.test(k) ? normalizeProjectKey(k) : k;
      const prev = grants[key];
      grants[key] = prev ? mergeGrantLists(prev, list) : list;
    }
    return { grants };
  }

  private save(data: GrantsFile): void {
    // 0600 对齐 dsh-ssh-tunnel：授权关系本身也是敏感面（泄露项目↔库映射）
    writeJsonAtomic(this.file, data, 0o600);
  }

  /** 某项目的全部授权（不含 grantedAt，展示层无需时间戳；含数据锁配置供面板回显） */
  grantsFor(projectKey: string): { connId: string; mode: 'ro' | 'rw'; dataScope?: DataScope }[] {
    const key = normalizeProjectKey(projectKey);
    return (this.load().grants[key] ?? []).map(({ connId, mode, dataScope }) => ({
      connId,
      mode,
      ...(dataScope !== undefined ? { dataScope } : {}),
    }));
  }

  /**
   * 授权或改授权（同连接重复授权视为更新模式）。键在入口归一化，调用方传原始路径亦可。
   * dataScope 缺省 = 不改动既有配置；undefined 与 'all' 均落盘为无字段（全部数据）；
   * 显式传入（含对象）则经 normalizeDataScope 校验，非法直接抛 Error。
   * schemaCapable：连接是否具备独立 schema 层（pg/gaussdb/sqlserver 为 true），
   * 透传给 normalizeDataScope 拒绝无 schema 层连接上的 "db.schema" 键 / schemaModes。
   */
  grant(projectKey: string, connId: string, mode: AccessMode, dataScope?: unknown, schemaCapable?: boolean): void {
    const key = normalizeProjectKey(projectKey);
    const data = this.load();
    const list = data.grants[key] ?? [];
    const existing = list.find((g) => g.connId === connId);
    let scope: DataScope | undefined = existing?.dataScope;
    if (dataScope !== undefined) {
      const normalized = normalizeDataScope(dataScope, schemaCapable);
      // 全部数据落盘为无字段：与存量文件同构，读侧缺省语义一致
      scope = normalized.level === 'scoped' ? normalized : undefined;
    }
    const entry: GrantEntry = {
      connId,
      mode,
      grantedAt: new Date().toISOString(),
      ...(scope !== undefined ? { dataScope: scope } : {}),
    };
    const idx = list.findIndex((g) => g.connId === connId);
    if (idx >= 0) list[idx] = entry;
    else list.push(entry);
    data.grants[key] = list;
    this.save(data);
  }

  /** 撤销某项目对某连接的授权。不存在时静默返回 */
  revoke(projectKey: string, connId: string): void {
    const key = normalizeProjectKey(projectKey);
    const data = this.load();
    const list = data.grants[key];
    if (!list) return;
    const next = list.filter((g) => g.connId !== connId);
    if (next.length === list.length) return;
    if (next.length === 0) delete data.grants[key];
    else data.grants[key] = next;
    this.save(data);
  }

  /** 检查授权模式；未授权返回 undefined（ro < rw，rw 覆盖 ro）。键在入口归一化 */
  check(projectKey: string, connId: string): AccessMode | undefined {
    const key = normalizeProjectKey(projectKey);
    const modes = (this.load().grants[key] ?? [])
      .filter((g) => g.connId === connId)
      .map((g) => g.mode);
    if (modes.includes('rw')) return 'rw';
    return modes.includes('ro') ? 'ro' : undefined;
  }

  /** 授权模式 + 数据锁一并返回（一次读盘；未授权 undefined）。scoped 配置原样返回 */
  checkScope(projectKey: string, connId: string): { mode: AccessMode; scope?: DataScope } | undefined {
    const key = normalizeProjectKey(projectKey);
    const list = (this.load().grants[key] ?? []).filter((g) => g.connId === connId);
    if (list.length === 0) return undefined;
    let mode: AccessMode = 'ro';
    let scope: DataScope | undefined;
    for (const g of list) {
      if (g.mode === 'rw') mode = 'rw';
      if (g.dataScope?.level === 'scoped') scope = g.dataScope;
    }
    return { mode, ...(scope !== undefined ? { scope } : {}) };
  }

  /** 级联清理：删除某连接在全项目范围的授权（由 ConnectionStore.remove 调用） */
  removeConn(connId: string): void {
    const data = this.load();
    let dirty = false;
    for (const key of Object.keys(data.grants)) {
      const list = data.grants[key];
      if (!list) continue;
      const next = list.filter((g) => g.connId !== connId);
      if (next.length !== list.length) {
        dirty = true;
        if (next.length === 0) delete data.grants[key];
        else data.grants[key] = next;
      }
    }
    if (dirty) this.save(data);
  }
}
