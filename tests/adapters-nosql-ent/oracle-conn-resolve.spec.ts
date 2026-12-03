/**
 * Oracle 连接参数解析与 Thick（OCI）模式回归（NJS-138 修复）。
 *
 * 驱动事实（读 oracledb 26.0.0 源码确认，lib/errors.js:515、lib/thin/connection.js:1238）：
 *  - NJS-138 = ERR_SERVER_VERSION_NOT_SUPPORTED："connections to this database server
 *    version are not supported by node-oracledb in Thin mode"。thin 模式在建连时校验
 *    服务器 ACCEPT 包里的 TNS 协议版本，< 315（约 11g 之前）直接拒绝，connectString
 *    参数无法绕过——唯一出路是 Thick 模式（oracledb.initOracleClient + Instant Client/OCI）。
 *  - initOracleClient 是模块级一次性、不可逆操作：**成功建成** thin 连接/池之后再启用才抛
 *    NJS-118——驱动的 thin 已用标记 thinDriverInitialized 只在建池/建连成功后置位
 *    （lib/oracledb.js:737-739、823-825），initOracleClient 据此拒绝（:871-873）；
 *    失败的建池尝试（如 NJS-138/ORA-01017）不封死后续 thick。不同参数重复调用抛 NJS-090。
 *
 * 本测试锁住四件事：
 *  1. resolveOracleConn 的 serviceType/sid 描述符与 ociLibDir 解析契约（fields 与 URL 同口径）；
 *  2. ensureOracleClient 的进程级守卫（幂等 / 冲突路径 / thin 已建池的拒绝）；
 *  3. NJS-138 / DPI-1047 / NJS-118 的 humanize 提示带行动指引；
 *  4. NJS-138 自动回退（默认搜索路径启用 Thick 重试一次）与回退失败时的追记诊断。
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertOraSid,
  createOracleAdapter,
  ensureOracleClient,
  humanizeOraError,
  resetOraClientStateForTest,
  resolveOracleConn,
} from '../../lib/adapters/oracle/index.js';
import type { ResolvedConnection } from '../../lib/adapters/types.js';

/* ---------- oracledb mock：复刻 initOracleClient 与 createPool 的模式级约束 ---------- */

const { createPoolMock, initClientMock, managedOciMock, discoverMock } = vi.hoisted(() => ({
  createPoolMock: vi.fn(),
  initClientMock: vi.fn(),
  managedOciMock: vi.fn(),
  discoverMock: vi.fn(),
}));

vi.mock('oracledb', () => ({
  default: {
    createPool: createPoolMock,
    initOracleClient: initClientMock,
    // 模块顶层副作用（fetchAsString/fetchAsBuffer 幂等追加）所需的运行时引用
    fetchAsString: [],
    fetchAsBuffer: [],
    CLOB: 1,
    BLOB: 2,
    Lob: class Lob {},
    OBJECT: 4001,
  },
}));

// 自动下载与本机发现出口必须 mock：禁止测试触网、读真实注册表或扫真实目录
vi.mock('../../lib/adapters/oracle/oci-setup.js', () => ({
  ensureManagedInstantClient: managedOciMock,
  discoverLocalInstantClient: discoverMock,
  ociCandidateDirs: () => ['C:\\Program Files\\PremiumSoft'],
  platformLibFile: () => 'oci.dll',
}));

function mkConn(id: string, extra: Partial<ResolvedConnection> = {}): ResolvedConnection {
  return { meta: { id, kind: 'oracle' }, ...extra };
}

function fieldsConn(id: string, fields: Record<string, unknown>): ResolvedConnection {
  return mkConn(id, { fields });
}

let dataDirRoot = '';

beforeEach(() => {
  resetOraClientStateForTest();
  createPoolMock.mockReset();
  initClientMock.mockReset();
  managedOciMock.mockReset();
  managedOciMock.mockResolvedValue({ error: '下载/解压 Oracle Instant Client 失败：测试默认禁用（HTTP 599）' });
  discoverMock.mockReset();
  discoverMock.mockReturnValue(undefined);
  createPoolMock.mockImplementation(async () => ({
    getConnection: vi.fn(),
    close: vi.fn(async () => undefined),
  }));
  // thick 标记落在临时数据目录：绝不写真实用户数据
  dataDirRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ora-marker-'));
  process.env['DSH_DB_TOOL_DIR'] = dataDirRoot;
});

afterEach(() => {
  resetOraClientStateForTest();
  delete process.env['DSH_DB_TOOL_DIR'];
  fs.rmSync(dataDirRoot, { recursive: true, force: true });
});

describe('resolveOracleConn：服务名（默认，行为不变）', () => {
  it('fields：host/port/database → EZConnect，serviceType 缺省 service', () => {
    const r = resolveOracleConn(fieldsConn('a', { host: 'db', port: '1521', user: 'u', database: 'ORCL' }));
    expect(r.connectString).toBe('db:1521/ORCL');
    expect(r.serviceType).toBe('service');
    expect(r.ociLibDir).toBeUndefined();
  });

  it('fields：f.service 优先于 f.database（既有契约）', () => {
    const r = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', service: 'SVC', database: 'OLD' }));
    expect(r.connectString).toBe('db:1521/SVC');
  });

  it('fields：非法端口仍 fail-closed（既有契约不被新字段破坏）', () => {
    expect(() => resolveOracleConn(fieldsConn('a', { host: 'db', port: '0', user: 'u', database: 'X' })))
      .toThrow('端口取值非法');
  });
});

describe('resolveOracleConn：SID 模式（对齐 Navicat）', () => {
  it('fields：serviceType=sid → 完整 TNS 描述符 CONNECT_DATA=(SID=…)', () => {
    const r = resolveOracleConn(fieldsConn('a', { host: 'db', port: '1521', user: 'u', database: 'XE', serviceType: 'sid' }));
    expect(r.connectString).toBe('(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=db)(PORT=1521))(CONNECT_DATA=(SID=XE)))');
    expect(r.serviceType).toBe('sid');
  });

  it('fields：SID 含描述符破坏字符（括号）→ fail-closed', () => {
    expect(() => resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'X)ORCL', serviceType: 'sid' })))
      .toThrow('SID 取值非法');
  });

  it('fields：SID 模式主机名含括号（IPv6 等）→ fail-closed 并引导服务名模式', () => {
    expect(() => resolveOracleConn(fieldsConn('a', { host: '[::1]', user: 'u', database: 'XE', serviceType: 'sid' })))
      .toThrow('主机名');
  });

  it('fields：serviceType 非法取值 → fail-closed', () => {
    expect(() => resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'XE', serviceType: 'foo' })))
      .toThrow('serviceType 取值非法');
  });

  it('assertOraSid：合法 SID 原样返回', () => {
    expect(assertOraSid('XE')).toBe('XE');
    expect(assertOraSid('ORCL_1')).toBe('ORCL_1');
  });
});

describe('resolveOracleConn：ociLibDir（Thick/OCI 模式入口）', () => {
  it('fields：ociLibDir trim 后透传；空串=未提供（Thin）', () => {
    const r = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: ' /opt/oracle/instantclient_19_19 ' }));
    expect(r.ociLibDir).toBe('/opt/oracle/instantclient_19_19');
    const thin = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '  ' }));
    expect(thin.ociLibDir).toBeUndefined();
  });

  it('URL：?serviceType=sid&ociLibDir=… 与 fields 同口径', () => {
    const r = resolveOracleConn(mkConn('a', { url: 'oracle://u:p@db:1521/XE?serviceType=sid&ociLibDir=%2Fopt%2Fic' }));
    expect(r.connectString).toBe('(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=db)(PORT=1521))(CONNECT_DATA=(SID=XE)))');
    expect(r.ociLibDir).toBe('/opt/ic');
  });

  it('URL：?serviceType=foo → fail-closed；缺 query → 行为不变', () => {
    expect(() => resolveOracleConn(mkConn('a', { url: 'oracle://u:p@db:1521/XE?serviceType=foo' }))).toThrow('serviceType 取值非法');
    const r = resolveOracleConn(mkConn('a', { url: 'oracle://u:p@db:1521/ORCLPDB1' }));
    expect(r.connectString).toBe('db:1521/ORCLPDB1');
    expect(r.serviceType).toBe('service');
  });

  it('fields：包裹引号剥离（Windows 复制文件地址给出带引号路径）', () => {
    const r = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '"C:\\oracle\\instantclient_19_19"' }));
    expect(r.ociLibDir).toBe('C:\\oracle\\instantclient_19_19');
  });

  it('fields：指向 oci.dll 文件路径 → 取所在目录（libDir 语义是目录）', () => {
    const win = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: 'C:\\oracle\\instantclient_19_19\\oci.dll' }));
    expect(win.ociLibDir).toBe('C:\\oracle\\instantclient_19_19');
    const posix = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '/opt/oracle/instantclient_19_19/libclntsh.so' }));
    expect(posix.ociLibDir).toBe('/opt/oracle/instantclient_19_19');
    const soname = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '/opt/ic/libclntsh.so.19.1' }));
    expect(soname.ociLibDir).toBe('/opt/ic');
  });

  it('fields：引号 + 库文件组合（引号剥离后再取目录）；目录带点号扩展名误判不触发', () => {
    const combo = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: ' "C:\\ic\\oci.dll" ' }));
    expect(combo.ociLibDir).toBe('C:\\ic');
    const dotted = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '/opt/ic.19.3' }));
    expect(dotted.ociLibDir).toBe('/opt/ic.19.3');
  });

  it('fields：裸 oci.dll 文件名（无法定位目录）原样保留交给驱动报 DPI-1047', () => {
    const r = resolveOracleConn(fieldsConn('a', { host: 'db', user: 'u', database: 'ORCL', ociLibDir: 'oci.dll' }));
    expect(r.ociLibDir).toBe('oci.dll');
  });

  it('URL：?ociLibDir= 带引号/库文件路径与 fields 同口径', () => {
    const r = resolveOracleConn(mkConn('a', { url: 'oracle://u:p@db:1521/XE?ociLibDir=%22C%3A%5Coracle%5Cic%5Coci.dll%22' }));
    expect(r.ociLibDir).toBe('C:\\oracle\\ic');
  });
});

describe('ensureOracleClient：进程级守卫（thick 一次性、不可逆）', () => {
  it('首次启用 → initOracleClient({ libDir })；同路径幂等不重复调用', () => {
    ensureOracleClient('/opt/ic');
    expect(initClientMock).toHaveBeenCalledTimes(1);
    expect(initClientMock).toHaveBeenCalledWith({ libDir: '/opt/ic' });
    ensureOracleClient('/opt/ic');
    expect(initClientMock).toHaveBeenCalledTimes(1);
  });

  it('不同 libDir 再启用 → 拒绝且不再触碰驱动（NJS-090 语义的可操作版）', () => {
    ensureOracleClient('/opt/ic');
    expect(() => ensureOracleClient('/other/ic')).toThrow('不同的 OCI 库路径');
    expect(initClientMock).toHaveBeenCalledTimes(1);
  });

  it('thin 池建过之后再启用 → 拒绝且 initOracleClient 未被调用（NJS-118 语义）', async () => {
    const a = await createOracleAdapter(mkConn('thin-a', { fields: { host: 'db', user: 'u', database: 'ORCL' } }));
    await a.close();
    expect(createPoolMock).toHaveBeenCalledTimes(1);
    expect(() => ensureOracleClient('/opt/ic')).toThrow('已创建过 Thin 模式连接');
    expect(initClientMock).not.toHaveBeenCalled();
  });

  it('thin 建池失败不封死后续 thick：驱动 thin 已用标记只在建成时置位（oracledb.js:737-739）', async () => {
    createPoolMock.mockRejectedValueOnce(new Error('ORA-01017: invalid username/password'));
    await expect(createOracleAdapter(mkConn('thin-b', { fields: { host: 'db', user: 'u', database: 'ORCL' } })))
      .rejects.toThrow('用户名或密码错误');
    // 同进程补填 OCI 路径重测直接生效，无需重启宿主（旧实现误拦的正是这一步）
    const a = await createOracleAdapter(mkConn('thin-b2', {
      fields: { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '/opt/ic' },
    }));
    await a.close();
    expect(initClientMock).toHaveBeenCalledTimes(1);
    expect(initClientMock).toHaveBeenCalledWith({ libDir: '/opt/ic' });
    expect(createPoolMock).toHaveBeenCalledTimes(2);
  });

  it('thick 路径不设置 thin 标记：thick 池建完仍允许同路径幂等', async () => {
    const a = await createOracleAdapter(mkConn('thick-a', {
      fields: { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '/opt/ic' },
    }));
    await a.close();
    expect(initClientMock).toHaveBeenCalledTimes(1);
    // createOraPool 走默认驱动（= mock），ensureOracleClient 幂等短路不会二次调用
    ensureOracleClient('/opt/ic');
    expect(initClientMock).toHaveBeenCalledTimes(1);
  });

  it('驱动加载 OCI 库失败（DPI-1047）→ 包装为带行动指引的中文错误', () => {
    initClientMock.mockImplementation(() => {
      throw new Error('DPI-1047: Cannot locate a file specified by the library path');
    });
    expect(() => ensureOracleClient('/bad/path')).toThrow('OCI 库路径');
    // 初始化失败不落状态：修复路径后可重试
    expect(() => ensureOracleClient('/bad/path')).toThrow();
    expect(initClientMock).toHaveBeenCalledTimes(2);
  });
});

describe('NJS-138 自动回退：默认搜索路径启用 Thick 重试一次', () => {
  const NJS138 = 'NJS-138: connections to this database server version are not supported by node-oracledb in Thin mode';

  it('thin 建池报 NJS-138 且未配置 OCI 路径 → 以默认搜索路径启用 thick 并重试一次建池', async () => {
    createPoolMock
      .mockRejectedValueOnce(new Error(NJS138))
      .mockResolvedValueOnce({ getConnection: vi.fn(), close: vi.fn(async () => undefined) });
    const a = await createOracleAdapter(mkConn('fb1', { fields: { host: 'db', user: 'u', database: 'ORCL' } }));
    await a.close();
    expect(initClientMock).toHaveBeenCalledTimes(1);
    expect(initClientMock).toHaveBeenCalledWith(); // 不带 libDir → 驱动按 PATH/LD_LIBRARY_PATH 定位
    expect(createPoolMock).toHaveBeenCalledTimes(2); // 失败一次 + 回退一次
  });

  it('本机无 Instant Client（PATH 失败 + 自动下载失败）→ 以原始 NJS-138 为主报错，追记两级出口诊断', async () => {
    createPoolMock.mockRejectedValue(new Error(NJS138));
    initClientMock.mockImplementation(() => {
      throw new Error('DPI-1047: Cannot locate a file specified by the library path\nhttps://node-oracledb.pages.dev/...');
    });
    managedOciMock.mockResolvedValue({ error: '下载/解压 Oracle Instant Client 失败：HTTP 403' });
    const err = await createOracleAdapter(mkConn('fb2', { fields: { host: 'db', user: 'u', database: 'ORCL' } }))
      .then(() => { throw new Error('expected rejection'); }, (e: unknown) => e as Error);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain('NJS-138'); // 原始报错仍是主体
    expect(err.message).toContain('Thick'); // 行动指引仍在
    expect(err.message).toContain('已自动尝试启用 Thick'); // 两级出口诊断
    expect(err.message).toContain('插件 v'); // 运行版本标注：宿主「更新了但没生效」一眼可辨
    expect(err.message).toContain('DPI-1047'); // PATH 出口失败原因可见（多行取首行）
    expect(err.message).toContain('HTTP 403'); // 自动下载出口失败原因可见
    expect(err.message).not.toContain('node-oracledb.pages.dev'); // 首行截断，不带驱动安装帮助长文
    expect(createPoolMock).toHaveBeenCalledTimes(1); // 回退未建池
    expect(initClientMock).toHaveBeenCalledTimes(1); // 仅 PATH 出口调用过（下载出口未产出 libDir）
  });

  it('PATH 无客户端但自动下载成功 → 以下载目录启用 Thick 并重试建池', async () => {
    createPoolMock
      .mockRejectedValueOnce(new Error(NJS138))
      .mockResolvedValueOnce({ getConnection: vi.fn(), close: vi.fn(async () => undefined) });
    initClientMock.mockImplementation((opts?: { libDir?: string }) => {
      if (opts?.libDir === undefined) throw new Error('DPI-1047: Cannot locate a file specified by the library path');
      // 带 libDir（下载目录）→ 启用成功
    });
    managedOciMock.mockResolvedValue({ libDir: '/data/oci/instantclient_19_25' });
    const a = await createOracleAdapter(mkConn('fb7', { fields: { host: 'db', user: 'u', database: 'ORCL' } }));
    await a.close();
    expect(managedOciMock).toHaveBeenCalledTimes(1);
    expect(initClientMock).toHaveBeenCalledTimes(2);
    expect(initClientMock).toHaveBeenLastCalledWith({ libDir: '/data/oci/instantclient_19_25' });
    expect(createPoolMock).toHaveBeenCalledTimes(2); // thin 失败 + thick 重试
  });

  it('非 NJS-138 失败（如口令错误）不触发回退', async () => {
    createPoolMock.mockRejectedValueOnce(new Error('ORA-01017: invalid username/password'));
    await expect(createOracleAdapter(mkConn('fb3', { fields: { host: 'db', user: 'u', database: 'ORCL' } })))
      .rejects.toThrow('用户名或密码错误');
    expect(initClientMock).not.toHaveBeenCalled();
    expect(createPoolMock).toHaveBeenCalledTimes(1);
  });

  it('已显式配置 OCI 路径时 NJS-138 不回退（显式参数不干预）', async () => {
    createPoolMock.mockRejectedValueOnce(new Error(NJS138));
    await expect(createOracleAdapter(mkConn('fb4', {
      fields: { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '/opt/ic' },
    }))).rejects.toThrow('NJS-138');
    expect(initClientMock).toHaveBeenCalledTimes(1);
    expect(initClientMock).toHaveBeenCalledWith({ libDir: '/opt/ic' });
    expect(createPoolMock).toHaveBeenCalledTimes(1);
  });

  it('回退成功写 thick 优先标记；重启宿主（进程状态重置）后该连接先启用 Thick 再建池，不受其它连接顺序影响', async () => {
    const markerFile = path.join(dataDirRoot, 'db-tool', 'oci', 'thick-connections.json');
    createPoolMock
      .mockRejectedValueOnce(new Error(NJS138))
      .mockResolvedValue({ getConnection: vi.fn(), close: vi.fn(async () => undefined) });
    initClientMock.mockImplementation((opts?: { libDir?: string }) => {
      if (opts?.libDir === undefined) throw new Error('DPI-1047: Cannot locate a file specified by the library path');
      // 带 libDir（下载目录）→ 启用成功
    });
    managedOciMock.mockResolvedValue({ libDir: '/data/oci/instantclient_19_25' });
    // 第一轮：thin 失败 → 回退（PATH 失败 → 下载成功）→ 建池并写标记
    const a = await createOracleAdapter(mkConn('mk1', { fields: { host: 'db', user: 'u', database: 'ORCL' } }));
    await a.close();
    const markers = JSON.parse(fs.readFileSync(markerFile, 'utf8')) as Record<string, string>;
    expect(markers['mk1']).toBe('/data/oci/instantclient_19_25');
    // 第二轮：模拟宿主重启（进程状态重置），initOracleClient 恢复可用
    resetOraClientStateForTest();
    initClientMock.mockReset();
    createPoolMock.mockClear();
    initClientMock.mockImplementation(() => {});
    let initOrder = 0;
    let poolOrder = 0;
    initClientMock.mockImplementation(() => { initOrder = ++poolOrder + 1000; });
    createPoolMock.mockImplementation(() => { poolOrder = initOrder + 1; return { getConnection: vi.fn(), close: vi.fn(async () => undefined) }; });
    const b = await createOracleAdapter(mkConn('mk1', { fields: { host: 'db', user: 'u', database: 'ORCL' } }));
    await b.close();
    expect(initClientMock).toHaveBeenCalledWith({ libDir: '/data/oci/instantclient_19_25' });
    expect(initOrder).toBeLessThan(poolOrder); // 先启用 Thick 再建池
    expect(createPoolMock).toHaveBeenCalledTimes(1); // 不再尝试 thin
    // 顺序陷阱消除：即使其它连接已建成 thin 池（thinPoolCreated=true），标记连接仍可启用
    expect(() => ensureOracleClient('/opt/ic')).toThrow('不同的 OCI 库路径');
  });

  it('标记失效（Instant Client 目录被删）→ 清标记并回退常规 thin 流程', async () => {
    const markerFile = path.join(dataDirRoot, 'db-tool', 'oci', 'thick-connections.json');
    fs.mkdirSync(path.dirname(markerFile), { recursive: true });
    fs.writeFileSync(markerFile, JSON.stringify({ stale: '/gone/ic' }));
    initClientMock.mockImplementation(() => { throw new Error('DPI-1047: Cannot locate a file specified by the library path'); });
    const a = await createOracleAdapter(mkConn('stale', { fields: { host: 'db', user: 'u', database: 'ORCL' } }));
    await a.close();
    expect(fs.existsSync(markerFile)).toBe(false); // 失效标记被清除
    expect(createPoolMock).toHaveBeenCalledTimes(1); // thin 建池成功
    expect(initClientMock).toHaveBeenCalledTimes(1); // 仅标记尝试用过驱动
  });

  it('本机发现命中但启用被顺序陷阱拦下（thin 已占用）→ 仍写标记，报错给一次重启闭环指引', async () => {
    // 先让其它连接建成 thin 池（顺序陷阱armed）
    createPoolMock.mockResolvedValue({ getConnection: vi.fn(), close: vi.fn(async () => undefined) });
    const other = await createOracleAdapter(mkConn('modern', { fields: { host: 'db', user: 'u', database: 'ORCL' } }));
    await other.close();
    createPoolMock.mockRejectedValue(new Error(NJS138));
    // PATH 出口被 thinPoolCreated 拦下；本机发现命中可用目录
    discoverMock.mockReturnValue('/navicat/ic');
    const err = await createOracleAdapter(mkConn('old-srv', { fields: { host: 'db', user: 'u', database: 'ORCL' } }))
      .then(() => { throw new Error('expected rejection'); }, (e: unknown) => e as Error);
    expect(err.message).toContain('NJS-138');
    expect(err.message).toContain('重启宿主');
    expect(err.message).toContain('/navicat/ic'); // 指引携带发现目录
    const markerFile = path.join(dataDirRoot, 'db-tool', 'oci', 'thick-connections.json');
    const markers = JSON.parse(fs.readFileSync(markerFile, 'utf8')) as Record<string, string>;
    expect(markers['old-srv']).toBe('/navicat/ic'); // 标记已写：重启后自动以 Thick 直连
  });

  it('回退以默认搜索路径启用后，同进程再显式给不同路径 → 按冲突拒绝（NJS-090 语义可操作版）', async () => {
    createPoolMock
      .mockRejectedValueOnce(new Error(NJS138))
      .mockResolvedValue({ getConnection: vi.fn(), close: vi.fn(async () => undefined) });
    const a = await createOracleAdapter(mkConn('fb5', { fields: { host: 'db', user: 'u', database: 'ORCL' } }));
    await a.close();
    await expect(createOracleAdapter(mkConn('fb6', {
      fields: { host: 'db', user: 'u', database: 'ORCL', ociLibDir: '/other/ic' },
    }))).rejects.toThrow('不同的 OCI 库路径');
    expect(initClientMock).toHaveBeenCalledTimes(1);
  });
});

describe('humanizeOraError：NJS-138 / DPI-1047 / NJS-118 行动指引', () => {
  it('NJS-138 → 引导 OCI/Thick（含 Instant Client 版本建议与 PATH/高级选项两条路径）', () => {
    const msg = humanizeOraError(new Error('NJS-138: connections to this database server version are not supported by node-oracledb in Thin mode')).message;
    expect(msg).toContain('Thick');
    expect(msg).toContain('19c');
    expect(msg).toContain('PATH');
    expect(msg).toContain('高级选项');
  });

  it('extra 诊断追记在原始报错之后、提示之前', () => {
    const msg = humanizeOraError(new Error('NJS-138: thin rejected'), '（已自动尝试启用本机系统 PATH 中的 Instant Client：DPI-1047: boom）').message;
    expect(msg.indexOf('NJS-138: thin rejected')).toBeLessThan(msg.indexOf('已自动尝试'));
    expect(msg.indexOf('已自动尝试')).toBeLessThan(msg.indexOf('提示：'));
  });

  it('NJS-118 → 提示完全重启 DSH 桌面端（显式路径连接重启后最先启用，与顺序无关）', () => {
    const msg = humanizeOraError(new Error('NJS-118: node-oracledb Thick mode cannot be enabled because a Thin mode connection has already been created')).message;
    expect(msg).toContain('完全退出并重启 DSH 桌面端');
    expect(msg).toContain('最先启用');
  });

  it('DPI-1047 → 提示检查 OCI 库路径/位数/版本', () => {
    const msg = humanizeOraError(new Error('DPI-1047: Cannot locate a file specified by the library path')).message;
    expect(msg).toContain('位数');
  });

  it('未知错误维持既有包装格式', () => {
    expect(humanizeOraError(new Error('ORA-99999: boom')).message).toBe('Oracle 错误：ORA-99999: boom');
  });
});
