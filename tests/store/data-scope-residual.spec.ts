/**
 * data-scope.ts 残差防护单测：scoped 下写语句回读（RETURNING/OUTPUT）与会话状态/提权语句拒绝，
 * 以及不误伤普通 SELECT/DML、full 表与未 scoped 连接。
 */
import { describe, expect, it } from 'vitest';
import { statementScopeViolation, type DataScope } from '../../lib/store/data-scope.js';

const mysqlScope: DataScope = {
  level: 'scoped',
  databases: ['db1'],
  tables: { db1: [{ name: 'users' }, { name: 'open_t', mode: 'full' }, { name: 'orders' }, { name: 'logs' }] },
  dateRules: [{ database: 'db1', table: 'orders', column: 'created_at', days: 7 }],
  sampleRules: [{ database: 'db1', table: 'logs' }],
};

const pgScope: DataScope = {
  level: 'scoped',
  databases: ['mydb'],
  tables: { 'mydb.public': [{ name: 'users' }, { name: 'open_t', mode: 'full' }, { name: 'orders' }] },
  dateRules: [{ database: 'mydb', table: 'orders', column: 'created_at', days: 7 }],
};

const gaussScope: DataScope = {
  level: 'scoped',
  databases: ['mydb'],
  tables: { 'mydb.public': [{ name: 'users' }] },
};

const sqliteScope: DataScope = {
  level: 'scoped',
  databases: ['main'],
  tables: { main: [{ name: 'users' }, { name: 'open_t', mode: 'full' }] },
};

const sqlserverScope: DataScope = {
  level: 'scoped',
  databases: ['db1'],
  tables: { 'db1.dbo': [{ name: 'users' }, { name: 'open_t', mode: 'full' }, { name: 'orders' }] },
  dateRules: [{ database: 'db1', table: 'orders', column: 'created_at', days: 7 }],
};

const allScope: DataScope = { level: 'all', databases: [] };

describe('写语句回读：RETURNING（pg/gaussdb/sqlite）', () => {
  it('pg partial 表 UPDATE/DELETE/INSERT ... RETURNING 拒绝（含 RETURNING *）', () => {
    for (const sql of [
      "UPDATE users SET name = 'x' WHERE id = 1 RETURNING *",
      'DELETE FROM users WHERE id = 1 RETURNING id',
      "INSERT INTO users (id, name) VALUES (1, 'a') RETURNING *",
      "UPDATE public.users SET name = 'x' WHERE id = 1 RETURNING id, name",
    ]) {
      expect(statementScopeViolation('postgresql', pgScope, sql, 'mydb.public', 'mydb')).toMatch(/回读|RETURNING/);
    }
  });

  it('gaussdb / sqlite partial 表 RETURNING 同样拒绝', () => {
    expect(statementScopeViolation('gaussdb', gaussScope, 'UPDATE users SET a = 1 RETURNING *', 'mydb.public', 'mydb')).toMatch(/回读/);
    expect(statementScopeViolation('sqlite', sqliteScope, 'UPDATE users SET a = 1 RETURNING *', undefined, 'main')).toMatch(/回读/);
    expect(statementScopeViolation('sqlite', sqliteScope, 'DELETE FROM users WHERE id = 1 RETURNING id', undefined, 'main')).toMatch(/回读/);
  });
});

describe('写语句回读：SQL Server OUTPUT', () => {
  it('UPDATE/DELETE/INSERT ... OUTPUT inserted.*/deleted.* 拒绝', () => {
    for (const sql of [
      "UPDATE dbo.users SET name = 'x' OUTPUT inserted.* WHERE id = 1",
      'DELETE FROM dbo.users OUTPUT deleted.id WHERE id = 1',
      'INSERT INTO dbo.users (id) OUTPUT inserted.id VALUES (1)',
    ]) {
      expect(statementScopeViolation('sqlserver', sqlserverScope, sql, 'db1.dbo', 'db1')).toMatch(/回读|OUTPUT/);
    }
  });
});

describe('规则表 / full 表 / 未 scoped 边界', () => {
  it('规则表（日期/抽样）写语句带 RETURNING/OUTPUT 仍按规则拒绝', () => {
    expect(statementScopeViolation('postgresql', pgScope, "UPDATE orders SET status = 'x' WHERE id = 1 RETURNING *", 'mydb.public', 'mydb'))
      .toMatch(/日期\/抽样规则/);
    expect(statementScopeViolation('sqlserver', sqlserverScope, 'DELETE FROM dbo.orders OUTPUT deleted.id WHERE id = 1', 'db1.dbo', 'db1'))
      .toMatch(/日期\/抽样规则/);
  });

  it('full 表写语句带 RETURNING/OUTPUT 保持允许（整表读取已授权）', () => {
    expect(statementScopeViolation('postgresql', pgScope, 'UPDATE open_t SET a = 1 WHERE id = 1 RETURNING *', 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgScope, 'DELETE FROM open_t WHERE id = 1 RETURNING *', 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('sqlite', sqliteScope, 'UPDATE open_t SET a = 1 RETURNING *', undefined, 'main')).toBeUndefined();
    expect(statementScopeViolation('sqlserver', sqlserverScope, 'UPDATE dbo.open_t SET a = 1 OUTPUT inserted.* WHERE id = 1', 'db1.dbo', 'db1')).toBeUndefined();
  });

  it('未 scoped（undefined / all）不改行为', () => {
    expect(statementScopeViolation('postgresql', undefined, 'UPDATE users SET a = 1 RETURNING *', undefined, 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', allScope, 'UPDATE users SET a = 1 RETURNING *', undefined, 'mydb')).toBeUndefined();
    expect(statementScopeViolation('sqlserver', undefined, 'UPDATE dbo.users SET a = 1 OUTPUT inserted.*', undefined, 'db1')).toBeUndefined();
  });
});

describe('词法边界：字面量/注释/方言限制', () => {
  it('字符串字面量与注释中的 RETURNING/OUTPUT 不触发拒绝', () => {
    expect(statementScopeViolation('postgresql', pgScope, "UPDATE users SET note = 'RETURNING *' WHERE id = 1", 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgScope, 'UPDATE users SET a = 1 -- RETURNING *\n WHERE id = 1', 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgScope, 'UPDATE users SET a = 1 /* RETURNING * */ WHERE id = 1', 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('sqlserver', sqlserverScope, "UPDATE dbo.users SET note = 'OUTPUT inserted.*' WHERE id = 1", 'db1.dbo', 'db1')).toBeUndefined();
    expect(statementScopeViolation('sqlserver', sqlserverScope, 'UPDATE dbo.users SET a = 1 /* OUTPUT inserted.* */ WHERE id = 1', 'db1.dbo', 'db1')).toBeUndefined();
  });

  it('OUTPUT 仅 SQL Server 生效；RETURNING 仅支持方言生效', () => {
    // pg 中 output 作为普通列名不触发回读
    expect(statementScopeViolation('postgresql', pgScope, 'UPDATE users SET output = 1 WHERE id = 1', 'mydb.public', 'mydb')).toBeUndefined();
    // mysql 不支持 RETURNING：写语句原有放行语义不变
    expect(statementScopeViolation('mysql', mysqlScope, 'UPDATE users SET a = 1 RETURNING *', 'db1', 'db1')).toBeUndefined();
  });

  it('普通写语句（无回读子句）在 partial 表上保持放行', () => {
    expect(statementScopeViolation('postgresql', pgScope, "UPDATE users SET name = 'x' WHERE id = 1", 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgScope, 'DELETE FROM users WHERE id = 1', 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgScope, 'INSERT INTO users (id) VALUES (1)', 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('sqlserver', sqlserverScope, "UPDATE dbo.users SET name = 'x' WHERE id = 1", 'db1.dbo', 'db1')).toBeUndefined();
    expect(statementScopeViolation('sqlite', sqliteScope, 'DELETE FROM users WHERE id = 1', undefined, 'main')).toBeUndefined();
  });
});

describe('会话状态/提权语句：scoped 下 fail-closed', () => {
  it('pg：SET search_path / SET ROLE / SET SESSION AUTHORIZATION / RESET ROLE / RESET ALL / SET SCHEMA 拒绝', () => {
    for (const sql of [
      'SET search_path TO public',
      'SET ROLE admin',
      "SET SESSION AUTHORIZATION 'admin'",
      'RESET ROLE',
      'RESET ALL',
      'SET SCHEMA secret',
      'set search_path to public',
      '-- c\nSET ROLE admin',
      'SET statement_timeout = 0',
    ]) {
      expect(statementScopeViolation('postgresql', pgScope, sql, 'mydb.public', 'mydb')).toMatch(/会话状态|SET\/RESET|提权/);
    }
  });

  it('其它方言的会话状态语句同样拒绝', () => {
    expect(statementScopeViolation('mysql', mysqlScope, 'SET NAMES utf8mb4', 'db1', 'db1')).toMatch(/会话状态/);
    expect(statementScopeViolation('mysql', mysqlScope, 'SET @x = 1', 'db1', 'db1')).toMatch(/会话状态/);
    expect(statementScopeViolation('sqlserver', sqlserverScope, 'SET NOCOUNT ON', 'db1.dbo', 'db1')).toMatch(/会话状态/);
    expect(statementScopeViolation('oracle', { level: 'scoped', databases: ['SCOTT'] }, 'ALTER SESSION SET CURRENT_SCHEMA = SYS', undefined, 'SCOTT'))
      .toMatch(/会话状态/);
  });

  it('普通 SELECT/DML 不误伤（含列名/字面量含关键字）', () => {
    expect(statementScopeViolation('postgresql', pgScope, "UPDATE users SET search_path = 'x' WHERE id = 1", 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgScope, "UPDATE users SET role = 'admin' WHERE id = 1", 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgScope, "SELECT * FROM open_t WHERE note = 'SET ROLE admin'", 'mydb.public', 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', pgScope, 'SELECT * FROM open_t', 'mydb.public', 'mydb')).toBeUndefined();
  });

  it('未 scoped 时不改行为', () => {
    expect(statementScopeViolation('postgresql', undefined, 'SET search_path TO public', undefined, 'mydb')).toBeUndefined();
    expect(statementScopeViolation('postgresql', allScope, 'RESET ALL', undefined, 'mydb')).toBeUndefined();
  });
});
