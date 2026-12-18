/**
 * MongoDB 适配器离线单测（mock client 注入，不真连）。
 * 覆盖：find clamp/默认排序、$where 拒绝、空 filter 拒绝、白名单、DANGEROUS_OPS、单元格规范化、ro 模式。
 */
import { describe, expect, it, vi } from 'vitest';
import { Binary, Decimal128, Long, ObjectId, Timestamp } from 'mongodb';
import {
  assertExplicitFilter,
  browseFilterDoc,
  buildUri,
  createMongoAdapter,
  DANGEROUS_OPS,
  normalizeMongoCell,
  READ_OPS,
} from '../../lib/adapters/mongodb/index.js';
import type { ResolvedConnection } from '../../lib/adapters/types.js';

const conn: ResolvedConnection = {
  meta: { id: 'm1', kind: 'mongodb', database: 'testdb' },
  url: 'mongodb://localhost:27017',
};

function makeClient(docs: Record<string, unknown>[] = []) {
  /** find 链式 mock（sort/skip/limit 可链可断言） */
  type FindChain = {
    sort: (s: unknown) => FindChain;
    skip: (n: number) => FindChain;
    limit: (n: number) => FindChain;
    toArray: () => Promise<Record<string, unknown>[]>;
  };
  const coll = {
    find: vi.fn((_f?: unknown, _o?: unknown): FindChain => {
      const chain = {} as FindChain;
      chain.sort = vi.fn(() => chain);
      chain.skip = vi.fn(() => chain);
      chain.limit = vi.fn(() => chain);
      chain.toArray = vi.fn(async () => docs);
      return chain;
    }),
    aggregate: vi.fn(() => ({
      limit: vi.fn(() => ({ toArray: vi.fn(async () => docs) })),
    })),
    countDocuments: vi.fn(async () => 7),
    estimatedDocumentCount: vi.fn(async () => 99),
    findOne: vi.fn(async () => docs[0] ?? null),
    distinct: vi.fn(async () => ['a', 'b']),
    indexes: vi.fn(async () => [{ name: '_id_', key: { _id: 1 } }]),
    insertOne: vi.fn(async () => ({ insertedId: 'x' })),
	insertMany: vi.fn(async (_docs?: unknown[]) => ({ insertedCount: 2 })),
	updateOne: vi.fn(async (_f?: unknown, _u?: unknown) => ({ matchedCount: 1, modifiedCount: 1 })),
    updateMany: vi.fn(async () => ({ matchedCount: 2, modifiedCount: 2 })),
    replaceOne: vi.fn(async () => ({ matchedCount: 1, modifiedCount: 0 })),
    deleteOne: vi.fn(async () => ({ deletedCount: 1 })),
    deleteMany: vi.fn(async () => ({ deletedCount: 5 })),
	createIndexes: vi.fn(async (_specs?: unknown) => ['a_1']),
    dropIndex: vi.fn(async () => undefined),
    rename: vi.fn(async () => undefined),
  };
  const dbObj = {
    collection: vi.fn(() => coll),
    listCollections: vi.fn(() => ({
      toArray: vi.fn(async () => [{ name: 'users', type: 'collection' }]),
    })),
    command: vi.fn(async (_cmd?: Record<string, unknown>): Promise<Record<string, unknown>> => ({ db: 'testdb', objects: 10 })),
  };
  const client = {
    connect: vi.fn(async () => undefined),
    db: vi.fn(() => dbObj),
  };
  return { client, dbObj, coll };
}

describe('testConnect（版本信息取 buildInfo，hello 响应无 version 字段）', () => {
  it('buildInfo.version → serverInfo 展示软件版本', async () => {
    const { client, dbObj } = makeClient();
    dbObj.command.mockResolvedValue({ version: '7.0.14' });
    const a = await createMongoAdapter(conn, { client });
    const r = await a.testConnect();
    expect(r.ok).toBe(true);
    expect(r.serverInfo).toBe('MongoDB 7.0.14');
    expect(dbObj.command).toHaveBeenCalledWith({ buildInfo: 1 });
  });
  it('buildInfo 权限不足等失败 → 回退 hello 仅判连通（不再读恒 undefined 的 hello.version）', async () => {
    const { client, dbObj } = makeClient();
    dbObj.command.mockRejectedValueOnce(new Error('command buildInfo requires auth'))
      .mockResolvedValueOnce({ isWritablePrimary: true, maxWireVersion: 21 });
    const a = await createMongoAdapter(conn, { client });
    const r = await a.testConnect();
    expect(r.ok).toBe(true);
    expect(r.serverInfo).toContain('版本信息不可读');
    expect(dbObj.command).toHaveBeenLastCalledWith({ hello: 1 });
  });
  it('hello 也失败 → ok:false（连通性判定不受兜底影响）', async () => {
    const { client, dbObj } = makeClient();
    dbObj.command.mockRejectedValue(new Error('connection refused'));
    const a = await createMongoAdapter(conn, { client });
    const r = await a.testConnect();
    expect(r.ok).toBe(false);
    expect(r.error).toContain('connection refused');
  });
});

describe('DANGEROUS_OPS 常量完备性', () => {
  it('含全部 11 项（含复数别名与 renameCollection）', () => {
    expect([...DANGEROUS_OPS].sort()).toEqual(
      ['createIndex', 'createIndexes', 'deleteMany', 'dropCollection', 'dropDatabase',
        'dropIndex', 'dropIndexes', 'renameCollection', 'replSetStepDown', 'shutdown', 'updateMany'].sort(),
    );
  });
  it('READ_OPS 导出且为 10 项只读白名单', () => {
    expect(READ_OPS.size).toBe(10);
    expect(READ_OPS.has('find')).toBe(true);
    expect(READ_OPS.has('aggregate')).toBe(true);
    expect(READ_OPS.has('insertOne')).toBe(false);
  });
});

describe('assertExplicitFilter（空 filter 防线）', () => {
  it('updateMany/deleteMany 空 filter 拒绝', () => {
    expect(() => assertExplicitFilter('updateMany', {})).toThrow('缺少显式 filter');
    expect(() => assertExplicitFilter('deleteMany', undefined)).toThrow('缺少显式 filter');
    expect(() => assertExplicitFilter('deleteMany', null)).toThrow('缺少显式 filter');
  });
  it('显式 filter 通过', () => {
    expect(() => assertExplicitFilter('updateMany', { status: 'old' })).not.toThrow();
    expect(() => assertExplicitFilter('deleteMany', { _id: { $exists: true } })).not.toThrow();
  });
});

describe('URL 模式库名解析', () => {
  it('URL path 指定库 → client.db 用该库名（不再恒为 test）', async () => {
    const { client } = makeClient();
    await createMongoAdapter(
      { meta: { id: 'm2', kind: 'mongodb' }, url: 'mongodb://user:pw@localhost:27017/mydb' },
      { client },
    );
    expect(client.db).toHaveBeenCalledWith('mydb');
  });

  it('URL 无 path → 兜底 test', async () => {
    const { client } = makeClient();
    await createMongoAdapter(
      { meta: { id: 'm3', kind: 'mongodb' }, url: 'mongodb://localhost:27017' },
      { client },
    );
    expect(client.db).toHaveBeenCalledWith('test');
  });

  it('mongodb+srv 形态同样从 path 取库名', async () => {
    const { client } = makeClient();
    await createMongoAdapter(
      { meta: { id: 'm4', kind: 'mongodb' }, url: 'mongodb+srv://u:p@cluster.example.com/prod' },
      { client },
    );
    expect(client.db).toHaveBeenCalledWith('prod');
  });

  it('meta.database（fields 模式）优先于 URL path', async () => {
    const { client } = makeClient();
    await createMongoAdapter(
      { meta: { id: 'm5', kind: 'mongodb', database: 'frommeta' }, url: 'mongodb://localhost/fromurl' },
      { client },
    );
    expect(client.db).toHaveBeenCalledWith('frommeta');
  });
});

describe('buildUri（fields 模式）', () => {
  it('基础形态：mongodb://user:pass@host:port', () => {
    expect(buildUri({ host: 'h', port: 27017, user: 'u', password: 'p' })).toBe('mongodb://u:p@h:27017');
  });
  it('SSL → tls=true 查询参数（不再误用 mongodb+srv）', () => {
    expect(buildUri({ host: 'h', port: 27017 }, true)).toBe('mongodb://h:27017?tls=true');
    expect(buildUri({ host: 'h', port: 27017, ssl: true })).toBe('mongodb://h:27017?tls=true');
  });
  it('SSL + authSource → 参数合并', () => {
    expect(buildUri({ host: 'h', port: 27017, authDatabase: 'admin' }, true)).toBe(
      'mongodb://h:27017?authSource=admin&tls=true',
    );
  });
  it('仅 authSource → 单参数', () => {
    expect(buildUri({ host: 'h', port: 27017, authDatabase: 'admin' })).toBe('mongodb://h:27017?authSource=admin');
  });
  it('缺省端口 → 27017；合法字符串端口不回退（前端原样发字符串）', () => {
    expect(buildUri({ host: 'h' })).toBe('mongodb://h:27017');
    expect(buildUri(undefined)).toBe('mongodb://127.0.0.1:27017');
    expect(buildUri({ host: 'h', port: '14330' })).toBe('mongodb://h:14330');
  });
  it('端口非法值抛中文错误（含原值与 1-65535，不再被 typeof 门静默丢弃回退 27017）', () => {
    for (const port of ['abc', 0, -1, 99999, 1433.5]) {
      expect(() => buildUri({ host: 'h', port })).toThrow(`mongodb 连接的端口取值非法：${JSON.stringify(port)}`);
    }
  });
});

describe('normalizeMongoCell', () => {
  it('ObjectId → toString', () => {
    const id = new ObjectId('507f1f77bcf86cd799439011');
    expect(normalizeMongoCell(id)).toBe('507f1f77bcf86cd799439011');
  });
  it('Decimal128/Long/Timestamp → toString', () => {
    expect(normalizeMongoCell(Decimal128.fromString('1.25'))).toBe('1.25');
    expect(normalizeMongoCell(Long.fromNumber(42))).toBe('42');
    expect(normalizeMongoCell(Timestamp.fromNumber(1))).toBe('1');
  });
  it('Date → ISO 字符串', () => {
    const d = new Date('2024-01-02T03:04:05.000Z');
    expect(normalizeMongoCell(d)).toBe('2024-01-02T03:04:05.000Z');
  });
  it('Binary → hex', () => {
    expect(normalizeMongoCell(new Binary(Buffer.from('ab')))).toBe(Buffer.from('ab').toString('hex'));
  });
  it('嵌套对象 → JSON 且截断 1000', () => {
    expect(normalizeMongoCell({ a: 1 })).toBe('{"a":1}');
    const big = { s: 'y'.repeat(2000) };
    const out = normalizeMongoCell(big) as string;
    expect(out.length).toBeLessThanOrEqual(1000 + 20);
    expect(out).toContain('截断');
  });
  it('boolean → true/false 字符串，null → null', () => {
    expect(normalizeMongoCell(true)).toBe('true');
    expect(normalizeMongoCell(null)).toBeNull();
  });
});

describe('query', () => {
  it('find clamp limit ≤50 且默认 sort {_id:1}', async () => {
    const { client, coll } = makeClient([{ _id: 'i1', name: 'a' }]);
    const a = await createMongoAdapter(conn, { client });
    const r = await a.query('{"find":"users","limit":1000}');
    const opts = coll.find.mock.calls[0]![1] as { sort: unknown; limit: number };
    expect(opts.limit).toBe(50);
    expect(opts.sort).toEqual({ _id: 1 });
    expect(r.rowCount).toBe(1);
    expect(r.columns).toContain('name');
  });
  it('显式 sort 被尊重', async () => {
    const { client, coll } = makeClient([]);
    const a = await createMongoAdapter(conn, { client });
    await a.query('{"find":"users","sort":{"age":-1}}');
    expect((coll.find.mock.calls[0]![1] as { sort: unknown }).sort).toEqual({ age: -1 });
  });
  it('$where 拒绝', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    await expect(a.query('{"find":"u","filter":{"$where":"this.a>1"}}')).rejects.toThrow('$where');
  });
  it('aggregate pipeline 内 $where 拒绝', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    await expect(a.query('{"aggregate":"u","pipeline":[{"$match":{"$where":"1"}}]}')).rejects.toThrow('$where');
  });
  it('aggregate pipeline 内 $function/$accumulator 拒绝（服务端 JS 注入面）', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    await expect(a.query('{"aggregate":"u","pipeline":[{"$match":{"$expr":{"$function":{"body":"1","args":[],"lang":"js"}}}}]}')).rejects.toThrow('$function');
    await expect(a.query('{"aggregate":"u","pipeline":[{"$accumulator":{"init":"1","accumulate":"1","accumulateArgs":[],"merge":"1","finalize":"1","lang":"js"}}]}')).rejects.toThrow('$accumulator');
  });
  it('aggregate 写副作用阶段 $out/$merge/$unionWith 拒绝（ro 通道不可写）', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    await expect(a.query('{"aggregate":"u","pipeline":[{"$match":{}},{"$out":"copy"}]}')).rejects.toThrow('$out');
    await expect(a.query('{"aggregate":"u","pipeline":[{"$merge":{"into":"target"}}]}')).rejects.toThrow('$merge');
    await expect(a.query('{"aggregate":"u","pipeline":[{"$unionWith":{"coll":"other"}}]}')).rejects.toThrow('$unionWith');
  });
  it('非法 JSON 拒绝', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    await expect(a.query('{find:')).rejects.toThrow('不是合法 JSON');
  });
  it('写操作走 query 拒绝', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    await expect(a.query('{"insertOne":"u"}')).rejects.toThrow('不支持操作 insertOne');
  });
  it('count 返回 count 列', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    const r = await a.query('{"count":"u"}');
    expect(r).toEqual({ columns: ['count'], rows: [[7]], rowCount: 1 });
  });
});

describe('execute 白名单与防线', () => {
  it('updateMany 空 filter 直接拒绝（适配器级防线）', async () => {
    const { client } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await expect(a.execute('{"updateMany":"u","update":{"$set":{"x":1}}}')).rejects.toThrow('缺少显式 filter');
  });
  it('deleteMany 空 filter 直接拒绝', async () => {
    const { client } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await expect(a.execute('{"deleteMany":"u","filter":{}}')).rejects.toThrow('缺少显式 filter');
  });
  it('带 filter 的 deleteMany 通过', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    const r = await a.execute('{"deleteMany":"u","filter":{"status":"old"}}');
    expect(coll.deleteMany).toHaveBeenCalledWith({ status: 'old' });
    expect(r.affectedRows).toBe(5);
  });
  it('非白名单写操作拒绝', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    await expect(a.execute('{"dropDatabase":1}')).rejects.toThrow(/不支持操作|暂未实现/);
  });
  it('insertOne 缺 document 报错', async () => {
    const a = await createMongoAdapter(conn, { client: makeClient().client });
    await expect(a.execute('{"insertOne":"u"}')).rejects.toThrow('insertOne.document');
  });
  it('ro 模式拒绝 execute（错误信息含「连接为只读(ro)模式」）', async () => {
    const a = await createMongoAdapter(conn, { mode: 'ro', client: makeClient().client });
    await expect(a.execute('{"insertOne":"u","document":{"a":1}}')).rejects.toThrow('连接为只读(ro)模式');
  });
  it('ro 模式仍允许 query', async () => {
    const a = await createMongoAdapter(conn, { mode: 'ro', client: makeClient([{ _id: 'i', v: 1 }]).client });
    const r = await a.query('{"find":"u","limit":5}');
    expect(r.rowCount).toBe(1);
  });
});

describe('execute 文档级 DML 的 Extended JSON 复活', () => {
  it('updateOne filter 的 $oid 复活为 ObjectId（toHexString 还原 hex）', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await a.execute('{"updateOne":"u","filter":{"_id":{"$oid":"507f1f77bcf86cd799439011"}},"update":{"$set":{"x":1}}}');
    const filter = coll.updateOne.mock.calls[0]![0] as { _id: { toHexString(): string } };
    expect(filter._id.toHexString()).toBe('507f1f77bcf86cd799439011');
  });
  it('$date 复活为 Date 实例', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await a.execute('{"updateOne":"u","filter":{"_id":"k1"},"update":{"$set":{"born":{"$date":"2024-01-02T03:04:05.000Z"}}}}');
    const update = coll.updateOne.mock.calls[0]![1] as { $set: { born: Date } };
    expect(update.$set.born).toBeInstanceOf(Date);
    expect(update.$set.born.toISOString()).toBe('2024-01-02T03:04:05.000Z');
  });
  it('非法 $oid 抛中文可读错误', async () => {
    const { client } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await expect(
      a.execute('{"updateOne":"u","filter":{"_id":{"$oid":"zz"}},"update":{"$set":{"x":1}}}'),
    ).rejects.toThrow('$oid');
  });
  it('非字符串 $oid 同样抛错（typeof 防线）', async () => {
    const { client } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await expect(
      a.execute('{"updateOne":"u","filter":{"_id":{"$oid":123}},"update":{"$set":{"x":1}}}'),
    ).rejects.toThrow('$oid');
  });
  it('24 位合法前缀但超长的 $oid 抛错（正则全锚定）', async () => {
    const { client } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await expect(
      a.execute('{"updateOne":"u","filter":{"_id":{"$oid":"507f1f77bcf86cd799439011FF"}},"update":{"$set":{"x":1}}}'),
    ).rejects.toThrow('$oid');
  });
  it('数组递归复活：insertMany documents 内的 $oid/$date 逐元素复活', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await a.execute('{"insertMany":"u","documents":[{"a":{"$oid":"507f1f77bcf86cd799439011"}},{"b":{"$date":"2024-01-02T03:04:05.000Z"}}]}');
    const docs = coll.insertMany.mock.calls[0]![0] as { a?: unknown; b?: unknown }[];
    expect((docs[0]!.a as { toHexString(): string }).toHexString()).toBe('507f1f77bcf86cd799439011');
    expect(docs[1]!.b).toBeInstanceOf(Date);
  });
  it('单键非 EJSON 对象原样保留（不误入 $oid/$date 分支）', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await a.execute('{"updateOne":"u","filter":{"name":"x"},"update":{"$set":{"age":2}}}');
    const filter = coll.updateOne.mock.calls[0]![0] as { name: string };
    expect(filter).toEqual({ name: 'x' });
  });
  it('$date 非法类型（null）原样保留，不误包 Date', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await a.execute('{"updateOne":"u","filter":{"_id":"k1"},"update":{"$set":{"born":{"$date":null}}}}');
    const update = coll.updateOne.mock.calls[0]![1] as { $set: { born: unknown } };
    expect(update.$set.born).toEqual({ $date: null });
  });
  it('createIndex 的 index 规格不复活（集合级操作原样透传）', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await a.execute(
      '{"createIndex":"u","index":{"key":{"a":1},"name":"a_1","partialFilterExpression":{"score":{"$oid":"507f1f77bcf86cd799439011"}}}}',
    );
    const specs = coll.createIndexes.mock.calls[0]![0] as { partialFilterExpression: { score: unknown } }[];
    // $oid 未被复活：仍是普通 EJSON 对象（非 ObjectId 实例），规格逐字原样
    expect(specs[0]!.partialFilterExpression.score).toEqual({ $oid: '507f1f77bcf86cd799439011' });
  });
  it('createIndexes 返回索引名数组（官方 Promise<string[]>，无 createdNewIndexes 字段）→ affectedRows=名字数', async () => {
    const { client, coll } = makeClient();
    coll.createIndexes.mockResolvedValue(['a_1', 'b_1']);
    const a = await createMongoAdapter(conn, { client });
    const r = await a.execute('{"createIndexes":"u","indexes":[{"key":{"a":1},"name":"a_1"},{"key":{"b":1},"name":"b_1"}]}');
    expect(r.affectedRows).toBe(2);
    expect(r.message).toContain('2 个');
  });
});

describe('previewRows（offset 翻页）', () => {
  /** 取 find 链上的 skip mock（find→sort→chain，skip 为 chain 上的 vi.fn） */
  function findSkip(coll: ReturnType<typeof makeClient>['coll']): ReturnType<typeof vi.fn> {
    const ret = (coll.find as ReturnType<typeof vi.fn>).mock.results[0]!.value as { sort: ReturnType<typeof vi.fn> };
    const chain = ret.sort.mock.results[0]!.value as { skip: ReturnType<typeof vi.fn> };
    return chain.skip;
  }
  it('find 路径透传 skip（clamp ≥0）与 limit', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await a.previewRows('users', 20, undefined, 40);
    const skipMock = findSkip(coll);
    expect(skipMock).toHaveBeenCalledWith(40);
    const limited = skipMock.mock.results[0]!.value as { limit: ReturnType<typeof vi.fn> };
    expect(limited.limit).toHaveBeenCalledWith(20);
  });
  it('offset 缺省/负数按 0 处理', async () => {
    const { client, coll } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await a.previewRows('users', 10, undefined, -5);
    expect(findSkip(coll)).toHaveBeenCalledWith(0);
  });
});

describe('describeTable（视图跳过索引）', () => {
  it('视图（type=view）不再调 indexes（listIndexes 对视图报 CommandNotSupportedOnView，浏览树点开视图不再整页报错）', async () => {
    const { client, dbObj, coll } = makeClient([{ _id: 'x', n: 1 }]);
    dbObj.listCollections.mockReturnValue({
      toArray: vi.fn(async () => [{ name: 'v_users', type: 'view' }]),
    });
    const a = await createMongoAdapter(conn, { client });
    const cols = await a.describeTable('v_users');
    expect(coll.indexes).not.toHaveBeenCalled();
    // 字段推断照常（视图可 find）
    expect(cols.map((c) => c.name)).toEqual(['_id', 'n']);
  });
  it('集合仍调 indexes 注入索引注释（行为不变）', async () => {
    const { client, coll } = makeClient([{ _id: 'x', n: 1 }]);
    const a = await createMongoAdapter(conn, { client });
    await a.describeTable('users');
    expect(coll.indexes).toHaveBeenCalled();
  });
});

describe('countRows/searchRows（浏览计数与内容搜索）', () => {
  it('countRows：无关键字 → countDocuments({})；有关键字 → 抽样字段逐个 $regex（元字符转义）', async () => {
    const { client, coll } = makeClient([{ _id: 'x', name: 'alice', score: 1 }]);
    const a = await createMongoAdapter(conn, { client });
    expect(await a.countRows!('users')).toBe(7);
    expect(coll.countDocuments).toHaveBeenLastCalledWith({});
    expect(await a.countRows!('users', undefined, 'a.b$')).toBe(7);
    const filter = (coll.countDocuments as ReturnType<typeof vi.fn>).mock.lastCall![0] as { $or: unknown[] };
    expect(filter.$or).toEqual([
      { _id: { $regex: 'a\\.b\\$', $options: 'i' } },
      { name: { $regex: 'a\\.b\\$', $options: 'i' } },
      { score: { $regex: 'a\\.b\\$', $options: 'i' } },
    ]);
  });

  it('searchRows：$or 过滤 + 与 previewRows 同 sort/skip/limit；空集合（无样本字段）短路空结果', async () => {
    const { client, coll } = makeClient([{ _id: 'x', name: 'alice' }]);
    const a = await createMongoAdapter(conn, { client });
    const r = await a.searchRows!('users', 'ali', 20, undefined, 40);
    const findFilter = (coll.find as ReturnType<typeof vi.fn>).mock.lastCall![0] as { $or: unknown[] };
    expect(findFilter.$or).toEqual([
      { _id: { $regex: 'ali', $options: 'i' } },
      { name: { $regex: 'ali', $options: 'i' } },
    ]);
    expect(r).toMatchObject({ columns: ['_id', 'name'], rows: [['x', 'alice']], rowCount: 1 });

    const empty = makeClient([]);
    const ae = await createMongoAdapter(conn, { client: empty.client });
    expect(await ae.searchRows!('users', 'ali', 20)).toMatchObject({ columns: [], rows: [], rowCount: 0 });
    expect(await ae.countRows!('users', undefined, 'ali')).toBe(0); // 空集合无字段可搜 → 0
    expect((empty.coll.countDocuments as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
  });
});

describe('字段筛选（Navicat「Filter & Sort」对齐）', () => {
  it('browseFilterDoc：and/or 联合与各操作符形状（$regex 转义/列表去空白）', () => {
    expect(browseFilterDoc([{ column: 'name', op: 'contains', value: 'a.b' }], 'and'))
      .toEqual({ name: { $regex: 'a\\.b', $options: 'i' } });
    expect(browseFilterDoc([{ column: 'age', op: 'ge', value: '18' }], 'and'))
      .toEqual({ age: { $gte: '18' } });
    expect(browseFilterDoc([{ column: 'note', op: 'is_null' }, { column: 'tag', op: 'in', value: 'a, b ,,c' }], 'and'))
      .toEqual({ $and: [{ note: null }, { tag: { $in: ['a', 'b', 'c'] } }] });
    expect(browseFilterDoc([{ column: 'a', op: 'begin_with', value: 'x' }, { column: 'b', op: 'end_with', value: 'y$' }], 'or'))
      .toEqual({ $or: [{ a: { $regex: '^x', $options: 'i' } }, { b: { $regex: 'y\\$$', $options: 'i' } }] });
    expect(browseFilterDoc([{ column: 'n', op: 'between', value: '1', value2: '9' }], 'and'))
      .toEqual({ n: { $gte: '1', $lte: '9' } });
    expect(browseFilterDoc([{ column: 'n', op: 'not_between', value: '1', value2: '9' }], 'and'))
      .toEqual({ $nor: [{ n: { $gte: '1', $lte: '9' } }] });
    expect(browseFilterDoc([{ column: 'n', op: 'not_contains', value: 'x' }], 'and'))
      .toEqual({ n: { $not: { $regex: 'x', $options: 'i' } } });
    expect(browseFilterDoc([{ column: 'n', op: 'is_empty' }], 'and')).toEqual({ n: '' });
    expect(browseFilterDoc([], 'and')).toEqual({});
    // 混合连接符：左结合 $and/$or 嵌套（Navicat 构建器语义）
    expect(browseFilterDoc([
      { column: 'a', op: 'eq', value: '1' },
      { column: 'b', op: 'eq', value: '2' },
      { column: 'c', op: 'eq', value: '3' },
    ], 'and', ['and', 'or'])).toEqual({ $or: [{ $and: [{ a: '1' }, { b: '2' }] }, { c: '3' }] });
  });

  it('filterRows：$and filter + 与 previewRows 同 sort/skip/limit；countRows 走同一 filter', async () => {
    const { client, coll } = makeClient([{ _id: 'x', name: 'alice', age: 30 }]);
    const a = await createMongoAdapter(conn, { client });
    const filters = [{ column: 'name', op: 'contains', value: 'ali' }, { column: 'age', op: 'lt', value: '40' }];
    const r = await a.filterRows!('users', filters, 'and', 20, undefined, 20);
    expect(r).toMatchObject({ columns: ['_id', 'name', 'age'], rowCount: 1 });
    expect((coll.find as ReturnType<typeof vi.fn>).mock.lastCall![0]).toEqual({
      $and: [{ name: { $regex: 'ali', $options: 'i' } }, { age: { $lt: '40' } }],
    });
    const c = await a.countRows!('users', undefined, undefined, filters, 'and');
    expect(c).toBe(7);
    expect((coll.countDocuments as ReturnType<typeof vi.fn>).mock.lastCall![0]).toEqual({
      $and: [{ name: { $regex: 'ali', $options: 'i' } }, { age: { $lt: '40' } }],
    });
  });

  it('filterRows 非法条件（未知操作符/超长字段名）→ 适配器侧抛错', async () => {
    const { client } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    await expect(a.filterRows!('users', [{ column: 'name', op: 'drop', value: 'x' }], 'and', 20)).rejects.toThrow(/未知筛选操作符/);
    await expect(a.filterRows!('users', [{ column: '', op: 'eq', value: '1' }], 'and', 20)).rejects.toThrow(/非法筛选字段名/);
  });
});

describe('distinct 截断（ROWS_MAX=500）', () => {
  it('结果超过 ROWS_MAX 时截断为 500 行并标记 truncated', async () => {
    const { client, coll } = makeClient();
    coll.distinct.mockResolvedValue(Array.from({ length: 501 }, (_, i) => 'v' + i));
    const a = await createMongoAdapter(conn, { client });
    const r = await a.query('{"distinct":"users","key":"name"}');
    expect(r.columns).toEqual(['name']);
    expect(r.rows).toHaveLength(500);
    expect(r.rows[0]).toEqual(['v0']);
    expect(r.rows[499]).toEqual(['v499']);
    expect(r.rowCount).toBe(500);
    expect(r.truncated).toBe(true);
  });
  it('恰好 ROWS_MAX 行不算截断，truncated 缺省', async () => {
    const { client, coll } = makeClient();
    coll.distinct.mockResolvedValue(Array.from({ length: 500 }, (_, i) => 'v' + i));
    const a = await createMongoAdapter(conn, { client });
    const r = await a.query('{"distinct":"users","key":"name"}');
    expect(r.rows).toHaveLength(500);
    expect(r.truncated).toBeUndefined();
  });
  it('未超过 ROWS_MAX 全量返回', async () => {
    const { client } = makeClient();
    const a = await createMongoAdapter(conn, { client });
    const r = await a.query('{"distinct":"users","key":"name"}');
    expect(r.rows).toEqual([['a'], ['b']]);
    expect(r.rowCount).toBe(2);
    expect(r.truncated).toBeUndefined();
  });
});
