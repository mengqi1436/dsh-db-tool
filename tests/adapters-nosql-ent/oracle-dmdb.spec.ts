/**
 * Oracle / 达梦 DM 适配器离线单测（mock pool 注入，不真连）。
 * 覆盖：SQL 守卫、DML/DDL 语义、错误转换、标识符校验、元数据查询、ro 模式、dmdb 驱动选项。
 */
import { describe, expect, it, vi } from 'vitest';
import oracledb from 'oracledb';
import {
  createDmAdapter,
  humanizeDmError,
  resolveDmConn,
  sanitizeIdentifier as sanitizeDmIdent,
} from '../../lib/adapters/dmdb/index.js';
import {
  createOracleAdapter,
  humanizeOraError,
  ORA_HINTS,
  resolveOracleConn,
  sanitizeIdentifier,
} from '../../lib/adapters/oracle/index.js';
import type { ResolvedConnection } from '../../lib/adapters/types.js';

const oraConn: ResolvedConnection = {
  meta: { id: 'o1', kind: 'oracle' },
  url: 'oracle://scott:tiger@dbhost:1521/ORCLPDB1',
};
const dmConn: ResolvedConnection = {
  meta: { id: 'd1', kind: 'dmdb' },
  url: 'dm://SYSDBA:SYSDBA@localhost:5236',
};

/**
 * 真实驱动形态：oracledb/dmdb 的 Pool 没有 execute（曾因此出过 pool.execute is not a function
 * 的线上 bug），一切语句必须 pool.getConnection() 后在连接上执行——stub 与该形态对齐：
 * pool 上不挂 execute，若适配器回退为直接 pool.execute 会立即失败（防回归）。
 */
function makeOraPool(rows: Record<string, unknown>[] = [], meta: Array<{ name: string }> = [{ name: 'A' }], banner = 'Oracle Database 19c Enterprise Edition Release 19.0.0.0.0 - Production') {
  const connObj = {
    execute: vi.fn(async (sql?: string, _binds?: unknown[], _opts?: unknown) => {
      if (/v\$version/i.test(sql ?? '')) {
        return { rows: [{ BANNER: banner }], metaData: [{ name: 'BANNER' }], rowsAffected: 0 };
      }
      return { rows, metaData: meta, rowsAffected: 1 };
    }),
    commit: vi.fn(async () => undefined),
    rollback: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  };
  const pool = {
    getConnection: vi.fn(async () => connObj),
    close: vi.fn(async () => undefined),
    connObj,
  };
  return pool;
}

function makeDmPool(rows: Record<string, unknown>[] = [], meta: Array<{ name: string }> = [{ name: 'A' }]) {
  const connObj = {
    execute: vi.fn(async (_sql?: string, _binds?: unknown[], _opts?: unknown) => ({ rows, metaData: meta, rowsAffected: 1 })),
    commit: vi.fn(async () => undefined),
    rollback: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  };
  const pool = {
    getConnection: vi.fn(async () => connObj),
    close: vi.fn(async () => undefined),
    connObj,
  };
  return pool;
}

describe('Oracle 纯函数', () => {
  it('resolveOracleConn 解析 URL → connectString', () => {
    const r = resolveOracleConn(oraConn);
    // serviceType 显式入契约：缺省 service（NJS-138 修复引入 thick/SID 分流后成为固定字段）
    expect(r).toEqual({ user: 'scott', password: 'tiger', connectString: 'dbhost:1521/ORCLPDB1', serviceType: 'service' });
  });
  it('resolveOracleConn 缺少 service 报错', () => {
    expect(() => resolveOracleConn({ meta: { id: 'x', kind: 'oracle' }, url: 'oracle://u:p@h:1521/' })).toThrow('SERVICE_NAME');
  });
  it('sanitizeIdentifier 保留原名并校验（引用名可含任意字符，不再大写化）', () => {
    expect(sanitizeIdentifier('my_table$#1', '表名')).toBe('my_table$#1');
    // 引用创建的合法名字不再被白名单误杀
    expect(sanitizeIdentifier('1abc', '表名')).toBe('1abc');
    expect(sanitizeIdentifier('a-b', '表名')).toBe('a-b');
    expect(sanitizeIdentifier('订单表', '表名')).toBe('订单表');
    expect(() => sanitizeIdentifier('', '表名')).toThrow('非法 Oracle');
    expect(() => sanitizeIdentifier('a\nb', '表名')).toThrow('非法 Oracle');
    expect(() => sanitizeIdentifier('a'.repeat(129), '表名')).toThrow('非法 Oracle');
  });
  it('humanizeOraError 转中文提示', () => {
    expect(humanizeOraError(new Error('ORA-01017: invalid username/password')).message).toContain('用户名或密码错误');
    expect(humanizeOraError(new Error('ORA-12154: TNS:could not resolve')).message).toContain('服务名');
    expect(humanizeOraError(new Error('ORA-28040: no matching authentication protocol')).message).toContain('密码验证器');
  });
  it('ORA_HINTS 覆盖 12 条', () => {
    expect(ORA_HINTS.length).toBeGreaterThanOrEqual(12);
  });
});

describe('Oracle query/execute（mock pool）', () => {
  it('query 非 SELECT 拒绝', async () => {
    const a = await createOracleAdapter(oraConn, { pool: makeOraPool() });
    await expect(a.query('DELETE FROM t')).rejects.toThrow('仅允许 SELECT/WITH');
  });
  it('query 规范化：Date → ISO、列名取 metaData', async () => {
    const pool = makeOraPool(
      [{ A: new Date('2024-03-04T05:06:07.000Z'), B: null, C: 3.14 }],
      [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    );
    const a = await createOracleAdapter(oraConn, { pool });
    const r = await a.query('SELECT * FROM t');
    expect(r.columns).toEqual(['A', 'B', 'C']);
    expect(r.rows[0]).toEqual(['2024-03-04T05:06:07.000Z', null, 3.14]);
  });
  it('execute 断言 autoCommit:true，DML 报告影响行数', async () => {
    const pool = makeOraPool();
    const a = await createOracleAdapter(oraConn, { pool });
    const r = await a.execute('UPDATE t SET x = :1', [1]);
    const opts = pool.connObj.execute.mock.calls[0]![2] as { autoCommit?: boolean };
    expect(opts.autoCommit).toBe(true);
    expect(r.affectedRows).toBe(1);
  });
  it('DDL 返回 message 附注隐式提交', async () => {
    const a = await createOracleAdapter(oraConn, { pool: makeOraPool() });
    const r = await a.execute('CREATE TABLE t (id NUMBER)');
    expect(r.message).toContain('DDL 已隐式提交，不可回滚');
  });
  it('query 传 maxRows=501（用于截断判定）', async () => {
    const pool = makeOraPool();
    const a = await createOracleAdapter(oraConn, { pool });
    await a.query('SELECT 1 FROM dual');
    const opts = pool.connObj.execute.mock.calls[0]![2] as { maxRows?: number };
    expect(opts.maxRows).toBe(501);
  });
  it('query 显式 autoCommit:true（SELECT 立即结束隐式事务，避免事务悬挂）', async () => {
    const pool = makeOraPool();
    const a = await createOracleAdapter(oraConn, { pool });
    await a.query('SELECT 1 FROM dual');
    const opts = pool.connObj.execute.mock.calls[0]![2] as { autoCommit?: boolean };
    expect(opts.autoCommit).toBe(true);
  });
  it('连接借用后归还（getConnection → 语句执行 → conn.close）', async () => {
    const pool = makeOraPool([{ A: 1 }], [{ name: 'A' }]);
    const a = await createOracleAdapter(oraConn, { pool });
    await a.query('SELECT 1 FROM dual');
    expect(pool.connObj.close).toHaveBeenCalled();
  });
  it('tx 事务内 execute 显式 autoCommit:false（由 commit/rollback 收口）', async () => {
    const pool = makeOraPool();
    const a = await createOracleAdapter(oraConn, { pool });
    const withTx = a as typeof a & { tx: (fn: (exec: (sql: string, binds?: unknown[]) => Promise<unknown>) => Promise<unknown>) => Promise<unknown> };
    await withTx.tx(async (exec) => exec('UPDATE t SET x = 1'));
    const connObj = await pool.getConnection.mock.results[0]!.value;
    // calls[0] 是 SET TRANSACTION READ WRITE（无 opts）；取带 opts 的业务语句调用
    const calls = connObj.execute.mock.calls as Array<[string, unknown[]?, { autoCommit?: boolean }?]>;
    const stmtCall = calls.find((c) => c[2] !== undefined);
    expect(stmtCall![2]!.autoCommit).toBe(false);
  });
  it('ro 模式拒绝 execute（错误信息含「连接为只读(ro)模式」）', async () => {
    const a = await createOracleAdapter(oraConn, { mode: 'ro', pool: makeOraPool() });
    await expect(a.execute('DELETE FROM t')).rejects.toThrow('连接为只读(ro)模式');
  });
  it('ro 模式仍允许 query', async () => {
    const a = await createOracleAdapter(oraConn, { mode: 'ro', pool: makeOraPool([{ A: 1 }]) });
    const r = await a.query('SELECT 1 FROM dual');
    expect(r.rowCount).toBe(1);
  });
});

describe('Oracle 元数据（mock pool）', () => {
  it('testConnect 返回 banner', async () => {
    const a = await createOracleAdapter(oraConn, { pool: makeOraPool([{ BANNER: 'Oracle Database 19c' }], [{ name: 'BANNER' }]) });
    const r = await a.testConnect();
    expect(r.ok).toBe(true);
    expect(r.serverInfo).toBe('Oracle Database 19c');
  });
  it('testConnect：v$version 无权限时以 SELECT 1 FROM dual 兜底判活', async () => {
    const pool = makeOraPool();
    pool.connObj.execute.mockRejectedValueOnce(new Error('ORA-00942: table or view does not exist'))
      .mockResolvedValueOnce({ rows: [{ ONE: 1 }], metaData: [], rowsAffected: 0 });
    const a = await createOracleAdapter(oraConn, { pool });
    const r = await a.testConnect();
    expect(r.ok).toBe(true);
    expect(r.serverInfo).toContain('版本信息不可读');
  });
  it('listDatabases 列 all_tables/all_views 有表或有视图的 schema，过滤内建系统 schema，空/失败回退当前用户', async () => {
    const pool = makeOraPool([{ OWNER: 'SCOTT' }, { OWNER: 'SYSTEM' }, { OWNER: 'APEX_2400' }, { OWNER: 'HR' }], [{ name: 'OWNER' }]);
    const a = await createOracleAdapter(oraConn, { pool });
    expect(await a.listDatabases()).toEqual(['SCOTT', 'HR']);
    expect(pool.connObj.execute.mock.calls[0]![0] as string).toContain('all_tables');
    // 纯视图 schema（只有视图没有表）也要能出现在库层
    expect(pool.connObj.execute.mock.calls[0]![0] as string).toContain('all_views');

    const empty = await createOracleAdapter(oraConn, { pool: makeOraPool([], []) });
    expect(await empty.listDatabases()).toEqual(['SCOTT']);

    const broken = makeOraPool();
    broken.connObj.execute.mockRejectedValue(new Error('network down'));
    const b = await createOracleAdapter(oraConn, { pool: broken });
    expect(await b.listDatabases()).toEqual(['SCOTT']);
  });
  it('listTables 查 all_tables + all_views（表/视图一次取全）联 all_tab_comments，owner 默认大写用户', async () => {
    const pool = makeOraPool([
      { NAME: 'BONUS', OBJ_TYPE: 'TABLE', COMMENTS: null },
      { NAME: 'EMP', OBJ_TYPE: 'TABLE', COMMENTS: '员工表' },
      { NAME: 'V_EMP', OBJ_TYPE: 'VIEW', COMMENTS: '员工视图' },
    ], [{ name: 'NAME' }, { name: 'OBJ_TYPE' }, { name: 'COMMENTS' }]);
    const a = await createOracleAdapter(oraConn, { pool });
    const ts = await a.listTables();
    // calls[0] 是 v$version 版本探测（分页自适应），listTables 是 calls[1]
    const sql = pool.connObj.execute.mock.calls[1]![0] as string;
    expect(sql).toContain('all_tables');
    expect(sql).toContain('all_views');
    expect(sql).toContain('all_tab_comments');
    // 回收站表（BIN$）与 IOT 溢出段（SYS_IOT_OVER_）不是用户表：目录层过滤防误选/误迁
    expect(sql).toContain("NOT LIKE 'BIN$%'");
    expect(sql).toContain("NOT LIKE 'SYS\\_IOT\\_OVER\\_%' ESCAPE '\\'");
    // UNION 两个分支各定位一次 owner
    expect(pool.connObj.execute.mock.calls[1]![1]).toEqual(['SCOTT', 'SCOTT']);
    expect(ts).toEqual([
      { name: 'BONUS', type: 'TABLE', comment: undefined },
      { name: 'EMP', type: 'TABLE', comment: '员工表' },
      { name: 'V_EMP', type: 'VIEW', comment: '员工视图' },
    ]);
  });
  it('describeTable 组合类型串与主键 PRI', async () => {
    const pool = makeOraPool();
    let call = 0;
    pool.connObj.execute.mockImplementation(async () => {
      call++;
      if (call === 1) {
        return {
          rows: [
            { COLUMN_NAME: 'ID', DATA_TYPE: 'NUMBER', DATA_LENGTH: 22, DATA_PRECISION: 10, DATA_SCALE: 0, NULLABLE: 'N', DATA_DEFAULT: null },
            { COLUMN_NAME: 'NAME', DATA_TYPE: 'VARCHAR2', DATA_LENGTH: 100, DATA_PRECISION: null, DATA_SCALE: null, NULLABLE: 'Y', DATA_DEFAULT: "'x'" },
          ],
          metaData: [],
          rowsAffected: 0,
        };
      }
      return { rows: [{ COLUMN_NAME: 'ID' }], metaData: [], rowsAffected: 0 };
    });
    const a = await createOracleAdapter(oraConn, { pool });
    const cols = await a.describeTable('emp');
    expect(cols[0]).toEqual({ name: 'ID', dataType: 'NUMBER(10)', nullable: false, key: 'PRI', default: null });
    expect(cols[1]!.dataType).toBe('VARCHAR2(100)');
    expect(cols[1]!.default).toBe("'x'");
  });
  it('previewRows 用 FETCH NEXT 分页、offset/limit 均 bind 透传', async () => {
    const pool = makeOraPool([{ A: 1 }], [{ name: 'A' }]);
    const a = await createOracleAdapter(oraConn, { pool });
    const r = await a.previewRows('emp', 9999);
    // calls[0] 是 v$version 版本探测（分页自适应），两次 preview 分别为 calls[1]/[2]
    expect(pool.connObj.execute.mock.calls[1]![0] as string).toContain('OFFSET :o ROWS FETCH NEXT :n ROWS ONLY');
    expect(pool.connObj.execute.mock.calls[1]![1]).toEqual([0, 500]);
    expect(r.rows).toEqual([[1]]);
    await a.previewRows('emp', 10, undefined, 20);
    expect(pool.connObj.execute.mock.calls[2]![0] as string).toContain('OFFSET :o ROWS FETCH NEXT :n ROWS ONLY');
    expect(pool.connObj.execute.mock.calls[2]![1]).toEqual([20, 10]);
  });
  it('BLOB 按 fetchAsBuffer 全局转换 → normalizeCell 出 0x hex（不再走失效的 fetchInfo）', async () => {
    const blob = Buffer.from([0xde, 0xad, 0xbe, 0xef]);
    const pool = makeOraPool([{ BIN: blob }], [{ name: 'BIN' }]);
    const a = await createOracleAdapter(oraConn, { pool });
    const r = await a.query('SELECT * FROM t');
    expect(r.rows[0]![0]).toBe('0xdeadbeef');
  });
  it('execute 选项不含 fetchInfo（键为列名而非类型名，按类型转换已迁至全局属性）', async () => {
    const pool = makeOraPool();
    const a = await createOracleAdapter(oraConn, { pool });
    await a.execute('UPDATE t SET x = 1');
    expect(pool.connObj.execute.mock.calls[0]![2]).not.toHaveProperty('fetchInfo');
  });
  it('Lob 残留对象（BFILE 等未转换场景）经 getData() 取值，toString() 兜底不再吃掉数据', async () => {
    const lob = Object.create(oracledb.Lob.prototype) as oracledb.Lob & { getData: unknown };
    (lob as { getData: unknown }).getData = vi.fn(async () => 'CLOB 内容');
    const pool = makeOraPool([{ DOC: lob }], [{ name: 'DOC' }]);
    const a = await createOracleAdapter(oraConn, { pool });
    const r = await a.query('SELECT * FROM t');
    expect((lob.getData as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);
    expect(r.rows[0]![0]).toBe('CLOB 内容');
  });
  it('Lob getData 返回 Buffer（未转换 BLOB 残留）→ 0x hex 展示', async () => {
    const lob = Object.create(oracledb.Lob.prototype) as oracledb.Lob & { getData: unknown };
    (lob as { getData: unknown }).getData = vi.fn(async () => Buffer.from([0x01, 0x02]));
    const pool = makeOraPool([{ DOC: lob }], [{ name: 'DOC' }]);
    const a = await createOracleAdapter(oraConn, { pool });
    const r = await a.query('SELECT * FROM t');
    expect(r.rows[0]![0]).toBe('0x0102');
  });
});

describe('达梦 DM（mock pool）', () => {
  it('kind 为 dmdb（契约 DbKind）', async () => {
    const a = await createDmAdapter(dmConn, { pool: makeDmPool() });
    expect(a.kind).toBe('dmdb');
  });
  it('execute 显式 maxRows=501 且 autoCommit:true', async () => {
    const pool = makeDmPool();
    const a = await createDmAdapter(dmConn, { pool });
    await a.execute('INSERT INTO t VALUES (:1)', [9]);
    const opts = pool.connObj.execute.mock.calls[0]![2] as { maxRows?: number; autoCommit?: boolean };
    expect(opts.maxRows).toBe(501);
    expect(opts.autoCommit).toBe(true);
  });
  it('query 非 SELECT 拒绝', async () => {
    const a = await createDmAdapter(dmConn, { pool: makeDmPool() });
    await expect(a.query('DROP TABLE t')).rejects.toThrow('仅允许 SELECT/WITH');
  });
  it('testConnect：V$VERSION 不可用时以 SELECT 1 FROM DUAL 兜底判活（推断路径）', async () => {
    const pool = makeDmPool();
    pool.connObj.execute.mockRejectedValueOnce(new Error('[-2106]:无效的表或视图名'))
      .mockResolvedValueOnce({ rows: [{ ONE: 1 }], metaData: [], rowsAffected: 0 });
    const a = await createDmAdapter(dmConn, { pool });
    const r = await a.testConnect();
    expect(r.ok).toBe(true);
    expect(r.serverInfo).toContain('版本信息不可读');
  });
  it('query 显式 autoCommit:true 且 maxRows=501（SELECT 立即结束隐式事务，避免事务悬挂）', async () => {
    const pool = makeDmPool();
    const a = await createDmAdapter(dmConn, { pool });
    await a.query('SELECT 1 FROM dual');
    const opts = pool.connObj.execute.mock.calls[0]![2] as { maxRows?: number; autoCommit?: boolean };
    expect(opts.maxRows).toBe(501);
    expect(opts.autoCommit).toBe(true);
  });
  it('连接借用后归还（getConnection → 语句执行 → conn.close）', async () => {
    const pool = makeDmPool([{ A: 1 }], [{ name: 'A' }]);
    const a = await createDmAdapter(dmConn, { pool });
    await a.query('SELECT 1 FROM dual');
    expect(pool.connObj.close).toHaveBeenCalled();
  });
  it('tx 事务内 execute 显式 autoCommit:false', async () => {
    const pool = makeDmPool();
    const a = await createDmAdapter(dmConn, { pool });
    const withTx = a as typeof a & { tx: (fn: (exec: (sql: string, binds?: unknown[]) => Promise<unknown>) => Promise<unknown>) => Promise<unknown> };
    await withTx.tx(async (exec) => exec('INSERT INTO t VALUES (1)'));
    const connObj = await pool.getConnection.mock.results[0]!.value;
    const opts = connObj.execute.mock.calls[0]![2] as { autoCommit?: boolean };
    expect(opts.autoCommit).toBe(false);
    expect(connObj.commit).toHaveBeenCalled();
  });
  it('DDL 附注隐式提交（推断标注）', async () => {
    const a = await createDmAdapter(dmConn, { pool: makeDmPool() });
    const r = await a.execute('TRUNCATE TABLE t');
    expect(r.message).toContain('DDL 已隐式提交，不可回滚');
  });
  it('previewRows 统一 ANSI 分页，OFFSET/FETCH 内联 clamp 整数（ROW_LIMIT 语法图为字面整数，绑定无官方佐证）', async () => {
    const pool = makeDmPool([{ A: 1 }], [{ name: 'A' }]);
    const a = await createDmAdapter(dmConn, { pool });
    await a.previewRows('t', 10);
    expect(pool.connObj.execute.mock.calls[0]![0] as string).toContain('OFFSET 0 ROWS FETCH FIRST 10 ROWS ONLY');
    expect(pool.connObj.execute.mock.calls[0]![0] as string).not.toContain(':o');
    await a.previewRows('t', 5, undefined, 15);
    expect(pool.connObj.execute.mock.calls[1]![0] as string).toContain('OFFSET 15 ROWS FETCH FIRST 5 ROWS ONLY');
  });
  it('listTables 复用 ALL_TABLES + ALL_VIEWS（表/视图一次取全）联 ALL_TAB_COMMENTS 取注释', async () => {
    const pool = makeDmPool([
      { NAME: 'T1', OBJ_TYPE: 'TABLE', COMMENTS: '测试表' },
      { NAME: 'V1', OBJ_TYPE: 'VIEW', COMMENTS: '测试视图' },
    ], [{ name: 'NAME' }, { name: 'OBJ_TYPE' }, { name: 'COMMENTS' }]);
    const a = await createDmAdapter(dmConn, { pool });
    const ts = await a.listTables();
    const sql = pool.connObj.execute.mock.calls[0]![0] as string;
    expect(sql).toContain('ALL_TABLES');
    expect(sql).toContain('ALL_VIEWS');
    expect(sql).toContain('ALL_TAB_COMMENTS');
    // 回收站表（BIN$）与 IOT 溢出段（SYS_IOT_OVER_）不是用户表：目录层过滤防误选/误迁
    expect(sql).toContain("NOT LIKE 'BIN$%'");
    expect(sql).toContain("NOT LIKE 'SYS\\_IOT\\_OVER\\_%' ESCAPE '\\'");
    expect(ts).toEqual([
      { name: 'T1', type: 'TABLE', comment: '测试表' },
      { name: 'V1', type: 'VIEW', comment: '测试视图' },
    ]);
  });
  it('listDatabases 列 ALL_TABLES/ALL_VIEWS 有表或有视图的 schema（非 host 占位），过滤系统安全 schema，空/失败回退当前用户', async () => {
    const pool = makeDmPool([{ OWNER: 'SYSDBA' }, { OWNER: 'SYSSSO' }, { OWNER: 'SYSAUDITOR' }, { OWNER: 'APP' }], [{ name: 'OWNER' }]);
    const a = await createDmAdapter(dmConn, { pool });
    expect(await a.listDatabases()).toEqual(['SYSDBA', 'APP']);
    const sql = pool.connObj.execute.mock.calls[0]![0] as string;
    expect(sql).toContain('ALL_TABLES');
    // 纯视图 schema 也要能出现在库层
    expect(sql).toContain('ALL_VIEWS');

    const empty = await createDmAdapter(dmConn, { pool: makeDmPool([], []) });
    expect(await empty.listDatabases()).toEqual(['SYSDBA']);

    const broken = makeDmPool();
    broken.connObj.execute.mockRejectedValue(new Error('network down'));
    const b = await createDmAdapter(dmConn, { pool: broken });
    expect(await b.listDatabases()).toEqual(['SYSDBA']);
  });
  it('ro 模式拒绝 execute（错误信息含「连接为只读(ro)模式」）', async () => {
    const a = await createDmAdapter(dmConn, { mode: 'ro', pool: makeDmPool() });
    await expect(a.execute('DELETE FROM t')).rejects.toThrow('连接为只读(ro)模式');
  });
  it('humanizeDmError 通用包装', () => {
    expect(humanizeDmError(new Error('网络异常')).message).toContain('达梦 DM 错误');
  });
  it('humanizeDmError 对 6071 通信加密能力错误给出 COMM_ENCRYPT_NAME 提示', () => {
    expect(humanizeDmError(new Error('[6071] 消息加密失败\nError: Unknown cipher')).message)
      .toContain('COMM_ENCRYPT_NAME');
    expect(humanizeDmError(new Error('[6071] 消息加密失败\nError: error:0308010C:digital envelope routines::unsupported')).message)
      .toContain('loginEncrypt=false');
  });
  it('sanitizeDmIdent 校验（引用名任意字符合法，NUL/换行/超长拒绝）', () => {
    expect(sanitizeDmIdent('t1', '表名')).toBe('t1');
    // DM 官方允许 $/# 开头（如 ##HISTOGRAMS_TABLE 内部直方图表）；引用名可含任意字符
    expect(sanitizeDmIdent('##HISTOGRAMS_TABLE', '表名')).toBe('##HISTOGRAMS_TABLE');
    expect(sanitizeDmIdent('$TMP', '表名')).toBe('$TMP');
    expect(sanitizeDmIdent('1t', '表名')).toBe('1t');
    expect(sanitizeDmIdent('a-b', '表名')).toBe('a-b');
    expect(() => sanitizeDmIdent('', '表名')).toThrow('非法 DM');
    expect(() => sanitizeDmIdent('a\nb', '表名')).toThrow('非法 DM');
  });
});

describe('Oracle / DM 端口校验（fail-closed，sqlserver validPort 同口径）', () => {
  it('resolveOracleConn fields 端口非法值抛中文错误（含原值与 1-65535）', () => {
    for (const port of ['abc', 0, -1, 99999, 1433.5]) {
      expect(() =>
        resolveOracleConn({ meta: { id: 'x', kind: 'oracle' }, fields: { host: 'h', service: 'svc', user: 'u', port } }),
      ).toThrow(`oracle 连接的端口取值非法：${JSON.stringify(port)}`);
    }
  });
  it('resolveOracleConn fields 缺省端口 → 1521；合法字符串端口不回退', () => {
    expect(
      resolveOracleConn({ meta: { id: 'x', kind: 'oracle' }, fields: { host: 'h', service: 'svc', user: 'u' } })
        .connectString,
    ).toBe('h:1521/svc');
    expect(
      resolveOracleConn({
        meta: { id: 'x', kind: 'oracle' },
        fields: { host: 'h', service: 'svc', user: 'u', port: '14330' },
      }).connectString,
    ).toBe('h:14330/svc');
  });
  it("resolveOracleConn URL 端口段 ':0' 抛中文错误（不再 host:0 直传驱动）", () => {
    expect(() => resolveOracleConn({ meta: { id: 'x', kind: 'oracle' }, url: 'oracle://u:p@h:0/SVC' })).toThrow(
      'oracle 连接的端口取值非法："0"',
    );
  });
  it('resolveDmConn fields 端口非法值抛中文错误；缺省 → 5236；合法字符串端口不回退', () => {
    for (const port of ['abc', 0, -1, 99999, 1433.5]) {
      expect(() => resolveDmConn({ meta: { id: 'x', kind: 'dmdb' }, fields: { host: 'h', port } })).toThrow(
        `dmdb 连接的端口取值非法：${JSON.stringify(port)}`,
      );
    }
    expect(resolveDmConn({ meta: { id: 'x', kind: 'dmdb' }, fields: { host: 'h' } }).connectString).toContain(':5236');
    expect(
      resolveDmConn({ meta: { id: 'x', kind: 'dmdb' }, fields: { host: 'h', port: '14330' } }).connectString,
    ).toContain(':14330');
  });
  it("resolveDmConn URL 端口段 ':0' 抛中文错误（不再透传驱动报晦涩 EADDRNOTAVAIL）", () => {
    expect(() => resolveDmConn({ meta: { id: 'x', kind: 'dmdb' }, url: 'dm://u:p@h:0' })).toThrow(
      'dmdb 连接的端口取值非法："0"',
    );
  });
});

describe('Oracle/DM countRows/searchRows（浏览计数与内容搜索）', () => {
  it('oracle countRows：COUNT(*) AS N；带 search 先 WHERE 1=0 探列再拼 UPPER(TO_CHAR) 谓词', async () => {
    const pool = makeOraPool();
    pool.connObj.execute
      .mockResolvedValueOnce({ rows: [{ N: 123 }], metaData: [{ name: 'N' }], rowsAffected: 0 });
    const a = await createOracleAdapter(oraConn, { pool });
    expect(await a.countRows!('emp')).toBe(123);
    expect(pool.connObj.execute.mock.calls[0]![0] as string).toBe('SELECT COUNT(*) AS N FROM "SCOTT"."emp"');
    expect(pool.connObj.execute.mock.calls[0]![1]).toEqual([]);

    pool.connObj.execute
      .mockClear()
      .mockResolvedValueOnce({ rows: [], metaData: [{ name: 'ID' }, { name: 'NAME' }], rowsAffected: 0 })
      .mockResolvedValueOnce({ rows: [{ N: '7' }], metaData: [{ name: 'N' }], rowsAffected: 0 });
    expect(await a.countRows!('emp', undefined, 'a%b_c')).toBe(7);
    expect(pool.connObj.execute.mock.calls[0]![0] as string).toContain('WHERE 1=0');
    expect(pool.connObj.execute.mock.calls[1]![0] as string).toBe(
      "SELECT COUNT(*) AS N FROM \"SCOTT\".\"emp\" WHERE (UPPER(TO_CHAR(\"ID\")) LIKE UPPER(:b1) ESCAPE '#' OR UPPER(TO_CHAR(\"NAME\")) LIKE UPPER(:b2) ESCAPE '#')",
    );
    expect(pool.connObj.execute.mock.calls[1]![1]).toEqual(['%a#%b#_c%', '%a#%b#_c%']);
  });

  it('oracle searchRows：谓词 + OFFSET :o/:n 绑定（模式绑定在前），走 rowsToQueryResult', async () => {
    const pool = makeOraPool();
    pool.connObj.execute
      .mockResolvedValueOnce({ rows: [], metaData: [{ name: 'ID' }], rowsAffected: 0 })
      .mockResolvedValueOnce({ rows: [{ BANNER: 'Oracle Database 19c Enterprise Edition Release 19.0.0.0.0 - Production' }], metaData: [{ name: 'BANNER' }], rowsAffected: 0 })
      .mockResolvedValueOnce({ rows: [{ ID: 1 }], metaData: [{ name: 'ID' }], rowsAffected: 0 });
    const a = await createOracleAdapter(oraConn, { pool });
    const r = await a.searchRows!('emp', 'bob', 10, undefined, 20);
    // calls[0]=searchColumnNames 列名探测、calls[1]=版本探测（分页自适应）、calls[2]=searchRows 本体
    expect(pool.connObj.execute.mock.calls[2]![0] as string).toBe(
      "SELECT * FROM \"SCOTT\".\"emp\" WHERE (UPPER(TO_CHAR(\"ID\")) LIKE UPPER(:b1) ESCAPE '#') OFFSET :o ROWS FETCH NEXT :n ROWS ONLY",
    );
    expect(pool.connObj.execute.mock.calls[2]![1]).toEqual(['%bob%', 20, 10]);
    expect(r.rows).toEqual([[1]]);
  });

  it('dm countRows/searchRows：COUNT(*) AS N；谓词绑定 + OFFSET/FETCH 内联整数（与 previewRows 同契约）', async () => {
    const pool = makeDmPool();
    pool.connObj.execute
      .mockResolvedValueOnce({ rows: [{ N: 5 }], metaData: [{ name: 'N' }], rowsAffected: 0 });
    const a = await createDmAdapter(dmConn, { pool });
    expect(await a.countRows!('t1')).toBe(5);
    expect(pool.connObj.execute.mock.calls[0]![0] as string).toBe('SELECT COUNT(*) AS N FROM "SYSDBA"."t1"');

    pool.connObj.execute
      .mockClear()
      .mockResolvedValueOnce({ rows: [], metaData: [{ name: 'ID' }, { name: 'NAME' }], rowsAffected: 0 })
      .mockResolvedValueOnce({ rows: [{ ID: 1, NAME: 'bob' }], metaData: [{ name: 'ID' }, { name: 'NAME' }], rowsAffected: 0 });
    const r = await a.searchRows!('t1', 'a%b', 5, undefined, 15);
    expect(pool.connObj.execute.mock.calls[1]![0] as string).toBe(
      "SELECT * FROM \"SYSDBA\".\"t1\" WHERE (UPPER(TO_CHAR(\"ID\")) LIKE UPPER(:b1) ESCAPE '#' OR UPPER(TO_CHAR(\"NAME\")) LIKE UPPER(:b2) ESCAPE '#') OFFSET 15 ROWS FETCH FIRST 5 ROWS ONLY",
    );
    expect(pool.connObj.execute.mock.calls[1]![1]).toEqual(['%a#%b%', '%a#%b%']);
    expect(r.rows).toEqual([[1, 'bob']]);
  });
});
