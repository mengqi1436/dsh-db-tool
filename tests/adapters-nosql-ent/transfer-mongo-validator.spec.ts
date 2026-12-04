/**
 * mongo 传输写端 $jsonSchema 校验器装载时序（离线 fake db，不连服务器）。
 * 覆盖：建集合不带验证器（装载不被抽样推断的强约束拦截）；装载完成后经 collMod
 * 应用（官方 validation 只作用于其后的写入），validationAction 'warn'；
 * 内部库（admin/config/local）与全主键集合不应用。
 */
import { describe, expect, it, vi } from 'vitest';
import * as MongoM from 'mongodb';
import { createMongoTransferWriter } from '../../lib/adapters/transfer/kinds/mongo.js';
import type { MongoRaw } from '../../lib/adapters/mongodb/index.js';
import type { TransferTable } from '../../lib/adapters/transfer/model.js';

function fakeRaw(databaseName: string): MongoRaw & {
  db: { createCollection: ReturnType<typeof vi.fn>; command: ReturnType<typeof vi.fn> };
} {
  const db = {
    databaseName,
    createCollection: vi.fn(async () => undefined),
    command: vi.fn(async () => ({})),
    collection: () => ({ bulkWrite: vi.fn(async () => ({ insertedCount: 0, upsertedCount: 0, modifiedCount: 0 })) }),
  };
  return {
    client: { close: async () => undefined },
    db: db as never,
    M: {
      ObjectId: MongoM.ObjectId,
      Long: MongoM.Long,
      Decimal128: MongoM.Decimal128,
      Binary: MongoM.Binary,
    },
  } as never;
}

const table: TransferTable = {
  name: 'c1',
  columns: [
    { name: '_id', midType: 'string', nullable: false, primaryKey: true },
    { name: 'v', midType: 'int', nullable: false, primaryKey: false },
  ],
};

describe('mongo 校验器装载时序（离线）', () => {
  it('建集合无验证器；afterLoad 经 collMod 应用 $jsonSchema（validationAction warn）', async () => {
    const raw = fakeRaw('app');
    const w = createMongoTransferWriter(raw, 'insert');
    await w.createTable(table);
    expect(raw.db.createCollection).toHaveBeenCalledWith('c1', {});
    expect(raw.db.command).not.toHaveBeenCalled();
    await w.afterLoad!(table);
    expect(raw.db.command).toHaveBeenCalledTimes(1);
    const cmd = raw.db.command.mock.calls[0]![0] as Record<string, unknown>;
    expect(cmd.collMod).toBe('c1');
    expect(cmd.validationLevel).toBe('strict');
    expect(cmd.validationAction).toBe('warn');
    const schema = (cmd.validator as { $jsonSchema: Record<string, unknown> }).$jsonSchema;
    expect(schema.bsonType).toBe('object');
    expect((schema.required as string[])).toEqual(['v']);
  });

  it('内部库（admin/config/local）不应用校验器；全主键集合（无 properties/required）同口径', async () => {
    for (const name of ['admin', 'config', 'local']) {
      const raw = fakeRaw(name);
      const w = createMongoTransferWriter(raw, 'insert');
      await w.createTable(table);
      await w.afterLoad!(table);
      expect(raw.db.command).not.toHaveBeenCalled();
    }
    const onlyPk = fakeRaw('app');
    const wpk = createMongoTransferWriter(onlyPk, 'insert');
    await wpk.createTable({ name: 'pk', columns: [{ name: '_id', midType: 'string', nullable: false, primaryKey: true }] });
    await wpk.afterLoad!({ name: 'pk', columns: [] });
    expect(onlyPk.db.command).not.toHaveBeenCalled();
  });
});
