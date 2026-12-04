/**
 * 数据传输类型映射矩阵离线测试（纯函数，不连服务器）。
 * 覆盖：各库声明类型 → midType 读向映射、midType → 目标列类型写向映射、绑定值转换。
 */
import { describe, expect, it, vi } from 'vitest';
import {
  mysqlTypeToMid,
  midToMysqlType,
  toMysqlBind,
  toMysqlDateTime,
} from '../../lib/adapters/transfer/kinds/mysql.js';
import { pgTypeToMid, midToPgType, toPgBind, pgMaterializeCell } from '../../lib/adapters/transfer/kinds/pg.js';
import {
  oraTypeToMid,
  midToOraType,
  toOraBind,
  toOraDateTime,
} from '../../lib/adapters/transfer/kinds/oralike.js';
import { createMongoTransferReader, cellToBson, toUtcParse } from '../../lib/adapters/transfer/kinds/mongo.js';
import * as MongoM from 'mongodb';
import type { MongoRaw } from '../../lib/adapters/mongodb/index.js';
import type { TransferColumn } from '../../lib/adapters/transfer/model.js';

const col = (over: Partial<TransferColumn>): TransferColumn => ({
  name: 'c',
  midType: 'string',
  nullable: true,
  primaryKey: false,
  ...over,
});

describe('mysql 类型映射', () => {
  it('COLUMN_TYPE → midType（读向）', () => {
    expect(mysqlTypeToMid('int')).toBe('int');
    expect(mysqlTypeToMid('int unsigned')).toBe('int');
    expect(mysqlTypeToMid('bigint(20)')).toBe('bigint');
    expect(mysqlTypeToMid('tinyint(1)')).toBe('int');
    expect(mysqlTypeToMid('decimal(10,2)')).toBe('decimal');
    expect(mysqlTypeToMid('double')).toBe('double');
    expect(mysqlTypeToMid('float')).toBe('float');
    expect(mysqlTypeToMid('varchar(255)')).toBe('string');
    expect(mysqlTypeToMid('longtext')).toBe('text');
    expect(mysqlTypeToMid('mediumblob')).toBe('bytes');
    expect(mysqlTypeToMid('json')).toBe('json');
    expect(mysqlTypeToMid('date')).toBe('date');
    expect(mysqlTypeToMid('time')).toBe('time');
    expect(mysqlTypeToMid('datetime')).toBe('datetime');
    expect(mysqlTypeToMid('timestamp')).toBe('timestamptz');
    expect(mysqlTypeToMid('bit(1)')).toBe('bytes');
    expect(mysqlTypeToMid("set('a','b')")).toBe('string');
  });

  it('midType → 目标列类型（写向）', () => {
    expect(midToMysqlType(col({ midType: 'int' }))).toBe('INT');
    expect(midToMysqlType(col({ midType: 'bigint' }))).toBe('BIGINT');
    expect(midToMysqlType(col({ midType: 'decimal', precision: 10, scale: 2 }))).toBe('DECIMAL(10,2)');
    expect(midToMysqlType(col({ midType: 'decimal' }))).toBe('DECIMAL(38,10)');
    expect(midToMysqlType(col({ midType: 'string', length: 100 }))).toBe('VARCHAR(100)');
    expect(midToMysqlType(col({ midType: 'string', length: 99999 }))).toBe('VARCHAR(16383)');
    expect(midToMysqlType(col({ midType: 'timestamptz' }))).toBe('TIMESTAMP');
  });

  it('绑定值转换：bigint→字符串、boolean→0/1、bytes→Buffer', () => {
    expect(toMysqlBind(9007199254740993n)).toBe('9007199254740993');
    expect(toMysqlBind(true)).toBe(1);
    expect(toMysqlBind(false)).toBe(0);
    expect(toMysqlBind(null)).toBeNull();
    expect(toMysqlBind(new Uint8Array([1, 2]))).toEqual(Buffer.from([1, 2]));
    expect(toMysqlBind('x')).toBe('x');
  });

  it('日期列绑定归一：ISO 带 Z → UTC 墙钟（MySQL 不接受 Z 后缀），非日期列/无列参数原样', () => {
    const dt = col({ midType: 'datetime' });
    const tz = col({ midType: 'timestamptz' });
    const d = col({ midType: 'date' });
    const s = col({ midType: 'string' });
    expect(toMysqlDateTime('2024-01-01T10:00:00.000Z')).toBe('2024-01-01 10:00:00');
    expect(toMysqlDateTime('2024-01-01 10:00:00')).toBe('2024-01-01 10:00:00'); // 墙钟原样
    expect(toMysqlDateTime('2024-01-01')).toBe('2024-01-01'); // 纯日期原样
    expect(toMysqlBind('2024-01-01T10:00:00.000Z', dt)).toBe('2024-01-01 10:00:00');
    expect(toMysqlBind('2024-01-01T10:00:00.000Z', tz)).toBe('2024-01-01 10:00:00');
    expect(toMysqlBind('2024-01-01T10:00:00.000Z', d)).toBe('2024-01-01 10:00:00');
    expect(toMysqlBind('2024-01-01T10:00:00.000Z', s)).toBe('2024-01-01T10:00:00.000Z'); // 非日期列不转换
    expect(toMysqlBind('2024-01-01T10:00:00.000Z')).toBe('2024-01-01T10:00:00.000Z'); // 无列参数不转换
  });
});

describe('pg 类型映射', () => {
  it('information_schema data_type → midType（读向）', () => {
    expect(pgTypeToMid('smallint')).toBe('int');
    expect(pgTypeToMid('integer')).toBe('int');
    expect(pgTypeToMid('bigint')).toBe('bigint');
    expect(pgTypeToMid('numeric')).toBe('decimal');
    expect(pgTypeToMid('real')).toBe('float');
    expect(pgTypeToMid('double precision')).toBe('double');
    expect(pgTypeToMid('boolean')).toBe('boolean');
    expect(pgTypeToMid('character varying')).toBe('string');
    expect(pgTypeToMid('text')).toBe('text');
    expect(pgTypeToMid('bytea')).toBe('bytes');
    expect(pgTypeToMid('json')).toBe('json');
    expect(pgTypeToMid('jsonb')).toBe('json');
    expect(pgTypeToMid('date')).toBe('date');
    expect(pgTypeToMid('time without time zone')).toBe('time');
    expect(pgTypeToMid('timestamp without time zone')).toBe('datetime');
    expect(pgTypeToMid('timestamp with time zone')).toBe('timestamptz');
    expect(pgTypeToMid('uuid')).toBe('string');
    // 数组列：information_schema data_type='ARRAY'（udt_name '_<元素>'），中间模型以 json 承载
    expect(pgTypeToMid('ARRAY')).toBe('json');
    expect(pgTypeToMid('text[]')).toBe('json');
  });

  it('pgMaterializeCell：对象/数组 JSON 字符串化（交叉写端不再绑对象），bytea/标量原样，Date→ISO', () => {
    expect(pgMaterializeCell({ a: 1 })).toBe('{"a":1}');
    expect(pgMaterializeCell(['a', 'b'])).toBe('["a","b"]');
    expect(pgMaterializeCell(null)).toBeNull();
    expect(pgMaterializeCell(undefined)).toBeNull();
    expect(pgMaterializeCell(new Uint8Array([1, 2]))).toEqual(new Uint8Array([1, 2]));
    expect(pgMaterializeCell('2024-01-01 10:00:00')).toBe('2024-01-01 10:00:00');
    expect(pgMaterializeCell(new Date(Date.UTC(2024, 0, 1, 10, 0, 0)))).toBe('2024-01-01T10:00:00.000Z');
  });

  it('midType → 目标列类型（写向）', () => {
    expect(midToPgType(col({ midType: 'int' }))).toBe('INTEGER');
    expect(midToPgType(col({ midType: 'bigint' }))).toBe('BIGINT');
    expect(midToPgType(col({ midType: 'decimal', precision: 10, scale: 2 }))).toBe('NUMERIC(10,2)');
    expect(midToPgType(col({ midType: 'double' }))).toBe('DOUBLE PRECISION');
    expect(midToPgType(col({ midType: 'bytes' }))).toBe('BYTEA');
    expect(midToPgType(col({ midType: 'datetime' }))).toBe('TIMESTAMP');
    expect(midToPgType(col({ midType: 'timestamptz' }))).toBe('TIMESTAMPTZ');
  });

  it('绑定值转换：bigint→字符串（pg 不接受 bigint 绑定）', () => {
    expect(toPgBind(123n)).toBe('123');
    expect(toPgBind(true)).toBe(true);
    expect(toPgBind(null)).toBeNull();
  });
});

describe('oracle/dm 类型映射', () => {
  it('DATA_TYPE → midType（读向，NUMBER 按 precision/scale 分档防窄列）', () => {
    expect(oraTypeToMid('NUMBER', 9, 0)).toBe('int');
    expect(oraTypeToMid('NUMBER', 18, 0)).toBe('bigint');
    expect(oraTypeToMid('NUMBER', 38, 0)).toBe('decimal');
    expect(oraTypeToMid('NUMBER', null, null)).toBe('decimal');
    expect(oraTypeToMid('NUMBER', 10, 2)).toBe('decimal');
    expect(oraTypeToMid('VARCHAR2', 100, null)).toBe('string');
    expect(oraTypeToMid('CLOB')).toBe('text');
    expect(oraTypeToMid('BLOB')).toBe('bytes');
    expect(oraTypeToMid('DATE')).toBe('datetime');
    expect(oraTypeToMid('TIMESTAMP')).toBe('datetime');
    expect(oraTypeToMid('TIMESTAMP WITH TIME ZONE')).toBe('timestamptz');
    expect(oraTypeToMid('TIMESTAMP WITH LOCAL TIME ZONE')).toBe('timestamptz');
    expect(oraTypeToMid('RAW')).toBe('bytes');
  });

  it('midType → 目标列类型（写向，oracle 无原生 TIME/BOOLEAN 的降级）', () => {
    expect(midToOraType(col({ midType: 'int' }), false)).toBe('NUMBER(10)');
    expect(midToOraType(col({ midType: 'bigint' }), false)).toBe('NUMBER(19)');
    expect(midToOraType(col({ midType: 'boolean' }), false)).toBe('NUMBER(1)');
    expect(midToOraType(col({ midType: 'boolean' }), true)).toBe('BIT');
    expect(midToOraType(col({ midType: 'time' }), false)).toBe('VARCHAR2(64)');
    expect(midToOraType(col({ midType: 'time' }), true)).toBe('TIME');
    expect(midToOraType(col({ midType: 'timestamptz' }), false)).toBe('TIMESTAMP WITH TIME ZONE');
    expect(midToOraType(col({ midType: 'string', length: 100 }), true)).toBe('VARCHAR2(100)');
  });

  it('绑定值转换：bigint→字符串、boolean→0/1', () => {
    expect(toOraBind(1n)).toBe('1');
    expect(toOraBind(true)).toBe(1);
    expect(toOraBind(null)).toBeNull();
  });

  it('日期列绑定归一：ISO 带 Z → UTC 墙钟（会话 NLS 格式对齐），非日期列原样', () => {
    const dt = col({ midType: 'datetime' });
    const s = col({ midType: 'string' });
    expect(toOraDateTime('2024-01-01T10:00:00.000Z')).toBe('2024-01-01 10:00:00');
    expect(toOraDateTime('2024-01-01 10:00:00')).toBe('2024-01-01 10:00:00');
    // 裸墙钟带分数秒（pg 原文文本 / mysql DATETIME(3,6) / sqlite TEXT 源）：
    // 会话 NLS_TIMESTAMP_FORMAT 无分数段，残留小数必 ORA-01830，一律剥离
    expect(toOraDateTime('2024-01-01 10:00:00.123456')).toBe('2024-01-01 10:00:00');
    expect(toOraDateTime('2024-01-01T10:00:00.123Z')).toBe('2024-01-01 10:00:00');
    expect(toOraBind('2024-01-01T10:00:00.000Z', dt)).toBe('2024-01-01 10:00:00');
    expect(toOraBind('2024-01-01T10:00:00.000Z', s)).toBe('2024-01-01T10:00:00.000Z');
    expect(toOraBind('2024-01-01T10:00:00.000Z')).toBe('2024-01-01T10:00:00.000Z');
  });
});

describe('mongo 值转换', () => {
  // date 分支不触碰 M：以最小 stub 满足类型即可
  const M = {} as unknown as Parameters<typeof cellToBson>[2];

  /** mongo reader 最小 stub：find() 返回全集合文档（同时实现 AsyncIterable / toArray），
   *  shardKey 必须巡检样本外类型 */
  function mongoRaw(docs: Record<string, unknown>[]): MongoRaw {
    const cursor = (n?: number): any => {
      const list = n === undefined ? docs : docs.slice(0, n);
      return {
        sort: () => cursor(n),
        skip: () => cursor(n),
        limit: (m: number) => cursor(m),
        toArray: async () => list,
        [Symbol.asyncIterator]: async function* () {
          for (const d of list) yield d;
        },
      };
    };
    const collection = {
      find: () => cursor(),
      countDocuments: async () => docs.length,
    };
    return {
      client: { close: async () => undefined },
      db: {
        collection: () => collection,
        listCollections: () => ({ toArray: async () => [{ name: 'c' }] }),
      } as never,
      M: {
        ObjectId: MongoM.ObjectId,
        Long: MongoM.Long,
        Decimal128: MongoM.Decimal128,
        Binary: MongoM.Binary,
      } as never,
    } as never;
  }

  it('无时区日期串按 UTC 解析（进程本地时区不再参与）', () => {
    expect(toUtcParse('2024-01-01 10:00:00')).toBe('2024-01-01T10:00:00Z');
    expect(toUtcParse('2024-01-01T10:00:00')).toBe('2024-01-01T10:00:00Z');
    expect(toUtcParse('2024-01-01')).toBe('2024-01-01T00:00:00Z');
    expect(toUtcParse('2024-01-01T10:00:00.000Z')).toBe('2024-01-01T10:00:00.000Z'); // 已带时区原样
    expect(toUtcParse('2024-01-01 10:00:00+08:00')).toBe('2024-01-01 10:00:00+08:00');
  });

  it('cellToBson：墙钟串产出同一时刻 Date（UTC 语义），非法值抛错', () => {
    const got = cellToBson('2024-01-01 10:00:00', 'datetime', M) as Date;
    expect(got.toISOString()).toBe('2024-01-01T10:00:00.000Z');
    expect(() => cellToBson('not-a-date', 'datetime', M)).toThrow(/非法日期值/);
  });

  it('shardKey：样本外混 _id 类型仍返回 null（全集合巡检，防区间漏行）', async () => {
    const oidDocs = Array.from({ length: 60 }, (_, i) => ({ _id: new MongoM.ObjectId(), v: i }));
    const mixed = [...oidDocs, { _id: 'string-id', v: 99 }];
    const r = createMongoTransferReader(mongoRaw(mixed));
    expect(await r.shardKey('c')).toBeNull();
    await r.close();
  });

  it('shardKey：单一 _id 类型（ObjectId）仍返回 string 分片键', async () => {
    const docs = Array.from({ length: 60 }, (_, i) => ({ _id: new MongoM.ObjectId(), v: i }));
    const r = createMongoTransferReader(mongoRaw(docs));
    expect(await r.shardKey('c')).toBe('string');
    await r.close();
  });

  it('describe：Decimal128 推 precision/scale；超出 38,10 显式失败', async () => {
    const ok = createMongoTransferReader(mongoRaw([{ _id: 'a', amount: MongoM.Decimal128.fromString('12345678901234567890.1234') }]));
    const t = await ok.describe('c');
    const c = t.columns.find((x) => x.name === 'amount')!;
    expect(c.midType).toBe('decimal');
    expect(c.precision).toBe(24);
    expect(c.scale).toBe(4);
    await ok.close();

    const bad = createMongoTransferReader(mongoRaw([{ _id: 'b', amount: MongoM.Decimal128.fromString('1.123456789012') }]));
    await expect(bad.describe('c')).rejects.toThrow(/scale/);
    await bad.close();
  });
});
