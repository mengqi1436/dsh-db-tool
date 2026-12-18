import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  hashValue,
  redactError,
  redactFilters,
  redactSearchValue,
  redactStatement,
  redactText,
} from '../../lib/store/redact.js';

const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

describe('redactStatement', () => {
  it('替换单引号字符串（中文/双写转义/反斜杠转义），保留表名与结构', () => {
    const sql = "SELECT * FROM 用户 WHERE 姓名 = '张三' AND note = 'it''s secret' AND x = 'a\\'b'";
    const r = redactStatement(sql);
    expect(r.text).toBe('SELECT * FROM 用户 WHERE 姓名 = ? AND note = ? AND x = ?');
    expect(r.text).not.toContain('张三');
    expect(r.text).not.toContain('secret');
    expect(r.hash).toBe(sha12(sql));
    expect(r.truncated).toBe(false);
  });

  it('双引号按上下文：值位置脱敏，标识符/表名保留', () => {
    const sql = 'SELECT "id", "name" FROM "users" WHERE "name" = "alice"';
    const r = redactStatement(sql);
    expect(r.text).toBe('SELECT "id", "name" FROM "users" WHERE "name" = ?');
    expect(r.text).not.toContain('alice');
  });

  it('替换数字、0x 十六进制、X 前缀字面量与美元引号', () => {
    const sql = "INSERT INTO t VALUES (0xDEADBEEF, X'4142', 42, 99.5, 1e3, $$secret$$, $tag$also secret$tag$)";
    const r = redactStatement(sql);
    expect(r.text).toBe('INSERT INTO t VALUES (?, ?, ?, ?, ?, ?, ?)');
    expect(r.text).not.toContain('secret');
    expect(r.text).not.toContain('DEADBEEF');
    const where = redactStatement('SELECT col1 FROM table2 WHERE id = 12345 AND amount > 99.5 LIMIT 100');
    expect(where.text).toBe('SELECT col1 FROM table2 WHERE id = ? AND amount > ? LIMIT ?');
  });

  it('保留占位符与类型转换', () => {
    const sql = 'SELECT * FROM t WHERE a = $1 AND b = :name AND c = ? AND d = :2 AND ts > ?::date';
    expect(redactStatement(sql).text).toBe(sql);
  });

  it('保留注释结构并截断超长注释', () => {
    const longComment = 'x'.repeat(200);
    const sql = `SELECT /* ${longComment} */ 1 -- tail comment`;
    const r = redactStatement(sql);
    expect(r.text).toContain('/*');
    expect(r.text).toContain('…*/');
    expect(r.text).toContain('-- tail comment');
    expect(r.text).not.toContain('x'.repeat(100));
    expect(r.text).toContain('SELECT');
  });

  it('超长语句按 maxLen 截断并标记 truncated', () => {
    const sql = `SELECT ${'a'.repeat(300)} FROM t`;
    const r = redactStatement(sql, 64);
    expect(r.truncated).toBe(true);
    expect(r.text.endsWith('…')).toBe(true);
    expect(r.text.length).toBe(65);
    expect(r.hash).toBe(sha12(sql));
  });

  it('未闭合字符串/注释/美元引号走 fallback：首关键字 + hash + len，不泄露原文', () => {
    for (const sql of [
      "SELECT 'unterminated secret",
      'SELECT /* unterminated secret',
      'SELECT $tag$unterminated secret',
    ]) {
      const r = redactStatement(sql);
      expect(r.text).toContain('SELECT');
      expect(r.text).toContain(sha12(sql));
      expect(r.text).toContain(`len=${sql.length}`);
      expect(r.text).not.toContain('secret');
    }
  });

  it('非 SQL 审计描述原样保留（PREVIEW/SEARCH 等短描述）', () => {
    const desc = 'PREVIEW users SEARCH "alice" LIMIT 50';
    const r = redactStatement(desc);
    expect(r.text).toBe(desc);
    expect(r.hash).toBe(sha12(desc));
    expect(redactStatement('').text).toBe('');
  });
});

describe('redactSearchValue / redactFilters', () => {
  it('搜索值只返回 sha256 前 12 位与长度，不含原文', () => {
    const v = '13800138000';
    const out = redactSearchValue(v);
    expect(out).toBe(`search(sha256:${hashValue(v)},len=11)`);
    expect(out).not.toContain(v);
    expect(out).toMatch(/^search\(sha256:[0-9a-f]{12},len=11\)$/);
  });

  it('筛选条件保留 column/op/connector，value/value2 替换为 ***', () => {
    const out = redactFilters([
      { column: 'email', op: 'eq', value: 'alice@example.com', value2: 'raw2', connector: 'and' },
    ]);
    expect(out).toContain('"column":"email"');
    expect(out).toContain('"op":"eq"');
    expect(out).toContain('"connector":"and"');
    expect(out).toContain('"value":"***"');
    expect(out).toContain('"value2":"***"');
    expect(out).not.toContain('alice@example.com');
    expect(out).not.toContain('raw2');
  });

  it('筛选条件支持嵌套结构与字符串 JSON；未知字段不泄露值', () => {
    const nested = redactFilters({
      logic: 'or',
      conditions: [{ column: 'phone', op: 'like', value: '13800138000', extra: 'secret' }],
    });
    expect(nested).toContain('"logic":"or"');
    expect(nested).toContain('"column":"phone"');
    expect(nested).toContain('"value":"***"');
    expect(nested).not.toContain('13800138000');
    expect(nested).not.toContain('secret');
    expect(redactFilters(JSON.stringify([{ column: 'a', op: 'eq', value: 'x' }]))).not.toContain('"x"');
    expect(redactFilters(undefined)).toBe('');
  });
});

describe('redactError', () => {
  it('PostgreSQL Key (col)=(value) 与 Failing row contains 脱敏，保留约束名', () => {
    const pg = 'duplicate key value violates unique constraint "users_email_key" DETAIL: Key (email)=(alice@example.com) already exists.';
    const out = redactError(pg);
    expect(out).toContain('users_email_key');
    expect(out).toContain('Key (email)=(***)');
    expect(out).not.toContain('alice@example.com');
    const row = redactError('Failing row contains (1, alice, 13800138000).');
    expect(row).toContain('Failing row contains (***)');
    expect(row).not.toContain('alice');
    expect(row).not.toContain('13800138000');
  });

  it('MySQL Duplicate entry 脱敏，保留 key 名', () => {
    const out = redactError("Duplicate entry 'alice@example.com' for key 'users.email'");
    expect(out).toBe("Duplicate entry '***' for key 'users.email'");
  });

  it('SQL Server duplicate key value 脱敏，保留约束名与表名', () => {
    const msg = "Violation of UNIQUE KEY constraint 'UQ_users_email'. Cannot insert duplicate key in object 'dbo.users'. The duplicate key value is (alice@example.com).";
    const out = redactError(msg);
    expect(out).toContain('UQ_users_email');
    expect(out).toContain('dbo.users');
    expect(out).toContain('The duplicate key value is (***)');
    expect(out).not.toContain('alice@example.com');
  });

  it('Mongo dup key 脱敏，保留错误码/集合/索引名', () => {
    const msg = 'E11000 duplicate key error collection: app.users index: email_1 dup key: { email: "alice@example.com" }';
    const out = redactError(msg);
    expect(out).toContain('E11000');
    expect(out).toContain('app.users');
    expect(out).toContain('email_1');
    expect(out).toContain('dup key');
    expect(out).not.toContain('alice@example.com');
  });

  it('URL userinfo 密码、敏感参数、Bearer/JWT 脱敏', () => {
    const url = redactError('connect postgres://admin:TOPSECRET@db.local:5432/prod failed');
    expect(url).toContain('postgres://admin:***@db.local:5432/prod');
    expect(url).not.toContain('TOPSECRET');

    const kv = redactError('password=hunter2 passwd=p2 pwd=p3 token=t1 secret=s1 api_key=k1 access_token=at1 auth=a1 credential=c1');
    for (const raw of ['hunter2', 'p2', 'p3', 't1', 's1', 'k1', 'at1', 'a1', 'c1']) {
      expect(kv).not.toContain(raw);
    }
    expect(kv).toContain('password=***');
    expect(kv).toContain('api_key=***');

    const json = redactError('{"password":"secret123","token":"abc"}');
    expect(json).not.toContain('secret123');
    expect(json).not.toContain('"abc"');

    const bearer = redactError('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123');
    expect(bearer).toContain('Bearer ***');
    expect(bearer).not.toContain('eyJhbGciOiJIUzI1NiJ9');

    const jwt = redactError('token is eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123');
    expect(jwt).not.toContain('eyJhbGciOiJIUzI1NiJ9');
  });

  it('支持 Error 对象并截断 500 字符', () => {
    const out = redactError(new Error('x'.repeat(800)));
    expect(out.length).toBeLessThanOrEqual(500);
    expect(out.endsWith('…')).toBe(true);
    expect(redactError('plain error')).toBe('plain error');
    expect(redactError(undefined)).toBe('');
  });
});

describe('redactText', () => {
  it('脱敏手机号、邮箱、18 位身份证、16-19 位银行卡、Bearer/JWT 与 key=value', () => {
    const text = '联系人手机 13800138000，邮箱 alice@example.com，身份证 110101199003071234，银行卡 6222021234567890123，Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123，password=hunter2';
    const out = redactText(text);
    for (const raw of [
      '13800138000',
      'alice@example.com',
      '110101199003071234',
      '6222021234567890123',
      'eyJhbGciOiJIUzI1NiJ9',
      'hunter2',
    ]) {
      expect(out).not.toContain(raw);
    }
    expect(out).toContain('***');
    expect(out).toContain('联系人手机');
  });

  it('截断 512 字符且普通文本不变', () => {
    const long = redactText('y'.repeat(800));
    expect(long.length).toBeLessThanOrEqual(512);
    expect(long.endsWith('…')).toBe(true);
    expect(redactText('普通错误文本')).toBe('普通错误文本');
    expect(redactText('')).toBe('');
  });
});
