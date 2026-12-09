/**
 * data-scope.ts 纯逻辑单测：配置归一、定位串解析、对象/语句判定、日期窗口折算。
 * 数据锁是安全边界——测试按契约写，覆盖放行与拒绝两侧 + 提取器的易漏形态。
 */
import { describe, expect, it } from 'vitest';
import {
  dbNameFromLocator,
  dateRuleFilters,
  extractSqlTargets,
  normalizeDataScope,
  scopeAllowsTable,
  statementScopeViolation,
  tableLockKind,
  type DataScope,
} from '../../lib/store/data-scope.js';

const scoped = (over: Partial<DataScope> = {}): DataScope => ({
  level: 'scoped',
  databases: ['db1', 'mydb', 'main'],
  ...over,
});

describe('normalizeDataScope', () => {
  it('all 级别丢弃其余字段', () => {
    const s = normalizeDataScope({ level: 'all', databases: ['x'] });
    expect(s).toEqual({ level: 'all', databases: [] });
  });

  it('scoped 完整配置归一（trim + 去重）', () => {
    const s = normalizeDataScope({
      level: 'scoped',
      databases: ['db1', 'db1 ', 'db2'],
      tables: { db1: ['users', 'users', 'orders'] },
      dateRules: [{ database: 'db1', table: 'orders', column: 'created_at', days: 30 }],
    });
    expect(s.databases).toEqual(['db1', 'db2']);
    expect(s.tables).toEqual({ db1: ['users', 'orders'] });
    expect(s.dateRules).toHaveLength(1);
  });

  it('非法 level / 缺 databases 报错', () => {
    expect(() => normalizeDataScope({ level: 'nope' })).toThrow(/level/);
    expect(() => normalizeDataScope({ level: 'scoped' })).toThrow(/databases/);
    expect(() => normalizeDataScope(null)).toThrow();
    expect(() => normalizeDataScope('x')).toThrow();
  });

  it('tables 引用未授权库 / 空数组报错', () => {
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { other: ['t'] } })).toThrow(/未授权库/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { db1: [] } })).toThrow(/空数组/);
  });

  it('规则目标必须在范围内 + 同表互斥重复拒绝', () => {
    const base = { level: 'scoped' as const, databases: ['db1'] };
    expect(() => normalizeDataScope({ ...base, dateRules: [{ database: 'nope', table: 't', column: 'c', days: 1 }] })).toThrow(/未列入/);
    expect(() => normalizeDataScope({
      ...base,
      tables: { db1: ['users'] },
      dateRules: [{ database: 'db1', table: 'orders', column: 'c', days: 1 }],
    })).toThrow(/不在表白名单/);
    expect(() => normalizeDataScope({
      ...base,
      dateRules: [
        { database: 'db1', table: 't', column: 'c1', days: 1 },
        { database: 'db1', table: 't', column: 'c2', from: '2026-01-01', to: '2026-02-01' },
      ],
    })).toThrow(/重复规则/);
  });

  it('days 与 from/to 互斥；三者全缺报错；非法日期串报错', () => {
    const base = { level: 'scoped' as const, databases: ['db1'] };
    expect(() => normalizeDataScope({ ...base, dateRules: [{ database: 'db1', table: 't', column: 'c' }] })).toThrow(/days/);
    expect(() => normalizeDataScope({ ...base, dateRules: [{ database: 'db1', table: 't', column: 'c', days: 7, from: '2026-01-01' }] })).toThrow(/二选一/);
    expect(() => normalizeDataScope({ ...base, dateRules: [{ database: 'db1', table: 't', column: 'c', from: 'not-a-date' }] })).toThrow(/ISO/);
    expect(() => normalizeDataScope({ ...base, dateRules: [{ database: 'db1', table: 't', column: 'c', days: 0 }] })).toThrow(/days/);
    // 合法：datetime 带 Z；只有单边界
    const ok = normalizeDataScope({ ...base, dateRules: [{ database: 'db1', table: 't', column: 'c', to: '2026-12-08T00:00:00Z' }] });
    expect(ok.dateRules?.[0]?.to).toBe('2026-12-08T00:00:00Z');
  });
});

describe('dbNameFromLocator', () => {
  it('pg/gaussdb 拆 db.schema；schema-only 回退默认库', () => {
    expect(dbNameFromLocator('postgresql', 'mydb.public', undefined)).toBe('mydb');
    expect(dbNameFromLocator('postgresql', 'public', 'mydb')).toBe('mydb');
    expect(dbNameFromLocator('postgresql', undefined, 'mydb')).toBe('mydb');
    expect(dbNameFromLocator('postgresql', undefined, undefined)).toBeUndefined();
  });

  it('mysql/sqlserver/oracle/mongo：入参即库/owner；缺省回退', () => {
    expect(dbNameFromLocator('mysql', 'other', 'mydb')).toBe('other');
    expect(dbNameFromLocator('mysql', undefined, 'mydb')).toBe('mydb');
    expect(dbNameFromLocator('oracle', 'SCOTT', undefined)).toBe('SCOTT');
    expect(dbNameFromLocator('sqlserver', undefined, undefined)).toBeUndefined();
  });

  it('sqlite 缺省恒为 main（单库硬编码契约）', () => {
    expect(dbNameFromLocator('sqlite', undefined, undefined)).toBe('main');
    expect(dbNameFromLocator('sqlite', undefined, 'whatever')).toBe('whatever');
  });
});

describe('scopeAllowsTable / tableLockKind', () => {
  it('未配置（全部数据）恒允许', () => {
    expect(scopeAllowsTable(undefined, undefined, 'anything')).toBe(true);
    expect(tableLockKind(undefined, 'db1', 't')).toBeUndefined();
  });

  it('表白名单缺省=整库可见；配置后按列', () => {
    const s = scoped({ tables: { db1: ['users'] } });
    expect(scopeAllowsTable(s, 'db1', 'users')).toBe(true);
    expect(scopeAllowsTable(s, 'db1', 'orders')).toBe(false);
    expect(scopeAllowsTable(s, 'mydb', 'anything')).toBe(true); // mydb 无表清单=整库
  });

  it('锁规则判定：抽样优先、无规则 undefined', () => {
    const s = scoped({
      dateRules: [{ database: 'db1', table: 'orders', column: 'created_at', days: 30 }],
      sampleRules: [{ database: 'db1', table: 'logs' }],
    });
    expect(tableLockKind(s, 'db1', 'orders')).toBe('date');
    expect(tableLockKind(s, 'db1', 'logs')).toBe('sample');
    expect(tableLockKind(s, 'db1', 'users')).toBeUndefined();
  });
});

describe('dateRuleFilters', () => {
  it('滚动窗口按请求时刻折算 ge/le', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const fs = dateRuleFilters({ database: 'db1', table: 't', column: 'created_at', days: 30 }, now);
    expect(fs).toHaveLength(2);
    expect(fs[0]).toMatchObject({ column: 'created_at', op: 'ge' });
    expect(fs[1]).toMatchObject({ column: 'created_at', op: 'le', value: '2026-12-08T12:00:00.000Z' });
    expect(new Date(fs[0]!.value!).getTime()).toBe(new Date('2026-11-08T12:00:00Z').getTime());
  });

  it('绝对区间单边界只出一条', () => {
    const fs = dateRuleFilters({ database: 'db1', table: 't', column: 'c', from: '2026-01-01' });
    expect(fs).toEqual([{ column: 'c', op: 'ge', value: '2026-01-01' }]);
  });
});

describe('extractSqlTargets', () => {
  it('基础 FROM/JOIN/INTO/UPDATE 提取（含别名与多表逗号）', () => {
    expect(extractSqlTargets('SELECT * FROM users u, orders o WHERE u.id = 1').tables).toEqual(['users', 'orders']);
    expect(extractSqlTargets('SELECT * FROM a JOIN b ON a.x = b.x').tables).toEqual(['a', 'b']);
    expect(extractSqlTargets('INSERT INTO t (a, b) VALUES (1, 2)').tables).toEqual(['t']);
    expect(extractSqlTargets('UPDATE t SET a = 1').tables).toEqual(['t']);
    expect(extractSqlTargets('DELETE FROM t').tables).toEqual(['t']);
  });

  it('点分名与引号标识符保留参与判定', () => {
    expect(extractSqlTargets('SELECT * FROM mydb.users').tables).toEqual(['mydb.users']);
    expect(extractSqlTargets('SELECT * FROM `my db`.`my table`').tables).toEqual(['my db.my table']);
    expect(extractSqlTargets('SELECT * FROM [dbo].[secret]').tables).toEqual(['dbo.secret']);
    expect(extractSqlTargets('SELECT * FROM "my table"').tables).toEqual(['my table']);
  });

  it('字符串字面量与注释中的关键字不触发提取', () => {
    expect(extractSqlTargets("SELECT 'FROM x' AS s FROM real").tables).toEqual(['real']);
    expect(extractSqlTargets('SELECT /* FROM hidden */ 1 FROM visible').tables).toEqual(['visible']);
    expect(extractSqlTargets("SELECT * FROM t WHERE c = 'DROP TABLE secret'").tables).toEqual(['t']);
  });

  it('函数形态跳过；CTE 名排除；USE/DROP DATABASE 入 databases', () => {
    expect(extractSqlTargets('SELECT * FROM generate_series(1, 10)').tables).toEqual([]);
    expect(extractSqlTargets('WITH cte AS (SELECT 1 AS x) SELECT * FROM cte').tables).toEqual([]);
    expect(extractSqlTargets('USE mydb').databases).toEqual(['mydb']);
    expect(extractSqlTargets('DROP DATABASE hidden').databases).toEqual(['hidden']);
    expect(extractSqlTargets('SELECT 1').tables).toEqual([]);
    expect(extractSqlTargets('SELECT 1 FROM DUAL').tables).toEqual([]);
  });

  it('CTE 与真实表混用：真实表保留', () => {
    const r = extractSqlTargets('WITH top AS (SELECT * FROM base) SELECT * FROM top, secret');
    expect(r.tables).toEqual(['base', 'secret']);
  });

  it('WITH RECURSIVE 与 LATERAL 不产生伪目标', () => {
    const r = extractSqlTargets('WITH RECURSIVE tree AS (SELECT * FROM nodes) SELECT * FROM tree');
    expect(r.tables).toEqual(['nodes']);
    expect(extractSqlTargets('SELECT * FROM LATERAL (SELECT 1) x').tables).toEqual([]);
    expect(extractSqlTargets('SELECT * FROM t, LATERAL (SELECT 1) x').tables).toEqual(['t']);
  });

  it('INSERT INTO t (a,b) 列清单不误捕获；逗号表清单重臂', () => {
    expect(extractSqlTargets('INSERT INTO t (a, b) SELECT a, b FROM s').tables).toEqual(['t', 's']);
    expect(extractSqlTargets('TRUNCATE TABLE t').tables).toEqual(['t']);
    expect(extractSqlTargets('CREATE TABLE t (id int)').tables).toEqual(['t']);
    expect(extractSqlTargets('INSERT INTO db.t (a) SELECT x FROM other.s').tables).toEqual(['db.t', 'other.s']);
  });

  it('远端通道与存储过程标记', () => {
    expect(extractSqlTargets("SELECT * FROM OPENQUERY(ls, 'select 1')").remoteAccess).toBe(true);
    expect(extractSqlTargets("SELECT dblink('host', 'select 1')").remoteAccess).toBe(true);
    expect(extractSqlTargets('CALL do_stuff()').procCall).toBe(true);
    expect(extractSqlTargets("EXEC sp_executesql N'SELECT 1'").procCall).toBe(true);
    expect(extractSqlTargets('SELECT * FROM t').remoteAccess).toBe(false);
  });

  it('head 识别（含前导括号与注释）', () => {
    expect(extractSqlTargets('SELECT 1').head).toBe('select');
    expect(extractSqlTargets('-- c\nSHOW DATABASES').head).toBe('show');
    expect(extractSqlTargets('(SELECT 1)').head).toBe('select');
  });

  it('子查询内部目标照常提取', () => {
    expect(extractSqlTargets('SELECT * FROM (SELECT * FROM inner_t) x').tables).toEqual(['inner_t']);
    expect(extractSqlTargets('SELECT (SELECT max(v) FROM m) FROM outer_t').tables).toEqual(['m', 'outer_t']);
  });
});

describe('statementScopeViolation', () => {
  const s = scoped({
    tables: { db1: ['users', 'orders'] },
    dateRules: [{ database: 'db1', table: 'orders', column: 'created_at', days: 7 }],
    sampleRules: [{ database: 'db1', table: 'logs' }],
  });

  it('未配置（全部数据）恒放行', () => {
    expect(statementScopeViolation('mysql', undefined, 'SELECT * FROM secret', undefined, undefined)).toBeUndefined();
  });

  it('路由库不在白名单即拒（含缺省库无法定位 fail-closed）', () => {
    expect(statementScopeViolation('mysql', s, 'SELECT 1', 'hidden', 'db1')).toMatch(/不在当前项目数据范围内/);
    expect(statementScopeViolation('mysql', s, 'SELECT 1', undefined, undefined)).toMatch(/未配置默认库/);
  });

  it('mysql：1 段表在路由库；2 段显式库', () => {
    // 范围内 cap 表（无行级规则）：自由读取（SELECT/WITH）不可用——读取走数据浏览（≤50 行）
    const capRead = statementScopeViolation('mysql', s, 'SELECT * FROM users', 'db1', 'db1');
    expect(capRead).toMatch(/数据浏览/);
    expect(capRead).toContain('users');
    const v = statementScopeViolation('mysql', s, 'SELECT * FROM hidden', 'db1', 'db1');
    expect(v).toMatch(/不在当前项目数据范围内/);
    expect(v).toContain('hidden');
    expect(statementScopeViolation('mysql', s, 'SELECT * FROM db1.users', undefined, 'db1')).toMatch(/数据浏览/);
    // orders 是锁规则表（日期窗口）：白名单内但自由 SQL 仍拒绝
    expect(statementScopeViolation('mysql', s, 'SELECT * FROM db1.orders', undefined, 'db1')).toMatch(/日期\/抽样规则/);
    expect(statementScopeViolation('mysql', s, 'SELECT * FROM other.t', undefined, 'db1')).toContain('other.t');
    // cap 表写入不读取行：放行（网格行内编辑与控制台写入依赖此通道）
    expect(statementScopeViolation('mysql', s, 'INSERT INTO users (a) VALUES (1)', 'db1', 'db1')).toBeUndefined();
    expect(statementScopeViolation('mysql', s, 'UPDATE users SET a = 1 WHERE id = 1', 'db1', 'db1')).toBeUndefined();
    expect(statementScopeViolation('mysql', s, 'DELETE FROM users WHERE id = 1', 'db1', 'db1')).toBeUndefined();
  });

  it('pg：schema.table 表在路由库（schema 段不误判为库）', () => {
    const pg: DataScope = { level: 'scoped', databases: ['mydb'], tables: { mydb: ['public_users'] } };
    expect(statementScopeViolation('postgresql', pg, 'SELECT * FROM public.public_users', 'mydb.public', 'mydb')).toMatch(/数据浏览/);
    expect(statementScopeViolation('postgresql', pg, 'UPDATE public.public_users SET a = 1 WHERE id = 1', 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pg, 'SELECT * FROM public.hidden', 'mydb.public', 'mydb')).toContain('hidden');
  });

  it('sqlserver：schema.table 表在路由库；3 段首段才是库', () => {
    const ss: DataScope = { level: 'scoped', databases: ['db1'], tables: { db1: ['dbo_users'] } };
    expect(statementScopeViolation('sqlserver', ss, 'SELECT * FROM [dbo].[dbo_users]', undefined, 'db1')).toMatch(/数据浏览/);
    expect(statementScopeViolation('sqlserver', ss, 'SELECT * FROM db1.dbo.dbo_users', undefined, 'db1')).toMatch(/数据浏览/);
    expect(statementScopeViolation('sqlserver', ss, 'SELECT * FROM db1.dbo.hidden', undefined, 'db1')).toContain('hidden');
  });

  it('oracle：owner.table 按 owner 白名单判', () => {
    const ora: DataScope = { level: 'scoped', databases: ['SCOTT'] };
    expect(statementScopeViolation('oracle', ora, 'SELECT * FROM SCOTT.emp', undefined, 'SCOTT')).toMatch(/数据浏览/);
    expect(statementScopeViolation('oracle', ora, 'UPDATE SCOTT.emp SET a = 1 WHERE id = 1', undefined, 'SCOTT')).toBeUndefined();
    expect(statementScopeViolation('oracle', ora, 'SELECT * FROM SYS.user$', undefined, 'SCOTT')).toContain('SYS.user$');
  });

  it('SHOW/DESC 结构直查、远端通道、存储过程 fail-closed', () => {
    expect(statementScopeViolation('mysql', s, 'SHOW DATABASES', 'db1', 'db1')).toMatch(/结构直查/);
    expect(statementScopeViolation('mysql', s, 'DESC hidden', 'db1', 'db1')).toMatch(/结构直查/);
    expect(statementScopeViolation('sqlserver', s, "SELECT * FROM OPENQUERY(ls, 'select * from secret')", 'db1', 'db1')).toMatch(/外部数据源/);
    expect(statementScopeViolation('mysql', s, 'CALL do_stuff()', 'db1', 'db1')).toMatch(/存储过程/);
  });

  it('CTE 引用不误拒（同名遮蔽语义）', () => {
    expect(statementScopeViolation('mysql', s, 'WITH users AS (SELECT 1 AS id) SELECT * FROM users', 'db1', 'db1')).toBeUndefined();
  });

  it('锁定表自由 SQL 一律拒绝（日期/抽样表 fail-closed）', () => {
    expect(statementScopeViolation('mysql', s, 'SELECT COUNT(*) FROM orders', 'db1', 'db1')).toContain('orders');
    expect(statementScopeViolation('mysql', s, 'SELECT * FROM logs', 'db1', 'db1')).toContain('logs');
    expect(statementScopeViolation('mysql', s, 'INSERT INTO orders SELECT * FROM users', 'db1', 'db1')).toContain('orders');
  });

  it('写语句目标同样受限（INSERT INTO t SELECT FROM s）', () => {
    expect(statementScopeViolation('mysql', s, 'INSERT INTO users SELECT * FROM secret', 'db1', 'db1')).toContain('secret');
    expect(statementScopeViolation('mysql', s, 'INSERT INTO users (a) SELECT a FROM orders', 'db1', 'db1')).toContain('orders');
  });

  it('Mongo：范围集合读取走浏览（cap）或拒绝（规则）；写命令放行；聚合/枚举/管理命令 fail-closed', () => {
    const m: DataScope = { level: 'scoped', databases: ['shop'], tables: { shop: ['users'] } };
    // cap 集合读取命令（find 带 limit/skip 可整表枚举）→ 引导数据浏览
    expect(statementScopeViolation('mongodb', m, '{"find":"users","filter":{}}', 'shop', 'shop')).toMatch(/数据浏览/);
    expect(statementScopeViolation('mongodb', m, '{"find":"users","filter":{},"limit":0,"skip":100}', 'shop', 'shop')).toMatch(/数据浏览/);
    expect(statementScopeViolation('mongodb', m, '{"count":"users"}', 'shop', 'shop')).toMatch(/数据浏览/);
    // 写命令（网格行内编辑走 updateOne）放行
    expect(statementScopeViolation('mongodb', m, '{"updateOne":"users","filter":{"_id":1},"update":{"$set":{"a":1}}}', 'shop', 'shop')).toBeUndefined();
    expect(statementScopeViolation('mongodb', m, '{"find":"secret"}', 'shop', 'shop')).toContain('shop.secret');
    expect(statementScopeViolation('mongodb', m, '{"aggregate":"users","pipeline":[]}', 'shop', 'shop')).toMatch(/fail-closed/);
    expect(statementScopeViolation('mongodb', m, '{"listCollections":1}', 'shop', 'shop')).toMatch(/fail-closed/);
    expect(statementScopeViolation('mongodb', m, 'not json', 'shop', 'shop')).toMatch(/JSON/);
  });

  it('Redis：scoped 配置层拦截外的运行时防御', () => {
    expect(statementScopeViolation('redis', s, 'GET key', undefined, undefined)).toMatch(/Redis/);
  });
});
