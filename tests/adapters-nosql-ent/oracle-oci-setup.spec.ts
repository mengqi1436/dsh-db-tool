/**
 * Oracle Instant Client 自动下载/解压/缓存单元测试（NJS-138 插件内直连方案）。
 *
 * 不触网：下载注入为内存 Buffer；zip 用本文件内的最小写入器现场构造（store/deflate、
 * 目录项、符号链接、Unix mode）。官方包结构事实：顶层单目录（instantclient_19_25 等），
 * Linux 包含 libclntsh.so → libclntsh.so.19.1 符号链接。
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  discoverLocalInstantClient,
  downloadProxy,
  ensureManagedInstantClient,
  extractZip,
  ociCandidateDirs,
  ociPlatformSpec,
  parseWindowsRegProxy,
} from '../../lib/adapters/oracle/oci-setup.js';

/* ---------------- 最小 zip 写入器（CRC 由 CDN/TLS 保证，解析器不校验，置 0） ---------------- */

interface ZipSpecEntry {
  name: string;
  /** 目录项可缺省（空内容） */
  data?: string | Buffer;
  /** Unix mode（外部属性高 16 位；符号链接需含 S_IFLNK 0xA000） */
  mode?: number;
  deflate?: boolean;
}

function buildZip(entries: ZipSpecEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const data = typeof e.data === 'string' ? Buffer.from(e.data, 'utf8') : (e.data ?? Buffer.alloc(0));
    const name = Buffer.from(e.name, 'utf8');
    const payload = e.deflate ? zlib.deflateRawSync(data) : data;
    const method = e.deflate ? 8 : 0;
    const extAttrs = ((e.mode ?? 0o100644) << 16) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(0, 14); // crc（解析器不校验）
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, payload);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(0, 16); // crc
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(extAttrs, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + payload.length;
  }
  const cdStart = offset;
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(cdStart, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

function tmpRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'oci-setup-'));
}

/* ---------------- ociPlatformSpec 平台映射 ---------------- */

describe('ociPlatformSpec：平台 → 官方 19c basiclite 下载规格', () => {
  it('win32/linux x64、linux arm64、darwin x64 有固定官方 URL', () => {
    const win = ociPlatformSpec('win32', 'x64');
    const linuxX = ociPlatformSpec('linux', 'x64');
    const linuxArm = ociPlatformSpec('linux', 'arm64');
    const mac = ociPlatformSpec('darwin', 'x64');
    expect(win?.url).toBe('https://download.oracle.com/otn_software/nt/instantclient/1925000/instantclient-basiclite-windows.x64-19.25.0.0.0dbru.zip');
    expect(win?.libFile).toBe('oci.dll');
    expect(linuxX?.url).toContain('otn_software/linux/instantclient/1925000/instantclient-basiclite-linux.x64-19.25.0.0.0dbru.zip');
    expect(linuxX?.libFile).toBe('libclntsh.so');
    expect(linuxArm?.url).toContain('instantclient-basiclite-linux.arm64-19.25.0.0.0dbru.zip');
    expect(mac?.url).toContain('otn_software/mac/instantclient/198000/instantclient-basiclite-macos.x64-19.8.0.0.0dbru.zip');
    expect(mac?.libFile).toBe('libclntsh.dylib');
  });

  it('darwin/arm64 等无 19c 客户端的组合 → undefined（不提供自动下载）', () => {
    expect(ociPlatformSpec('darwin', 'arm64')).toBeUndefined();
    expect(ociPlatformSpec('win32', 'ia32')).toBeUndefined();
    expect(ociPlatformSpec('freebsd', 'x64')).toBeUndefined();
  });
});

/* ---------------- extractZip 解压行为 ---------------- */

describe('extractZip：目录结构/符号链接/可执行位/zip-slip 防护', () => {
  it('解压官方包结构：顶层目录保留、子目录嵌套、store 与 deflate 均可', () => {
    const root = tmpRoot();
    const zip = buildZip([
      { name: 'instantclient_19_25/', mode: 0o040755 },
      { name: 'instantclient_19_25/oci.dll', data: 'dll-bytes' },
      { name: 'instantclient_19_25/sdk/include/occi.h', data: '#pragma once', deflate: true },
    ]);
    const top = extractZip(zip, root);
    expect(path.basename(top)).toBe('instantclient_19_25');
    expect(fs.readFileSync(path.join(top, 'oci.dll'), 'utf8')).toBe('dll-bytes');
    expect(fs.readFileSync(path.join(top, 'sdk/include/occi.h'), 'utf8')).toBe('#pragma once');
  });

  it('Linux 包的符号链接项创建真实 symlink（libclntsh.so → .19.1）', () => {
    const root = tmpRoot();
    const zip = buildZip([
      { name: 'instantclient_19_25/libclntsh.so.19.1', data: Buffer.alloc(8) },
      { name: 'instantclient_19_25/libclntsh.so', data: 'libclntsh.so.19.1', mode: 0o120777 },
    ]);
    const top = extractZip(zip, root);
    const linkPath = path.join(top, 'libclntsh.so');
    expect(fs.lstatSync(linkPath).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(linkPath)).toBe('libclntsh.so.19.1');
  });

  it('Unix 可执行位保留（Windows 无 mode 的项不报错）', () => {
    const root = tmpRoot();
    const zip = buildZip([
      { name: 'instantclient_19_25/adtctl', data: 'bin', mode: 0o100755 },
      { name: 'instantclient_19_25/readme.txt', data: 'txt' },
    ]);
    const top = extractZip(zip, root);
    const execMode = fs.statSync(path.join(top, 'adtctl')).mode & 0o777;
    expect(execMode & 0o111).toBe(0o111);
    expect(fs.existsSync(path.join(top, 'readme.txt'))).toBe(true);
  });

  it('zip-slip 防护：.. 段与绝对路径项被跳过，不逃出目标目录', () => {
    const root = tmpRoot();
    const outside = path.join(root, 'staged.txt');
    fs.writeFileSync(outside, 'do-not-overwrite');
    const zip = buildZip([
      { name: 'instantclient_19_25/ok.txt', data: 'ok' },
      { name: '../evil.txt', data: 'evil' },
      { name: '/abs.txt', data: 'abs' },
    ]);
    const top = extractZip(zip, root);
    expect(fs.readFileSync(path.join(top, 'ok.txt'), 'utf8')).toBe('ok');
    expect(fs.readFileSync(outside, 'utf8')).toBe('do-not-overwrite');
    expect(fs.existsSync(path.join(root, 'evil.txt'))).toBe(false);
  });

  it('非 zip 内容报错（如被劫持返回 HTML）', () => {
    const root = tmpRoot();
    expect(() => extractZip(Buffer.from('<html>blocked</html>'), root)).toThrow('EOCD');
  });
});

/* ---------------- downloadProxy 环境变量解析 ---------------- */

describe('downloadProxy：代理环境变量取法', () => {
  const KEYS = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy'] as const;

  afterEach(() => {
    for (const k of KEYS) delete process.env[k];
  });

  it('HTTPS_PROXY 优先，小写次之，缺省空串', () => {
    process.env['HTTPS_PROXY'] = 'http://127.0.0.1:7897';
    expect(downloadProxy()).toBe('http://127.0.0.1:7897');
    delete process.env['HTTPS_PROXY'];
    process.env['https_proxy'] = 'http://127.0.0.1:7890';
    expect(downloadProxy()).toBe('http://127.0.0.1:7890');
    for (const k of KEYS) delete process.env[k];
    expect(downloadProxy()).toBe('');
  });

  it('HTTP_PROXY 与 ALL_PROXY 兜底', () => {
    process.env['HTTP_PROXY'] = 'http://127.0.0.1:7897';
    expect(downloadProxy()).toBe('http://127.0.0.1:7897');
    for (const k of KEYS) delete process.env[k];
    process.env['ALL_PROXY'] = 'socks5://127.0.0.1:1080';
    expect(downloadProxy()).toBe('socks5://127.0.0.1:1080');
  });
});

/* ---------------- Windows 注册表系统代理解析 ---------------- */

describe('parseWindowsRegProxy：reg query 输出解析', () => {
  const ENABLED = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings\r\n    ProxyEnable    REG_SZ    0x1\r\n    ProxyServer    REG_SZ    127.0.0.1:7897\r\n';
  const DISABLED = ENABLED.replace('0x1', '0x0');
  const SEGMENTED = ENABLED.replace('127.0.0.1:7897', 'ftp=127.0.0.1:7890;http=127.0.0.1:7891;https=127.0.0.1:7892');

  it('ProxyEnable=1 + ProxyServer → 补 http:// 前缀', () => {
    expect(parseWindowsRegProxy(ENABLED)).toBe('http://127.0.0.1:7897');
  });

  it('ProxyEnable=0x0（系统代理关闭）→ 空串（直连）', () => {
    expect(parseWindowsRegProxy(DISABLED)).toBe('');
  });

  it('按协议分段取 https 段', () => {
    expect(parseWindowsRegProxy(SEGMENTED)).toBe('http://127.0.0.1:7892');
  });

  it('无 ProxyServer 或 reg 输出为空 → 空串', () => {
    expect(parseWindowsRegProxy('HKEY_CURRENT_USER\\... \r\n    ProxyEnable    REG_SZ    0x1\r\n')).toBe('');
    expect(parseWindowsRegProxy('')).toBe('');
  });
});

/* ---------------- discoverLocalInstantClient：本机已装客户端发现 ---------------- */

describe('discoverLocalInstantClient：候选目录扫描', () => {
  let root: string;
  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'oci-disc-')); });
  afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

  it('候选目录直接含库文件 → 命中该目录', () => {
    const dir = path.join(root, 'instantclient_19_25');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'oci.dll'), '');
    expect(discoverLocalInstantClient([dir], 'oci.dll')).toBe(dir);
  });

  it('候选父目录展开一层（PremiumSoft → Navicat 安装目录）命中含库文件的子目录', () => {
    const parent = path.join(root, 'PremiumSoft');
    const app = path.join(parent, 'Navicat Premium 16');
    fs.mkdirSync(app, { recursive: true });
    fs.writeFileSync(path.join(app, 'oci.dll'), '');
    // 同级其它无库目录与普通文件不干扰
    fs.mkdirSync(path.join(parent, 'Navicat Keygen'), { recursive: true });
    fs.writeFileSync(path.join(parent, 'readme.txt'), '');
    expect(discoverLocalInstantClient([parent], 'oci.dll')).toBe(app);
  });

  it('候选位置未安装（不存在）与子目录缺库文件 → 跳过返回 undefined', () => {
    const emptyParent = path.join(root, 'empty');
    fs.mkdirSync(emptyParent, { recursive: true });
    const noLib = path.join(root, 'oracle', 'client');
    fs.mkdirSync(noLib, { recursive: true });
    expect(discoverLocalInstantClient([path.join(root, 'not-exist'), emptyParent, noLib], 'oci.dll')).toBeUndefined();
  });

  it('ociCandidateDirs：Windows 含 Navicat PremiumSoft 与 oracle 目录（环境变量缺省用默认盘符）', () => {
    const dirs = ociCandidateDirs('win32');
    expect(dirs.some((d) => d.endsWith('PremiumSoft'))).toBe(true);
    expect(dirs.some((d) => /oracle$/.test(d))).toBe(true);
    expect(ociCandidateDirs('linux').some((d) => d === '/opt/oracle')).toBe(true);
  });
});

/* ---------------- ensureManagedInstantClient：缓存/下载/单飞/守卫 ---------------- */

describe('ensureManagedInstantClient', () => {
  let root: string;
  // 用例与当前运行平台的规格绑定（本机平台无自动下载规格时跳过）
  const spec = ociPlatformSpec();
  beforeEach(() => { root = tmpRoot(); });
  afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });
  const maybe = (): boolean => spec !== undefined;

  it('官方 zip 下载 → 解压 → 返回含平台库文件的 libDir', async ({ skip }) => {
    if (!maybe()) skip();
    const zip = buildZip([
      { name: `instantclient_19_25/${spec!.libFile}`, data: 'lib' },
    ]);
    const download = vi.fn(async () => zip);
    // minBytes 覆盖为 0：fixture 是几字节的小包，生产规格的最小体积校验单独有用例覆盖
    const r = await ensureManagedInstantClient({ rootDir: root, download, minBytes: 0 });
    expect(download).toHaveBeenCalledTimes(1);
    expect('libDir' in r && fs.existsSync(path.join(r.libDir, spec!.libFile))).toBe(true);
  });

  it('缓存命中：已有含平台库文件的目录 → 不再下载', async ({ skip }) => {
    if (!maybe()) skip();
    const dir = path.join(root, 'instantclient_19_25');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, spec!.libFile), '');
    const download = vi.fn(async () => Buffer.alloc(0));
    const r = await ensureManagedInstantClient({ rootDir: root, download });
    expect(download).not.toHaveBeenCalled();
    expect('libDir' in r && r.libDir === dir).toBe(true);
  });

  it('下载体积过小（劫持页/截断）→ 报错不解压', async () => {
    const download = vi.fn(async () => Buffer.from('<html>proxy blocked</html>'));
    const r = await ensureManagedInstantClient({ rootDir: root, download });
    expect('error' in r && r.error).toContain('下载内容异常');
  });

  it('下载失败（网络不可达等）→ 带原因报错', async () => {
    const download = vi.fn(async () => { throw new Error('HTTP 403'); });
    const r = await ensureManagedInstantClient({ rootDir: root, download });
    expect('error' in r && r.error).toContain('HTTP 403');
    expect('error' in r && r.error).toContain('download.oracle.com');
  });

  it('并发调用单飞：只下载一次，共享同一结果', async ({ skip }) => {
    if (!maybe()) skip();
    let resolveDownload: (b: Buffer) => void = () => {};
    const download = vi.fn(() => new Promise<Buffer>((resolve) => { resolveDownload = resolve; }));
    const zip = buildZip([{ name: `instantclient_19_25/${spec!.libFile}`, data: 'so' }]);
    const p1 = ensureManagedInstantClient({ rootDir: root, download, minBytes: 0 });
    const p2 = ensureManagedInstantClient({ rootDir: root, download, minBytes: 0 });
    resolveDownload(zip);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(download).toHaveBeenCalledTimes(1);
    expect('libDir' in r1 && 'libDir' in r2 && r1.libDir === r2.libDir).toBe(true);
  });
});
