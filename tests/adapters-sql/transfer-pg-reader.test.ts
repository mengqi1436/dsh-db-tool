/**
 * pg 传输读端单元格保真与写端 replace 冲突子句（离线 fake pool，不连服务器）。
 * 覆盖：
 *  - readBatch 日期列墙钟文本原样流转（传输池类型解析覆盖后不经 JS Date 通道）；
 *  - json/数组列对象 → JSON 字符串（交叉写端绑定不再失败）；
 *  - replace 模式全主键表 → ON CONFLICT DO NOTHING（空 updaters 的 DO UPDATE 是语法错误）。
 */
import { describe, expect, it } from 'vitest';
import { createPgTransferReader, createPgTransferWriter } from '../../lib/adapters/transfer/kinds/pg.js';
import type { PgLikePool } from '../../lib/adapters/sql-shared/pg-like.js';
import type { TransferTable } from '../../lib/adapters/transfer/model.js';

/** describe 元数据应答 + 数据行可注入的记录型池 */
function fakePool(dataRows: Record<string, unknown>[]) {
  const queries: string[] = [];
  const pool = {
    on: () => pool,
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes('information_schema.columns')) {
        return {
          rows: [
            { column_name: 'd', data_type: 'date', udt_name: 'date', is_nullable: 'YES', column_default: null, character_maximum_length: null, numeric_precision: null, numeric_scale: null },
            { column_name: 'j', data_type: 'jsonb', udt_name: 'jsonb', is_nullable: 'YES', column_default: null, character_maximum_length: null, numeric_precision: null, numeric_scale: null },
            { column_name: 'arr', data_type: 'ARRAY', udt_name: '_text', is_nullable: 'YES', column_default: null, character_maximum_length: null, numeric_precision: null, numeric_scale: null },
          ],
          rowCount: 3,
        };
      }
      if (sql.includes('PRIMARY KEY') || sql.includes('attidentity') || sql.includes('pg_description')) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: dataRows, rowCount: dataRows.length };
    },
    connect: async () => {
      throw new Error('读端路径不应取连接');
    },
    end: async () => {},
  } as unknown as PgLikePool & { query: (sql: string) => Promise<{ rows: Record<string, unknown>[]; rowCount: number }> };
  return { pool, queries };
}

describe('pg 读端单元格保真（离线）', () => {
  it('date 列墙钟文本原样、json/数组列 JSON 字符串化（ARRAY 列归 json）', async () => {
    const { pool, queries } = fakePool([{ d: '2024-01-01', j: { a: 1 }, arr: ['x', 'y'] }]);
    const r = createPgTransferReader('postgresql', pool, 's1');
    const rows = await r.readBatch('t1', { mode: 'offset', offset: 0 }, 10);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(['2024-01-01', '{"a":1}', '["x","y"]']);
    const sel = queries.at(-1)!;
    expect(sel).toContain('FROM "s1"."t1"');
    await r.close();
  });

  it('describe：ARRAY 列（udt_name 前缀 _）归 json', async () => {
    const { pool } = fakePool([]);
    const r = createPgTransferReader('gaussdb', pool, 's1');
    const t = await r.describe('t1');
    expect(t.columns.map((c) => c.midType)).toEqual(['date', 'json', 'json']);
    expect(t.columns[2]!.sourceType).toBe('ARRAY');
    await r.close();
  });
});

describe('pg 写端 replace 冲突子句（离线）', () => {
  it('全主键表：DO NOTHING（无列可更新，DO UPDATE SET 空集合是语法错误）', async () => {
    const executed: string[] = [];
    const client = {
      query: async (sql: string) => {
        executed.push(sql);
        return { rows: [], rowCount: 0 };
      },
      release: () => {},
    };
    const pool = {
      on: () => pool,
      query: async () => ({ rows: [], rowCount: 0 }),
      connect: async () => client,
      end: async () => {},
    } as unknown as PgLikePool;
    const w = createPgTransferWriter('postgresql', pool, 's1', 'replace');
    const t: TransferTable = {
      name: 't_pk',
      columns: [{ name: 'a', midType: 'int', nullable: false, primaryKey: true }],
    };
    const written = await w.writeBatch(t, [[1]]);
    expect(written).toBe(0);
    const insert = executed.find((s) => s.includes('INSERT INTO'))!;
    expect(insert).toContain('ON CONFLICT ("a") DO NOTHING');
    expect(insert).not.toContain('DO UPDATE');
    await w.close();
  });

  it('带非主键列：维持 DO UPDATE SET 原契约', async () => {
    const executed: string[] = [];
    const client = {
      query: async (sql: string) => {
        executed.push(sql);
        return { rows: [], rowCount: 1 };
      },
      release: () => {},
    };
    const pool = {
      on: () => pool,
      query: async () => ({ rows: [], rowCount: 0 }),
      connect: async () => client,
      end: async () => {},
    } as unknown as PgLikePool;
    const w = createPgTransferWriter('postgresql', pool, 's1', 'replace');
    const t: TransferTable = {
      name: 't_pk2',
      columns: [
        { name: 'a', midType: 'int', nullable: false, primaryKey: true },
        { name: 'v', midType: 'string', nullable: true, primaryKey: false },
      ],
    };
    await w.writeBatch(t, [[1, 'x']]);
    const insert = executed.find((s) => s.includes('INSERT INTO'))!;
    expect(insert).toContain('ON CONFLICT ("a") DO UPDATE SET "v" = EXCLUDED."v"');
    await w.close();
  });
});
