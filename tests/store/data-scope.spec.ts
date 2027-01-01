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
  schemaFromLocator,
  scopeAllowsTable,
  statementScopeViolation,
  tableDataMode,
  tableLockKind,
  tableLockMark,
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

  it('scoped 完整配置归一（trim + 去重 + 存量 string 表形态）', () => {
    const s = normalizeDataScope({
      level: 'scoped',
      databases: ['db1', 'db1 ', 'db2'],
      tables: { db1: ['users', 'users', 'orders'] },
      dateRules: [{ database: 'db1', table: 'orders', column: 'created_at', days: 30 }],
    });
    expect(s.databases).toEqual(['db1', 'db2']);
    expect(s.tables).toEqual({ db1: [{ name: 'users' }, { name: 'orders' }] });
    expect(s.dateRules).toHaveLength(1);
  });

  it('非法 level / 缺 databases 报错', () => {
    expect(() => normalizeDataScope({ level: 'nope' })).toThrow(/level/);
    expect(() => normalizeDataScope({ level: 'scoped' })).toThrow(/databases/);
    expect(() => normalizeDataScope(null)).toThrow();
    expect(() => normalizeDataScope('x')).toThrow();
  });

  it('库/模式/表三级模式归一：显式 mode 保留、非法值报错', () => {
    const s = normalizeDataScope({
      level: 'scoped',
      databases: ['db1'],
      databaseModes: { db1: 'full' },
      schemaModes: { 'db1.public': 'full', 'db1.sales': 'partial' },
      tables: {
        db1: [{ name: 'users', mode: 'full' }, 'orders', { name: 'logs', mode: 'partial' }],
        'db1.public': [{ name: 'audit', mode: 'partial' }],
      },
    });
    expect(s.databaseModes).toEqual({ db1: 'full' });
    expect(s.schemaModes).toEqual({ 'db1.public': 'full', 'db1.sales': 'partial' });
    expect(s.tables).toEqual({
      db1: [{ name: 'users', mode: 'full' }, { name: 'orders' }, { name: 'logs', mode: 'partial' }],
      'db1.public': [{ name: 'audit', mode: 'partial' }],
    });
  });

  it('databaseModes / schemaModes 键越权或形态非法报错', () => {
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], databaseModes: { other: 'full' } })).toThrow(/未授权库/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], databaseModes: { db1: 'wat' } })).toThrow(/full 或 partial/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], schemaModes: { db1: 'full' } })).toThrow(/db\.schema/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], schemaModes: { 'other.public': 'full' } })).toThrow(/未授权库/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { '.public': ['t'] } })).toThrow(/db\.schema/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { 'db1.': ['t'] } })).toThrow(/db\.schema/);
    // 空 schemaModes / 空 databaseModes 不落字段
    expect(normalizeDataScope({ level: 'scoped', databases: ['db1'], databaseModes: {}, schemaModes: {} }).databaseModes).toBeUndefined();
  });

  it('schemaCapable=false：三层 kind 之外的连接拒绝 schema 键与 schemaModes', () => {
    const base = { level: 'scoped' as const, databases: ['db1'] };
    expect(() => normalizeDataScope({ ...base, tables: { 'db1.public': ['t'] } }, false)).toThrow(/schema/);
    expect(() => normalizeDataScope({ ...base, schemaModes: { 'db1.public': 'full' } }, false)).toThrow(/schema 层/);
    // kind 未知（undefined）不检查；capable=true 放行
    expect(() => normalizeDataScope({ ...base, tables: { 'db1.public': ['t'] } })).not.toThrow();
    expect(() => normalizeDataScope({ ...base, tables: { 'db1.public': ['t'] } }, true)).not.toThrow();
  });

  it('tables 引用未授权库 / 空数组 / 非法条目报错', () => {
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { other: ['t'] } })).toThrow(/未授权库/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { db1: [] } })).toThrow(/空数组/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { db1: [{ mode: 'full' }] } })).toThrow(/name/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { db1: [{ name: 't', mode: 'x' }] } })).toThrow(/full 或 partial/);
    expect(() => normalizeDataScope({ level: 'scoped', databases: ['db1'], tables: { db1: [42] } })).toThrow(/name/);
  });

  it('规则目标必须在范围内 + 同表互斥重复拒绝 + 与显式 full 矛盾拒绝', () => {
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
    // 规则表与显式 full 矛盾（库键与 schema 键均检查）
    expect(() => normalizeDataScope({
      ...base,
      tables: { db1: [{ name: 't', mode: 'full' }] },
      dateRules: [{ database: 'db1', table: 't', column: 'c', days: 1 }],
    })).toThrow(/矛盾/);
    expect(() => normalizeDataScope({
      ...base,
      tables: { 'db1.public': [{ name: 't', mode: 'full' }] },
      sampleRules: [{ database: 'db1', table: 't' }],
    })).toThrow(/矛盾/);
    // 库级 full + 表级规则：合法（规则表恒 partial，跨级细化不报错）
    expect(() => normalizeDataScope({
      ...base,
      databaseModes: { db1: 'full' },
      dateRules: [{ database: 'db1', table: 't', column: 'c', days: 1 }],
    })).not.toThrow();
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

describe('dbNameFromLocator / schemaFromLocator', () => {
  it('pg/gaussdb 拆 db.schema；schema-only 回退默认库', () => {
    expect(dbNameFromLocator('postgresql', 'mydb.public', undefined)).toBe('mydb');
    expect(dbNameFromLocator('postgresql', 'public', 'mydb')).toBe('mydb');
    expect(dbNameFromLocator('postgresql', undefined, 'mydb')).toBe('mydb');
    expect(dbNameFromLocator('postgresql', undefined, undefined)).toBeUndefined();
    expect(schemaFromLocator('postgresql', 'mydb.public')).toBe('public');
    expect(schemaFromLocator('postgresql', 'sales')).toBe('sales');
    expect(schemaFromLocator('postgresql', undefined)).toBeUndefined();
  });

  it('sqlserver 定位串与 pg 同形按首个点拆库；两层 kind 无 schema 维度', () => {
    expect(dbNameFromLocator('sqlserver', 'mydb.dbo', undefined)).toBe('mydb');
    expect(dbNameFromLocator('sqlserver', 'mydb', 'other')).toBe('mydb');
    expect(dbNameFromLocator('sqlserver', undefined, undefined)).toBeUndefined();
    expect(schemaFromLocator('sqlserver', 'mydb.dbo')).toBe('dbo');
    expect(schemaFromLocator('mysql', 'other')).toBeUndefined();
    expect(schemaFromLocator('oracle', 'SCOTT')).toBeUndefined();
    expect(schemaFromLocator('mongodb', 'shop')).toBeUndefined();
  });

  it('mysql/oracle：入参即库/owner；缺省回退；sqlite 缺省恒为 main（单库硬编码契约）', () => {
    expect(dbNameFromLocator('mysql', 'other', 'mydb')).toBe('other');
    expect(dbNameFromLocator('mysql', undefined, 'mydb')).toBe('mydb');
    expect(dbNameFromLocator('oracle', 'SCOTT', undefined)).toBe('SCOTT');
    expect(dbNameFromLocator('sqlite', undefined, undefined)).toBe('main');
    expect(dbNameFromLocator('sqlite', undefined, 'whatever')).toBe('whatever');
  });
});

describe('scopeAllowsTable / tableDataMode / tableLockMark', () => {
  it('未配置（全部数据）恒允许', () => {
    expect(scopeAllowsTable(undefined, undefined, undefined, 'anything')).toBe(true);
    expect(tableLockKind(undefined, 'db1', 't')).toBeUndefined();
    expect(tableDataMode(undefined, 'db1', undefined, 't')).toBe('full');
    expect(tableLockMark(undefined, 'db1', undefined, 't')).toBeUndefined();
  });

  it('表白名单缺省=整库可见；配置后按列（两层 kind，schema 传 undefined）', () => {
    const s = scoped({ tables: { db1: [{ name: 'users' }] } });
    expect(scopeAllowsTable(s, 'db1', undefined, 'users')).toBe(true);
    expect(scopeAllowsTable(s, 'db1', undefined, 'orders')).toBe(false);
    expect(scopeAllowsTable(s, 'mydb', undefined, 'anything')).toBe(true); // mydb 无表清单=整库
  });

  it('schema 键 nearest-wins：schema 键优先于库键，未覆盖 schema 回退库键', () => {
    const s = scoped({
      tables: {
        db1: [{ name: 'shared' }],
        'db1.public': [{ name: 'users', mode: 'full' }, { name: 'orders' }],
        'db1.sales': [{ name: 'deals' }],
      },
    });
    // public 键生效：users/orders 可见，shared 不在 public 清单 → 隐藏
    expect(scopeAllowsTable(s, 'db1', 'public', 'users')).toBe(true);
    expect(scopeAllowsTable(s, 'db1', 'public', 'orders')).toBe(true);
    expect(scopeAllowsTable(s, 'db1', 'public', 'shared')).toBe(false);
    // sales 键生效；private 无专属键 → 回退库键
    expect(scopeAllowsTable(s, 'db1', 'sales', 'deals')).toBe(true);
    expect(scopeAllowsTable(s, 'db1', 'sales', 'users')).toBe(false);
    expect(scopeAllowsTable(s, 'db1', 'private', 'shared')).toBe(true);
    expect(scopeAllowsTable(s, 'db1', 'private', 'users')).toBe(false);
  });

  it('读取范围解析：表级 > schema 级 > 库级 > partial；规则表恒 partial', () => {
    const s = scoped({
      databaseModes: { db1: 'full', mydb: 'partial' },
      schemaModes: { 'db1.public': 'partial' },
      tables: {
        db1: [{ name: 'a' }, { name: 'b', mode: 'partial' }, { name: 'c', mode: 'full' }],
        'db1.sales': [{ name: 'd', mode: 'full' }, { name: 'e', mode: 'partial' }],
      },
      dateRules: [{ database: 'mydb', table: 'r', column: 'c', days: 7 }],
    });
    // 库级 full 兜底：db1 未列出的表继承 full；显式 partial 表级覆盖
    expect(tableDataMode(s, 'db1', undefined, 'zzz')).toBe('full');
    expect(tableDataMode(s, 'db1', undefined, 'b')).toBe('partial');
    expect(tableDataMode(s, 'db1', undefined, 'c')).toBe('full');
    // 库 full + schema partial：public 下未列出 → partial；sales 下表级 full 覆盖
    expect(tableDataMode(s, 'db1', 'public', 'qq')).toBe('partial');
    expect(tableDataMode(s, 'db1', 'sales', 'd')).toBe('full');
    expect(tableDataMode(s, 'db1', 'sales', 'e')).toBe('partial');
    // mydb 库级 partial；规则表恒 partial
    expect(tableDataMode(s, 'mydb', undefined, 'x')).toBe('partial');
    expect(tableDataMode(s, 'mydb', undefined, 'r')).toBe('partial');
    // 标记：full 表无 locked 标记；partial 规则表 date；无规则 partial 表 cap
    expect(tableLockMark(s, 'db1', undefined, 'c')).toBeUndefined();
    expect(tableLockMark(s, 'mydb', undefined, 'r')).toBe('date');
    expect(tableLockMark(s, 'mydb', undefined, 'x')).toBe('cap');
  });

  it('锁规则判定：抽样优先、无规则 undefined（schema 盲裸名匹配）', () => {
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
    expect(extractSqlTargets('CREATE SCHEMA mon AUTHORIZATION dbo')).toMatchObject({
      databases: [],
      schemas: ['mon'],
      tables: [],
    });
    expect(extractSqlTargets('CREATE SCHEMA [mon] AUTHORIZATION [dbo]').schemas).toEqual(['mon']);
    expect(extractSqlTargets('USE [app_db]; CREATE SCHEMA [mon] AUTHORIZATION [dbo]')).toMatchObject({
      databases: ['app_db'],
      schemas: ['mon'],
      tables: [],
    });
  });

  it('SCHEMA 目标提取：IF [NOT] EXISTS、AUTHORIZATION 与多名称 DROP', () => {
    // IF [NOT] EXISTS 是修饰，其后的名称仍是目标（此前被修饰词冲掉，schema 提取为空 = 绕过数据锁）
    expect(extractSqlTargets('CREATE SCHEMA IF NOT EXISTS mon')).toMatchObject({ schemas: ['mon'], databases: [], tables: [] });
    expect(extractSqlTargets('DROP SCHEMA IF EXISTS a, b CASCADE')).toMatchObject({ schemas: ['a', 'b'], databases: [], tables: [] });
    // PG/Oracle：CREATE SCHEMA AUTHORIZATION role —— schema 名即 AUTHORIZATION 后的名称，不是 AUTHORIZATION 自身
    expect(extractSqlTargets('CREATE SCHEMA AUTHORIZATION joe')).toMatchObject({ schemas: ['joe'], databases: [], tables: [] });
    expect(extractSqlTargets('CREATE SCHEMA IF NOT EXISTS AUTHORIZATION "joe"')).toMatchObject({ schemas: ['joe'], databases: [], tables: [] });
    // GRANT 的受权角色清单不误收为 schema
    expect(extractSqlTargets('GRANT USAGE ON SCHEMA public TO a, b')).toMatchObject({ schemas: ['public'], tables: [] });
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
    tables: { db1: [{ name: 'users' }, { name: 'orders' }, { name: 'open_t', mode: 'full' }] },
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
    // 范围内 partial 表（无行级规则）：自由读取（SELECT/WITH）不可用——读取走数据浏览（≤50 行）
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

  it('「全部数据」表：SELECT/WITH 读取放行；触及任一 partial/规则表仍拒绝', () => {
    // 单表 full 读取放开
    expect(statementScopeViolation('mysql', s, 'SELECT * FROM open_t', 'db1', 'db1')).toBeUndefined();
    expect(statementScopeViolation('mysql', s, 'SELECT COUNT(*) FROM open_t WHERE id > 1', 'db1', 'db1')).toBeUndefined();
    // full + partial 混合读取：partial 约束不可静态保证 → 拒绝
    expect(statementScopeViolation('mysql', s, 'SELECT * FROM open_t JOIN users ON open_t.id = users.id', 'db1', 'db1')).toMatch(/数据浏览/);
    // full + 规则表混合：规则表拒绝
    expect(statementScopeViolation('mysql', s, 'SELECT * FROM open_t, orders', 'db1', 'db1')).toMatch(/日期\/抽样规则/);
    // 子查询里的 partial 表同样拒绝
    expect(statementScopeViolation('mysql', s, 'SELECT * FROM open_t WHERE id IN (SELECT id FROM users)', 'db1', 'db1')).toMatch(/数据浏览/);
    // 库级 full 且未配表白名单：任何表继承 full
    const dbFull = scoped({ databaseModes: { db1: 'full' } });
    expect(statementScopeViolation('mysql', dbFull, 'SELECT * FROM anything', 'db1', 'db1')).toBeUndefined();
    // 库级 full + 表级 partial 覆盖仍拒绝（表级最优先；同键内其余表显式 full）
    const dbFullMix = scoped({
      databaseModes: { db1: 'full' },
      tables: { db1: [{ name: 'restricted', mode: 'partial' }, { name: 'anything', mode: 'full' }] },
    });
    expect(statementScopeViolation('mysql', dbFullMix, 'SELECT * FROM anything', 'db1', 'db1')).toBeUndefined();
    expect(statementScopeViolation('mysql', dbFullMix, 'SELECT * FROM restricted', 'db1', 'db1')).toMatch(/数据浏览/);
    // Mongo：库级 full 集合读取命令放行；表级 partial 覆盖仍走浏览
    const m: DataScope = { level: 'scoped', databases: ['shop'], databaseModes: { shop: 'full' } };
    expect(statementScopeViolation('mongodb', m, '{"find":"other","filter":{}}', 'shop', 'shop')).toBeUndefined();
    const mMix: DataScope = { level: 'scoped', databases: ['shop'], databaseModes: { shop: 'full' }, tables: { shop: [{ name: 'users', mode: 'partial' }] } };
    expect(statementScopeViolation('mongodb', mMix, '{"find":"users","filter":{}}', 'shop', 'shop')).toMatch(/数据浏览/);
  });

  it('pg：schema.table 按 schema 键判定；定位串提供路由 schema', () => {
    const pg: DataScope = { level: 'scoped', databases: ['mydb'], tables: { mydb: [{ name: 'public_users' }], 'mydb.public': [{ name: 'open_t', mode: 'full' }] } };
    // public.open_t 命中 schema 键（full）→ 读取放行
    expect(statementScopeViolation('postgresql', pg, 'SELECT * FROM public.open_t', 'mydb.public', 'mydb')).toBeUndefined();
    // public.public_users 不在 public schema 键（nearest-wins）→ 范围外
    expect(statementScopeViolation('postgresql', pg, 'SELECT * FROM public.public_users', 'mydb.public', 'mydb')).toContain('public_users');
    // 单段名按定位串 schema（public）归位 → open_t full 放行
    expect(statementScopeViolation('postgresql', pg, 'SELECT * FROM open_t', 'mydb.public', 'mydb')).toBeUndefined();
    // 裸名单段 + 缺省 schema（defaultSchemaFor = public）→ public 键命中 full；写入放行
    expect(statementScopeViolation('postgresql', pg, 'UPDATE open_t SET a = 1 WHERE id = 1', undefined, 'mydb', 'public')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pg, 'SELECT * FROM other.open_t', 'mydb.public', 'mydb')).toContain('other.open_t');
  });

  it('sqlserver：schema.table 表在路由库；3 段首段才是库；定位串拆库对齐适配器', () => {
    // 存量形态（仅库键）：schema 名不参与判定，dbo_users 在 db 键内可见
    const ss: DataScope = { level: 'scoped', databases: ['db1'], tables: { db1: [{ name: 'dbo_users' }] } };
    expect(statementScopeViolation('sqlserver', ss, 'SELECT * FROM [dbo].[dbo_users]', undefined, 'db1')).toMatch(/数据浏览/);
    expect(statementScopeViolation('sqlserver', ss, 'SELECT * FROM db1.dbo.dbo_users', undefined, 'db1')).toMatch(/数据浏览/);
    expect(statementScopeViolation('sqlserver', ss, 'SELECT * FROM db1.dbo.hidden', undefined, 'db1')).toContain('hidden');
    // 浏览定位串 "db1.dbo" 现在正确拆出库（此前整串当库名恒拒）；schema 键 nearest-wins
    const ssKey: DataScope = { level: 'scoped', databases: ['db1'], tables: { 'db1.dbo': [{ name: 'open_t', mode: 'full' }] } };
    expect(statementScopeViolation('sqlserver', ssKey, 'SELECT * FROM dbo.open_t', 'db1.dbo', 'db1')).toBeUndefined();
    expect(statementScopeViolation('sqlserver', ssKey, 'SELECT * FROM dbo.hidden', 'db1.dbo', 'db1')).toContain('hidden');
  });

  it('CREATE SCHEMA 不把 schema 名当成数据库名', () => {
    const ssFull: DataScope = { level: 'scoped', databases: ['app_db'], databaseModes: { app_db: 'full' } };
    expect(statementScopeViolation('sqlserver', ssFull, 'CREATE SCHEMA mon AUTHORIZATION dbo', 'app_db', 'app_db', 'dbo')).toBeUndefined();
    expect(statementScopeViolation('sqlserver', ssFull, 'USE [app_db]; CREATE SCHEMA [mon] AUTHORIZATION [dbo]', 'app_db', 'app_db', 'dbo')).toBeUndefined();
    const pgFull: DataScope = { level: 'scoped', databases: ['app_db'], databaseModes: { app_db: 'full' } };
    expect(statementScopeViolation('postgresql', pgFull, 'CREATE SCHEMA mon', undefined, 'app_db', 'public')).toBeUndefined();
    // 部分数据模式下 schema 操作仍收紧；显式 schema 级 full 才放行
    const ssPartial: DataScope = {
      level: 'scoped',
      databases: ['app_db'],
      tables: { 'app_db.dbo': [{ name: 'orders', mode: 'full' }] },
    };
    expect(statementScopeViolation('sqlserver', ssPartial, 'CREATE SCHEMA mon AUTHORIZATION dbo', 'app_db', 'app_db', 'dbo')).toContain('mon');
    const ssSchemaFull: DataScope = {
      level: 'scoped',
      databases: ['app_db'],
      schemaModes: { 'app_db.mon': 'full' },
    };
    expect(statementScopeViolation('sqlserver', ssSchemaFull, 'CREATE SCHEMA mon AUTHORIZATION dbo', 'app_db', 'app_db', 'dbo')).toBeUndefined();
    // MySQL/Oracle/DM：schema 即库/owner 维度，按库白名单判
    const my: DataScope = { level: 'scoped', databases: ['db1'], databaseModes: { db1: 'full' } };
    expect(statementScopeViolation('mysql', my, 'CREATE SCHEMA hidden', 'db1', 'db1')).toContain('hidden');
    expect(statementScopeViolation('mysql', my, 'CREATE SCHEMA db1', 'db1', 'db1')).toBeUndefined();
  });

  it('CREATE/DROP SCHEMA 的修饰词、AUTHORIZATION 与多名称形态按 schema 语义判定', () => {
    const pgFull: DataScope = { level: 'scoped', databases: ['app_db'], databaseModes: { app_db: 'full' } };
    const pgPartial: DataScope = { level: 'scoped', databases: ['app_db'] };
    // full 库放行（含 IF NOT EXISTS 与 AUTHORIZATION-only 形态）
    expect(statementScopeViolation('postgresql', pgFull, 'CREATE SCHEMA IF NOT EXISTS mon', undefined, 'app_db', 'public')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgFull, 'CREATE SCHEMA AUTHORIZATION joe', undefined, 'app_db', 'public')).toBeUndefined();
    expect(statementScopeViolation('gaussdb', pgFull, 'DROP SCHEMA IF EXISTS mon CASCADE', undefined, 'app_db', 'public')).toBeUndefined();
    // partial 库收紧：IF NOT EXISTS / AUTHORIZATION 形态不再是绕过通道
    expect(statementScopeViolation('postgresql', pgPartial, 'CREATE SCHEMA IF NOT EXISTS evil', undefined, 'app_db', 'public')).toContain('evil');
    expect(statementScopeViolation('postgresql', pgPartial, 'CREATE SCHEMA AUTHORIZATION joe', undefined, 'app_db', 'public')).toContain('joe');
    expect(statementScopeViolation('gaussdb', pgPartial, 'DROP SCHEMA IF EXISTS evil', undefined, 'app_db', 'public')).toContain('evil');
    // schema 级 full 只放行配置的 schema，多名称 DROP 的其余名称照查
    const pgSchemaFull: DataScope = { level: 'scoped', databases: ['app_db'], schemaModes: { 'app_db.mon': 'full' } };
    expect(statementScopeViolation('postgresql', pgSchemaFull, 'DROP SCHEMA mon, other CASCADE', undefined, 'app_db', 'public')).toContain('other');
    // MySQL：IF NOT EXISTS 仍按库白名单判
    const my: DataScope = { level: 'scoped', databases: ['db1'], databaseModes: { db1: 'full' } };
    expect(statementScopeViolation('mysql', my, 'CREATE SCHEMA IF NOT EXISTS hidden', 'db1', 'db1')).toContain('hidden');
    // Oracle：CREATE SCHEMA AUTHORIZATION owner —— owner 按库（owner）白名单判
    const ora: DataScope = { level: 'scoped', databases: ['SCOTT'] };
    expect(statementScopeViolation('oracle', ora, 'CREATE SCHEMA AUTHORIZATION SCOTT', undefined, 'SCOTT')).toBeUndefined();
    expect(statementScopeViolation('oracle', ora, 'CREATE SCHEMA AUTHORIZATION HIDDEN', undefined, 'SCOTT')).toContain('HIDDEN');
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
    // full 表不豁免远端通道/存储过程
    expect(statementScopeViolation('mysql', s, "SELECT * FROM OPENQUERY(ls, 'select * from open_t')", 'db1', 'db1')).toMatch(/外部数据源/);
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
    // full 目标写入放行；写通道（INSERT...SELECT）不区分源/目标角色，源表 partial 也放行
    // （既有契约：写语句不读取行，行级约束作用于读取路径；强隔离靠受限数据库账号兜底）
    expect(statementScopeViolation('mysql', s, 'INSERT INTO open_t (a) VALUES (1)', 'db1', 'db1')).toBeUndefined();
    expect(statementScopeViolation('mysql', s, 'INSERT INTO open_t SELECT * FROM users', 'db1', 'db1')).toBeUndefined();
  });

  it('Mongo：范围集合读取走浏览（cap）或拒绝（规则）；写命令放行；聚合/枚举/管理命令 fail-closed', () => {
    const m: DataScope = { level: 'scoped', databases: ['shop'], tables: { shop: [{ name: 'users' }] } };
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
