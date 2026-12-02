/**
 * Oracle Instant Client 自动下载与启用（老服务器 NJS-138 的插件内直连方案）。
 *
 * 背景：node-oracledb 26 Thin 模式连不了 TNS 协议过低的老服务器（NJS-138，10g/9i 与部分
 * 网关常见），Thick（OCI）模式是唯一出路；而 Thick 需要本机有 Oracle Instant Client——
 * 逐台手工安装/配置对多机用户不可接受。本模块在「thin 被拒 + 未显式配置 OCI 路径 + 系统
 * PATH 也没有可用客户端」时，从 Oracle 官方匿名分发地址（download.oracle.com/otn_software，
 * 与 Oracle 官方 yum 仓库/docker 镜像同源、无需登录）下载 basiclite 压缩包，解压到插件数据
 * 目录（<数据目录>/oci/），此后该机所有 thick 连接复用，不再二次下载。
 *
 * 版本事实（node-oracledb 26 README「Dependencies and Interoperability」）：
 *  - Thick 模式可用 Oracle Client 库 19 及以上（更老的 12.x/11.2 客户本驱动不加载）；
 *  - Thick 模式对服务器 11.2 起（受客户端-服务器互操作矩阵约束，10g 级服务器仍可能
 *    报 ORA-28040/ORA-03134 类错误，见 ORA_HINTS）。
 * 因此固定下载 19c basiclite：Windows/Linux x64 与 Linux arm64 用 19.25，macOS x64 用
 * 19.8（macOS 的 19.x 最高 19.8）；darwin/arm64 无 19c 客户端（23ai 客户端不支持老服务器），
 * 不提供自动下载，报错引导走 x64 宿主或手动路径。
 *
 * 安全边界：仅访问写死的 https 官方域名 download.oracle.com；下载只发生在
 * thin 被老服务器拒绝且本机无可用客户端时；解压含 zip-slip 防护（拒绝绝对路径与 .. 段）；
 * 不做完整性哈希校验——信任锚是 Oracle CDN 的 TLS（与浏览器手工下载同信任级别），README
 * 安全模型如实说明。Windows 平台的 Instant Client 另需系统 VC++ 2017+ 运行库（缺库时
 * initOracleClient 报 DPI-1047，走既有提示）。
 */
import * as childProcess from 'node:child_process';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as https from 'node:https';
import * as path from 'node:path';
import * as tls from 'node:tls';
import * as zlib from 'node:zlib';
import { chmodBestEffort } from '../../store/io.js';
import { defaultDataDir } from '../../store/index.js';

/** 平台 → 官方 basiclite 下载规格；undefined = 该平台无 19c 客户端（见文件头说明） */
export interface OciPlatformSpec {
  url: string;
  /** 压缩包最小合理体积（低于视为被劫持/截断，如门户劫持页） */
  minBytes: number;
  /** 解压后必须存在的客户端库文件（Thick 加载的入口） */
  libFile: string;
}

const OCI_BASE = 'https://download.oracle.com/otn_software';

export function ociPlatformSpec(
  platform: string = process.platform,
  arch: string = process.arch,
): OciPlatformSpec | undefined {
  if (platform === 'win32' && arch === 'x64') {
    return {
      url: `${OCI_BASE}/nt/instantclient/1925000/instantclient-basiclite-windows.x64-19.25.0.0.0dbru.zip`,
      minBytes: 20 * 1024 * 1024,
      libFile: 'oci.dll',
    };
  }
  if (platform === 'linux' && arch === 'x64') {
    return {
      url: `${OCI_BASE}/linux/instantclient/1925000/instantclient-basiclite-linux.x64-19.25.0.0.0dbru.zip`,
      minBytes: 20 * 1024 * 1024,
      libFile: 'libclntsh.so',
    };
  }
  if (platform === 'linux' && arch === 'arm64') {
    return {
      url: `${OCI_BASE}/linux/instantclient/1925000/instantclient-basiclite-linux.arm64-19.25.0.0.0dbru.zip`,
      minBytes: 20 * 1024 * 1024,
      libFile: 'libclntsh.so',
    };
  }
  if (platform === 'darwin' && arch === 'x64') {
    return {
      url: `${OCI_BASE}/mac/instantclient/198000/instantclient-basiclite-macos.x64-19.8.0.0.0dbru.zip`,
      minBytes: 20 * 1024 * 1024,
      libFile: 'libclntsh.dylib',
    };
  }
  return undefined;
}

/** 管理目录：<插件数据目录>/oci（缓存跨重启复用；尊重 DSH_DB_TOOL_DIR 数据目录覆盖） */
export function managedOciRoot(): string {
  return path.join(defaultDataDir(), 'oci');
}

/** 各平台 Thick 模式的客户端库入口文件名（与本插件允许的驱动模式一致，独立于下载规格） */
export function platformLibFile(platform: string = process.platform): string {
  if (platform === 'win32') return 'oci.dll';
  if (platform === 'darwin') return 'libclntsh.dylib';
  return 'libclntsh.so';
}

/**
 * 本机已知 Instant Client 位置（用户已装客户端的发现，不涉及再分发）：
 *  - Windows：Navicat 安装目录自带 OCI（`Program Files\PremiumSoft\Navicat *` 内含 oci.dll，
 *    即用户所说「Navicat 的方式」——直接复用本机已装的客户端）；`C:\oracle` 下常见的
 *    instantclient* 安装；系统盘根目录 instantclient*。
 *  - 其它平台：macOS 的 Navicat（/Applications/PremiumSoft 一层）与 Linux /opt/oracle。
 * 每个候选父目录展开一层找含库文件的子目录；候选列表本身不展开更深（防大目录遍历）。
 */
export function ociCandidateDirs(platform: string = process.platform): string[] {
  const env = process.env;
  const out: string[] = [];
  if (platform === 'win32') {
    const pf = env['ProgramFiles'] ?? 'C:\\Program Files';
    const pf86 = env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
    const drive = (env['SystemDrive'] ?? 'C:').replace('\\', '');
    out.push(path.join(pf, 'PremiumSoft'), path.join(pf86, 'PremiumSoft'), path.join(drive + '\\', 'oracle'));
    if (drive !== 'C:') out.push('C:\\oracle');
    return out;
  }
  if (platform === 'darwin') {
    out.push('/Applications/PremiumSoft', '/Library/Oracle');
    return out;
  }
  out.push('/opt/oracle', '/usr/lib/oracle');
  return out;
}

/**
 * 在候选目录（含其一层子目录）中发现含平台库文件的 Instant Client 目录，命中返回目录绝对路径。
 * 纯文件系统扫描：不读网络、不执行任何程序；找不到返回 undefined。
 */
export function discoverLocalInstantClient(candidateDirs: string[], libFile: string): string | undefined {
  for (const dir of candidateDirs) {
    if (fs.existsSync(path.join(dir, libFile))) return dir;
    let children: string[];
    try {
      children = fs.readdirSync(dir);
    } catch {
      continue; // 候选位置未安装/无权限：跳过
    }
    for (const child of children) {
      const d = path.join(dir, child);
      try {
        if (fs.statSync(d).isDirectory() && fs.existsSync(path.join(d, libFile))) return d;
      } catch {
        continue;
      }
    }
  }
  return undefined;
}

/* ---------------- zip 解压（标准库 zlib；支持目录/符号链接/可执行位） ---------------- */

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
  /** 外部属性高 16 位（Unix mode，0 = 未记录） */
  mode: number;
}

/** 读 EOCD + 中央目录（压缩包 ≤ 数百 MB，整体读入 Buffer 足够；不流式） */
function readCentralDirectory(buf: Buffer): ZipEntry[] {
  const eocdSig = 0x06054b50;
  let eocd = -1;
  // EOCD 定位：从尾部向前扫签名（注释最长 65535）
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === eocdSig) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('zip 文件缺少中央目录（EOCD）');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error(`zip 中央目录损坏（第 ${n + 1} 项）`);
    entries.push({
      method: buf.readUInt16LE(off + 10),
      compressedSize: buf.readUInt32LE(off + 20),
      localOffset: buf.readUInt32LE(off + 42),
      mode: buf.readUInt32LE(off + 38) >>> 16,
      name: buf.toString('utf8', off + 46, off + 46 + buf.readUInt16LE(off + 28)),
    });
    off += 46 + buf.readUInt16LE(off + 28) + buf.readUInt16LE(off + 30) + buf.readUInt16LE(off + 32);
  }
  return entries;
}

function entryData(buf: Buffer, e: ZipEntry): Buffer {
  const lh = e.localOffset;
  if (buf.readUInt32LE(lh) !== 0x04034b50) throw new Error(`zip 本地头损坏：${e.name}`);
  const nameLen = buf.readUInt16LE(lh + 26);
  const extraLen = buf.readUInt16LE(lh + 28);
  const start = lh + 30 + nameLen + extraLen;
  const raw = buf.subarray(start, start + e.compressedSize);
  return e.method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
}

/** zip-slip 防护：拒绝绝对路径与 .. 段；返回归一化后的目标路径（destDir 内） */
function safeJoin(destDir: string, name: string): string | undefined {
  const norm = name.replaceAll('\\', '/');
  const abs = path.isAbsolute(norm) ? undefined : path.resolve(destDir, norm);
  if (abs === undefined || abs !== destDir && !abs.startsWith(destDir + path.sep)) return undefined;
  return abs;
}

/**
 * 解压 Oracle Instant Client zip 到 destDir（保留内部目录结构）。
 * 返回解压出的顶层目录绝对路径（正常恰为一个，如 instantclient_19_25）。
 */
export function extractZip(buf: Buffer, destDir: string): string {
  fs.mkdirSync(destDir, { recursive: true });
  chmodBestEffort(destDir, 0o700);
  const tops = new Set<string>();
  for (const e of readCentralDirectory(buf)) {
    const norm = e.name.replaceAll('\\', '/');
    if (norm === '' || norm.endsWith('/')) continue; // 目录项：mkdir 由文件项顺带完成
    const target = safeJoin(destDir, norm);
    if (target === undefined) continue; // zip-slip：跳过（官方包不含，防御性）
    tops.add(norm.split('/', 1)[0] ?? '');
    const data = entryData(buf, e);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if ((e.mode & 0xf000) === 0xa000) {
      // 符号链接（Linux 包的 libclntsh.so -> libclntsh.so.19.1 等）：内容即链接目标
      const link = data.toString('utf8');
      fs.rmSync(target, { force: true });
      fs.symlinkSync(link, target);
      continue;
    }
    fs.writeFileSync(target, data);
    if (e.mode !== 0) chmodBestEffort(target, e.mode & 0o777);
  }
  if (tops.size === 0) throw new Error('zip 内容为空');
  return path.join(destDir, [...tops][0] ?? '');
}

/* ---------------- 下载（标准库 https；固定官方域名，跟随重定向，限时限量；支持代理） ---------------- */

/** 代理取法：环境变量 HTTPS_PROXY > HTTP_PROXY > ALL_PROXY（含小写）；Windows 下再读系统代理
 *  （Clash/V2Ray「系统代理」写注册表，GUI 宿主进程通常没有上述环境变量——这是代理-only 网络
 *  自动下载失败的常见根因） */
export function downloadProxy(): string {
  const env = process.env;
  const fromEnv = (env['HTTPS_PROXY'] ?? env['https_proxy'] ?? env['HTTP_PROXY'] ?? env['http_proxy']
    ?? env['ALL_PROXY'] ?? env['all_proxy'] ?? '').trim();
  if (fromEnv !== '') return fromEnv;
  if (process.platform === 'win32') return windowsSystemProxy();
  return '';
}

/** 解析 `reg query` 输出（纯函数，测试用）：仅 ProxyEnable=1 时取 ProxyServer 的 http/https 段 */
export function parseWindowsRegProxy(queryOutput: string): string {
  if (!/\bProxyEnable\s+REG_SZ\s+0x1\b/.test(queryOutput)) return '';
  const m = /\bProxyServer\s+REG_SZ\s+(\S+)/.exec(queryOutput);
  if (!m) return '';
  let proxy = m[1] ?? '';
  // 注册表形态：`host:port` 或按协议分段 `ftp=…;http=…;https=host:port`（优先 https 段）
  if (proxy.includes(';') || proxy.includes('=')) {
    const httpsSeg = /(?:^|;)https=([^;]+)/.exec(proxy);
    const httpSeg = /(?:^|;)http=([^;]+)/.exec(proxy);
    proxy = httpsSeg?.[1] ?? httpSeg?.[1] ?? '';
  }
  if (proxy === '') return '';
  return /^https?:\/\//.test(proxy) ? proxy : `http://${proxy}`;
}

/** Windows 系统代理（注册表 Internet Settings；reg 不可用/未开启时返回空串，退回直连） */
function windowsSystemProxy(): string {
  try {
    const out = childProcess.execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
      { timeout: 3000, encoding: 'utf8' },
    );
    return parseWindowsRegProxy(out);
  } catch {
    return '';
  }
}

type Incoming = import('node:http').IncomingMessage;

/** 单次请求：直连走 https.get；配置了代理则先 CONNECT 打洞再在该 socket 上发 https */
function requestOnce(url: string, timeoutMs: number): Promise<Incoming> {
  const u = new URL(url);
  const proxy = downloadProxy();
  if (proxy === '') {
    return new Promise((resolve, reject) => {
      const req = https.get(url, { timeout: timeoutMs }, resolve);
      req.on('timeout', () => req.destroy(new Error('下载超时')));
      req.on('error', reject);
    });
  }
  const pu = new URL(proxy);
  const port = Number(u.port || 443);
  return new Promise((resolve, reject) => {
    const cr = http.request({
      host: pu.hostname,
      port: Number(pu.port || 80),
      method: 'CONNECT',
      path: `${u.hostname}:${port}`,
      headers: { Host: `${u.hostname}:${port}` },
    });
    cr.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        reject(new Error(`代理 CONNECT 失败：HTTP ${res.statusCode}`));
        return;
      }
      const req = https.request({
        host: u.hostname,
        port,
        path: `${u.pathname}${u.search}`,
        agent: false,
        createConnection: () => tls.connect({ socket, servername: u.hostname }),
      }, resolve);
      req.setTimeout(timeoutMs, () => req.destroy(new Error('下载超时')));
      req.on('error', reject);
      req.end();
    });
    cr.on('error', reject);
    cr.end();
  });
}

async function downloadBuffer(url: string, timeoutMs = 180_000): Promise<Buffer> {
  let next = url;
  for (let hop = 0; hop < 5; hop++) {
    const res = await requestOnce(next, timeoutMs);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume();
      const abs = new URL(res.headers.location, next).toString();
      if (!abs.startsWith('https://download.oracle.com/')) {
        throw new Error(`下载被重定向到非官方地址：${abs.slice(0, 120)}`);
      }
      next = abs;
      continue;
    }
    if (status !== 200) {
      res.resume();
      throw new Error(`HTTP ${status}`);
    }
    return await new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > 512 * 1024 * 1024) { res.destroy(new Error('下载体积超出上限（512MB）')); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
  }
  throw new Error('重定向次数过多');
}

/* ---------------- 编排：缓存优先，缺则下载；并发单飞 ---------------- */

export type ManagedOciResult = { libDir: string } | { error: string };

/** 测试注入面：下载器与数据目录根（minBytes 仅测试用，生产恒为规格值） */
export interface ManagedOciOptions {
  rootDir?: string;
  download?: (url: string) => Promise<Buffer>;
  /** 覆盖最小体积校验（测试用小包；生产未传时用规格值） */
  minBytes?: number;
}

let inflight: Promise<ManagedOciResult> | undefined;

/** 目录内是否已有可用客户端（含平台库文件）——命中即免下载 */
function findExistingClient(root: string, libFile: string): string | undefined {
  if (!fs.existsSync(root)) return undefined;
  for (const name of fs.readdirSync(root)) {
    const dir = path.join(root, name);
    if (fs.existsSync(path.join(dir, libFile))) return dir;
  }
  return undefined;
}

/** 确保本机有可用的 Instant Client（缓存 → 下载 → 解压 → 校验），并发调用单飞 */
export async function ensureManagedInstantClient(opts: ManagedOciOptions = {}): Promise<ManagedOciResult> {
  const spec = ociPlatformSpec();
  if (spec === undefined) {
    const cur = `${process.platform}/${process.arch}`;
    return { error: `本平台 ${cur} 无 Oracle 19c Instant Client 自动下载（Thick 模式连老服务器需 x64 宿主，或在「高级选项」手动填写库目录）` };
  }
  const root = opts.rootDir ?? managedOciRoot();
  if (inflight !== undefined) return inflight;
  inflight = (async (): Promise<ManagedOciResult> => {
    const existing = findExistingClient(root, spec.libFile);
    if (existing !== undefined) return { libDir: existing };
    try {
      const buf = await (opts.download ?? ((u) => downloadBuffer(u)))(spec.url);
      const minBytes = opts.minBytes ?? spec.minBytes;
      if (buf.length < minBytes) {
        return { error: `下载内容异常（仅 ${buf.length} 字节，疑似网络劫持页）` };
      }
      const libDir = extractZip(buf, root);
      if (!fs.existsSync(path.join(libDir, spec.libFile))) {
        return { error: `解压结果缺少 ${spec.libFile}` };
      }
      return { libDir };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { error: `下载/解压 Oracle Instant Client 失败：${msg}（需本机可直连 download.oracle.com）` };
    }
  })();
  try {
    return await inflight;
  } finally {
    inflight = undefined;
  }
}

