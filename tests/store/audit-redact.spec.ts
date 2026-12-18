import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuditLog } from '../../lib/store/audit.js';
import { TransferLog } from '../../lib/store/transfer-history.js';
import { hashValue } from '../../lib/store/redact.js';
import { cleanupDir, makeTempHome } from './helpers.js';

const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

describe('AuditLog 脱敏', () => {
  let home: string;
  let dir: string;
  let log: AuditLog;

  beforeEach(() => {
    home = makeTempHome();
    dir = path.join(home, 'db-tool');
    fs.mkdirSync(dir, { recursive: true });
    log = new AuditLog(dir);
  });

  afterEach(() => cleanupDir(home));

  it('append 后 audit.jsonl 不含敏感原值，且含 statementHash/redacted', () => {
    const raw = "SELECT * FROM users WHERE phone = '13800138000' AND email = 'alice@example.com'";
    const entry = log.append({
      projectPathKey: '/p',
      connId: 'c1',
      action: 'query',
      statement: raw,
      danger: 'none',
      confirmed: false,
      ok: true,
    });
    expect(entry.statement).toBe('SELECT * FROM users WHERE phone = ? AND email = ?');
    expect(entry.statementHash).toBe(sha12(raw));
    expect(entry.redacted).toBe(true);
    const file = fs.readFileSync(path.join(dir, 'audit.jsonl'), 'utf8');
    expect(file).not.toContain('13800138000');
    expect(file).not.toContain('alice@example.com');
    const line = JSON.parse(file.trim()) as Record<string, unknown>;
    expect(line['statement']).toBe('SELECT * FROM users WHERE phone = ? AND email = ?');
    expect(line['statementHash']).toBe(sha12(raw));
    expect(line['redacted']).toBe(true);
  });

  it('error 落盘前脱敏，保留约束名与错误码形态', () => {
    const entry = log.append({
      projectPathKey: '/p',
      connId: 'c1',
      action: 'execute',
      statement: 'INSERT INTO users(email) VALUES ($1)',
      danger: 'warning',
      confirmed: true,
      ok: false,
      error: 'duplicate key value violates unique constraint "users_email_key" DETAIL: Key (email)=(alice@example.com) already exists.',
    });
    expect(entry.error).toContain('users_email_key');
    expect(entry.error).toContain('Key (email)=(***)');
    expect(entry.error).not.toContain('alice@example.com');
    const file = fs.readFileSync(path.join(dir, 'audit.jsonl'), 'utf8');
    expect(file).not.toContain('alice@example.com');
    expect(file).toContain('users_email_key');
    // 普通错误码形态保持不变
    const codeEntry = log.append({
      projectPathKey: '/p',
      connId: 'c1',
      action: 'execute',
      statement: 'DROP TABLE users',
      danger: 'danger',
      confirmed: false,
      ok: false,
      error: 'NEEDS_CONFIRMATION',
    });
    expect(codeEntry.error).toBe('NEEDS_CONFIRMATION');
  });

  it('兼容读取旧日志行（无 statementHash/redacted 等新增字段）', () => {
    const oldLine = JSON.stringify({
      ts: '2026-01-01T00:00:00.000Z',
      projectPathKey: '/p',
      connId: 'c1',
      action: 'query',
      statement: 'SELECT 1',
      danger: 'none',
      confirmed: false,
      ok: true,
    });
    fs.writeFileSync(path.join(dir, 'audit.jsonl'), oldLine + '\n', 'utf8');
    const before = log.tail(10);
    expect(before).toHaveLength(1);
    expect(before[0]?.statement).toBe('SELECT 1');
    expect(before[0]?.statementHash).toBeUndefined();
    log.append({
      projectPathKey: '/p',
      connId: 'c1',
      action: 'query',
      statement: 'SELECT 1',
      danger: 'none',
      confirmed: false,
      ok: true,
    });
    const after = log.tail(10);
    expect(after).toHaveLength(2);
    expect(after[0]?.statement).toBe('SELECT 1');
    expect(after[1]?.statementHash).toBe(sha12('SELECT 1'));
  });

  it('POSIX 下 audit.jsonl 权限为 0600', () => {
    log.append({
      projectPathKey: '/p', connId: 'c1', action: 'query', statement: 'SELECT 1',
      danger: 'none', confirmed: false, ok: true,
    });
    if (process.platform === 'win32') return;
    expect(fs.statSync(path.join(dir, 'audit.jsonl')).mode & 0o777).toBe(0o600);
  });
});

describe('TransferLog 脱敏', () => {
  let home: string;
  let dir: string;

  beforeEach(() => {
    home = makeTempHome();
    dir = path.join(home, 'db-tool');
  });

  afterEach(() => cleanupDir(home));

  it('failures.lastKey 改存 lastKeyHash，tables/failures 的 error 落盘前脱敏', () => {
    const log = new TransferLog(dir);
    const rawKey = 'alice@example.com';
    const mysqlErr = "Duplicate entry 'alice@example.com' for key 'users.email'";
    const entry = log.append({
      type: 'finish',
      taskId: 't1',
      projectPathKey: 'proj',
      statement: '数据传输 users',
      status: 'failed',
      tables: [{
        name: 'users',
        status: 'failed',
        rows: 0,
        totalRows: 1,
        shardsTotal: 1,
        shardsDone: 0,
        shardsFailed: 1,
        error: mysqlErr,
      }],
      failures: [{ table: 'users', shard: 0, error: mysqlErr, lastKey: rawKey }],
    });
    const failure = entry.failures?.[0];
    expect(failure).toBeDefined();
    expect(failure?.lastKeyHash).toBe(hashValue(rawKey));
    expect(failure).not.toHaveProperty('lastKey');
    expect(failure?.error).toContain('users.email');
    expect(failure?.error).not.toContain(rawKey);
    expect(entry.tables?.[0]?.error).toContain('users.email');
    expect(entry.tables?.[0]?.error).not.toContain(rawKey);
    const file = fs.readFileSync(path.join(dir, 'transfer-log.jsonl'), 'utf8');
    expect(file).not.toContain(rawKey);
    expect(file).toContain(hashValue(rawKey));
    expect(file).toContain('lastKeyHash');
    expect(file).not.toContain('"lastKey"');
  });

  it('已提供 lastKeyHash 时保留；旧日志 lastKey 字段仍可读取', () => {
    const log = new TransferLog(dir);
    const entry = log.append({
      type: 'finish',
      taskId: 't2',
      projectPathKey: 'proj',
      statement: '数据传输',
      failures: [{
        table: 't',
        shard: 0,
        error: 'Failing row contains (1, alice).',
        lastKeyHash: 'abc123def456',
      }],
    });
    expect(entry.failures?.[0]?.lastKeyHash).toBe('abc123def456');
    expect(entry.failures?.[0]?.error).toBe('Failing row contains (***).');
    // 模拟旧版日志行（含 lastKey 原文）仍能正常 tail 读取
    const oldLine = JSON.stringify({
      ts: '2026-01-01T00:00:00.000Z',
      type: 'finish',
      taskId: 't-old',
      projectPathKey: 'proj',
      statement: 'old',
      failures: [{ table: 't', shard: 0, error: 'old error', lastKey: 'old-key' }],
    });
    fs.appendFileSync(path.join(dir, 'transfer-log.jsonl'), oldLine + '\n', 'utf8');
    const old = log.tail(1)[0];
    expect(old?.failures?.[0]?.lastKey).toBe('old-key');
  });

  it('POSIX 下 transfer-log.jsonl 权限为 0600', () => {
    const log = new TransferLog(dir);
    log.append({ type: 'start', taskId: 't1', projectPathKey: 'proj', statement: 's' });
    if (process.platform === 'win32') return;
    expect(fs.statSync(path.join(dir, 'transfer-log.jsonl')).mode & 0o777).toBe(0o600);
  });
});
