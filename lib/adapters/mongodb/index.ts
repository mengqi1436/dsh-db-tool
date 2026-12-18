/**
 * MongoDB 适配器（mongodb v7，Server 4.4+）。
 *
 * 设计要点（依据官方文档调研）：
 *  - new MongoClient(uri, { maxPoolSize: 10, readPreference: 'primary', w: 'majority', family: 4 })
 *    + 显式 await connect()。family:4 规避 Node localhost IPv6 DNS 解析坑（官方 README）。
 *  - query() 入参为命令 JSON 文档字符串，读白名单：find/aggregate/count/countDocuments/
 *    estimatedDocumentCount/distinct/listCollections/dbStats/collStats/indexes。
 *  - find 自动 clamp limit ≤ 50，默认按 _id 排序；$where 拒绝（代码注入面）。
 *  - execute() 写白名单；updateMany/deleteMany 空 filter 直接拒绝（适配器级防线）。
 *  - 错误判定用 instanceof MongoServerError（官方建议不解析 message）。
 *  - 只读账号由用户配置官方内置角色 read / readWrite（见文档）。
 *  - 驱动不进依赖树：mongodb 经 esbuild bundle 成 vendor/mongodb-driver.cjs（见
 *    scripts/build-mongodb.mjs），运行时经 createRequire 相对加载（不经宿主
 *    dsh-app-boot 的模块解析器，规避其 resolve.paths 未防护的 for..of bug，
 *    该 bug 会因依赖树中的 punycode 等核心模块同名包直接炸掉插件加载）。
 *    bson 保持 dependencies（bundle 的 external），保证 BSON 类实例与外部一致。
 */
import { createRequire } from 'node:module';
import { validPort } from '../sql-shared/common.js';
import { parseBrowseFilters, type BrowseFilter } from '../sql-shared/filters.js';
import type {
  Binary,
  Decimal128,
  IndexDescription,
  Long,
  MongoClient,
  ObjectId,
  Timestamp,
} from 'mongodb';
import type {
  AccessMode,
  AdapterFactory,
  ColumnInfo,
  DatabaseAdapter,
  ExecResult,
  NormalizedCell,
  QueryResult,
  ResolvedConnection,
  TableInfo,
  TestConnectResult,
} from '../types.js';

type MongoModule = typeof import('mongodb');

let vendorCache: MongoModule | undefined;

/** 容错加载 vendor bundle：缺失时返回 undefined（调用方降级处理），成功后缓存。
 * 失败不缓存 → vendor 构建完成后无需重启即可恢复。 */
function vendorOrNull(): MongoModule | undefined {
  if (vendorCache === undefined) {
    try {
      // 相对路径从本模块出发：dist/adapters/mongodb/ 或 lib/adapters/mongodb/ 均指向包根 vendor/
      vendorCache = createRequire(import.meta.url)('../../../vendor/mongodb-driver.cjs') as MongoModule;
    } catch {
      return undefined;
    }
  }
  return vendorCache;
}

/** 严格加载 vendor bundle：缺失时抛带修复指引的错误 */
function vendor(): MongoModule {
  const m = vendorOrNull();
  if (m === undefined) {
    throw new Error('mongodb 驱动不可用：缺少 vendor/mongodb-driver.cjs。请在插件目录运行 npm run build:mongodb 构建后重试');
  }
  return m;
}

/** 危险操作：服务层拦截器用于确认流程。deleteMany/updateMany 仅空 filter 时危险（适配器已拦截）；createIndex 在大集合上可能阻塞。createIndexes/dropIndexes 为单数形式别名，renameCollection 影响集合可见性。 */
export const DANGEROUS_OPS: ReadonlySet<string> = new Set([
  'dropDatabase', 'dropCollection', 'renameCollection', 'deleteMany', 'updateMany',
  'createIndex', 'createIndexes', 'dropIndex', 'dropIndexes', 'shutdown', 'replSetStepDown',
]);

/** 只读操作白名单（guard 层确认分级用，导出） */
export const READ_OPS: ReadonlySet<string> = new Set([
  'find', 'aggregate', 'count', 'countDocuments', 'estimatedDocumentCount',
  'distinct', 'listCollections', 'dbStats', 'collStats', 'indexes',
]);

const WRITE_OPS: ReadonlySet<string> = new Set([
  'insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne',
  'deleteOne', 'deleteMany', 'createCollection', 'dropCollection',
  'createIndex', 'createIndexes', 'dropIndex', 'dropIndexes', 'renameCollection',
]);

const FIND_MAX_LIMIT = 50;
const ROWS_MAX = 500;
const CELL_TRUNC = 1000;

function trunc(s: string, max = CELL_TRUNC): string {
  return s.length > max ? `${s.slice(0, max)}…[截断,共${s.length}字符]` : s;
}

/** NormalizedCell 规范化：ObjectId/Decimal128/Long/Timestamp → toString()；Binary → hex 截断；Date → ISO；嵌套对象/数组 → JSON 截断 1000。
 * BSON 类型判别依赖 vendor bundle 的类（external bson，与外部 require('bson') 同实例）；
 * vendor 缺失时降级为普通对象处理，不阻断非 BSON 值的规范化。 */
export function normalizeMongoCell(v: unknown): NormalizedCell {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
  if (typeof v === 'string') return trunc(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (v instanceof Date) return v.toISOString();
  const M = vendorOrNull();
  if (M && (v instanceof M.ObjectId || v instanceof M.Decimal128 || v instanceof M.Long || v instanceof M.Timestamp)) {
    return trunc(v.toString());
  }
  if (M && v instanceof M.Binary) return trunc(Buffer.from(v.buffer ?? []).toString('hex') || String(v));
  if (typeof v === 'object') {
    try {
      return trunc(JSON.stringify(v) ?? String(v));
    } catch {
      return trunc(String(v));
    }
  }
  return trunc(String(v));
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** $regex 关键字转义：元字符字面化，保证「包含匹配」语义而非模式语义 */
export function escapeMongoRegex(kw: string): string {
  return kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 字段筛选条件 → Mongo filter（countRows/filterRows 共用，Navicat「Filter & Sort」对齐）。
 *  文本包含/开头/结尾复用 $regex 转义；比较类按绑定值原样匹配（BSON 类型敏感）。
 *  shortcut: 数值/日期列的 lt/gt 等比较需传同型字面值，字符串数字不命中；
 *  待做字段类型抽样推断后升级（JSON 值编辑器场景会补）。
 *  纯函数（无 IO），导出供测试契约断言。logics 为逐行连接符（logics[i] 连接第 i 与
 *  i+1 个条件），混合连接符按左结合 $and/$or 嵌套；缺省全部用 logic。 */
export function browseFilterDoc(conds: BrowseFilter[], logic: 'and' | 'or', logics?: Array<'and' | 'or'>): Record<string, unknown> {
  const parts = conds.map((f): Record<string, unknown> => {
    const col = f.column;
    // 锚点（^/$）在转义之后拼接：escapeMongoRegex 会字面化 ^/$，先拼锚点会被当字面字符
    const rex = (escaped: string): Record<string, unknown> => ({ $regex: escaped, $options: 'i' });
    switch (f.op) {
      case 'eq': return { [col]: f.value };
      case 'ne': return { [col]: { $ne: f.value } };
      case 'lt': return { [col]: { $lt: f.value } };
      case 'le': return { [col]: { $lte: f.value } };
      case 'gt': return { [col]: { $gt: f.value } };
      case 'ge': return { [col]: { $gte: f.value } };
      case 'contains': return { [col]: rex(escapeMongoRegex(f.value!)) };
      case 'not_contains': return { [col]: { $not: rex(escapeMongoRegex(f.value!)) } };
      case 'begin_with': return { [col]: rex('^' + escapeMongoRegex(f.value!)) };
      case 'not_begin_with': return { [col]: { $not: rex('^' + escapeMongoRegex(f.value!)) } };
      case 'end_with': return { [col]: rex(escapeMongoRegex(f.value!) + '$') };
      case 'not_end_with': return { [col]: { $not: rex(escapeMongoRegex(f.value!) + '$') } };
      case 'is_null': return { [col]: null };
      case 'is_not_null': return { [col]: { $ne: null } };
      case 'is_empty': return { [col]: '' };
      case 'is_not_empty': return { [col]: { $ne: '' } };
      case 'between': return { [col]: { $gte: f.value, $lte: f.value2 } };
      case 'not_between': return { $nor: [{ [col]: { $gte: f.value, $lte: f.value2 } }] };
      case 'in': return { [col]: { $in: f.value!.split(',').map((s) => s.trim()).filter((s) => s !== '') } };
      case 'not_in': return { [col]: { $nin: f.value!.split(',').map((s) => s.trim()).filter((s) => s !== '') } };
      default: throw new Error(`未知筛选操作符: ${JSON.stringify(f.op)}`);
    }
  });
  // 连接：无 logics → 统一 $and/$or；有 logics → 左结合嵌套（Navicat 混合连接符语义）
  if (!logics || logics.length === 0 || parts.length <= 1) {
    return parts.length === 0 ? {} : parts.length === 1 ? parts[0]! : { [logic === 'or' ? '$or' : '$and']: parts };
  }
  let expr = parts[0]!;
  for (let k = 1; k < parts.length; k++) {
    expr = { [logics[k - 1] === 'or' ? '$or' : '$and']: [expr, parts[k]] };
  }
  return expr;
}

/** 可执行服务端 JS 的键（代码注入面） */
const JS_INJECTION_KEYS: ReadonlySet<string> = new Set(['$where', '$function', '$accumulator']);
/** 有写副作用的聚合阶段（只读 query 通道禁止） */
const WRITE_STAGE_KEYS: ReadonlySet<string> = new Set(['$out', '$merge', '$unionWith']);

/** 递归检测命令文档：拒绝服务端 JS 键（$where/$function/$accumulator）与写副作用聚合阶段（$out/$merge/$unionWith） */
function assertNoWhere(node: unknown, path = '$'): void {
  if (Array.isArray(node)) {
    node.forEach((child, i) => assertNoWhere(child, `${path}[${i}]`));
    return;
  }
  if (isPlainObject(node)) {
    for (const [k, v] of Object.entries(node)) {
      if (JS_INJECTION_KEYS.has(k)) {
        throw new Error(`MongoDB 查询拒绝使用 ${k}（${path}.${k}）：可执行服务端 JS 代码，存在注入风险；请改用查询运算符`);
      }
      if (WRITE_STAGE_KEYS.has(k)) {
        throw new Error(`MongoDB 查询拒绝聚合阶段 ${k}（${path}.${k}）：该阶段有写副作用（写入/创建目标集合），只读通道不允许；如需落盘请走 execute 通道并评估权限`);
      }
      assertNoWhere(v, `${path}.${k}`);
    }
  }
}

/** 解析命令文档字符串为对象（首个键为操作名） */
function parseCommandDoc(input: string): Record<string, unknown> {
  let doc: unknown;
  try {
    doc = JSON.parse(input);
  } catch (e) {
    throw new Error(`MongoDB 命令不是合法 JSON：${e instanceof Error ? e.message : String(e)}。示例：{"find":"users","filter":{},"limit":10}`);
  }
  if (!isPlainObject(doc) || Object.keys(doc).length === 0) {
    throw new Error('MongoDB 命令必须为非空 JSON 文档对象，操作名为第一个键，如 {"find":"users"}');
  }
  return doc;
}

/** 空 filter 校验：updateMany/deleteMany 必须显式 filter（危险操作确认前的适配器级防线） */
export function assertExplicitFilter(op: string, filter: unknown): void {
  const empty = filter === null || filter === undefined ||
    (isPlainObject(filter) && Object.keys(filter).length === 0);
  if (empty) {
    throw new Error(
      `MongoDB ${op} 缺少显式 filter：空条件会作用于全集合。如确需全集合操作，请使用显式条件（如 {"_id":{"$exists":true}}）并经危险操作确认`,
    );
  }
}

function requireObject(v: unknown, label: string): Record<string, unknown> {
  if (!isPlainObject(v)) throw new Error(`MongoDB ${label} 必须为 JSON 对象`);
  return v;
}

export interface MongoAdapterOptions {
  mode?: AccessMode;
  /** 测试注入：跳过真实连接 */
  client?: unknown;
}

export async function createMongoAdapter(
  conn: ResolvedConnection,
  opts?: MongoAdapterOptions,
): Promise<DatabaseAdapter> {
  const mode: AccessMode = opts?.mode ?? 'rw';
  let client: MongoClient;
  if (opts?.client) {
    client = opts.client as MongoClient;
  } else {
    const uri = conn.url ?? buildUri(conn.fields, conn.ssl);
    client = new (vendor().MongoClient)(uri, {
      maxPoolSize: 10,
      readPreference: 'primary',
      w: 'majority',
      family: 4,
    });
    try {
      await client.connect();
    } catch (e) {
      throw new Error(
        `MongoDB 连接失败（${sanitizeUri(uri)}）：${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
  const dbName =
    typeof conn.meta.database === 'string' && conn.meta.database !== ''
      ? conn.meta.database
      : conn.url
        ? urlDbName(conn.url)
        : defaultDbName(conn.fields);
  const db = client.db(dbName);

  /** 库定位：database 指定且非连接默认库时切库（client.db() 是轻量句柄，不建新连接）；
   *  表清单/预览按所选库真实返回，避免「清单来自固定库、定位发所选库」的错位 */
  function dbOf(database?: string): import('mongodb').Db {
    return database && database !== dbName ? client.db(database) : db;
  }

  /** 内容搜索过滤（countRows/searchRows 共用）：抽样取字段并集后逐字段 $regex 包含匹配
   *  （大小写不敏感）。非字符串值对 $regex 天然不匹配（不报错）；无关键字 → {} 全量；
   *  空集合无字段可搜 → null（调用方短路空结果）。 */
  async function searchFilter(
    name: string,
    database: string | undefined,
    search?: string,
  ): Promise<Record<string, unknown> | null> {
    if (search == null || search === '') return {};
    const sample = await dbOf(database).collection(name).findOne({});
    const keys = sample ? Object.keys(sample) : [];
    if (keys.length === 0) return null;
    return { $or: keys.map((k) => ({ [k]: { $regex: escapeMongoRegex(search), $options: 'i' } })) };
  }

  function wrap(e: unknown): Error {
    const M = vendorOrNull();
    if (M && e instanceof M.MongoServerError) {
      return new Error(`MongoDB 服务端错误：${e.message}${e.codeName ? `（${e.codeName}）` : ''}`);
    }
    return new Error(`MongoDB 错误：${e instanceof Error ? e.message : String(e)}`);
  }

  function requireRw(action: string): void {
    if (mode === 'ro') {
      throw new Error(`连接为只读(ro)模式，拒绝执行${action}；请使用 rw 连接或只发查询(query)`);
    }
  }

  function collOf(cmd: Record<string, unknown>, op: string): string {
    const name = cmd[op];
    if (typeof name !== 'string' || name === '') {
      throw new Error(`MongoDB ${op} 需要集合名字符串，如 {"${op}":"users"}`);
    }
    return name;
  }

  const adapter: DatabaseAdapter = {
    kind: 'mongodb',
    connId: conn.meta.id,

    async testConnect(): Promise<TestConnectResult> {
      try {
        // hello 响应没有 version 字段（官方手册字段表仅 isWritablePrimary/topologyVersion/
        // maxBsonObjectSize/maxWireVersion 等），软件版本属 buildInfo 命令 → 取
        // buildInfo.version；权限不足等失败回退 hello 仅判连通（版本信息尽力而为）
        try {
          const info = (await client.db('admin').command({ buildInfo: 1 })) as { version?: unknown };
          return { ok: true, serverInfo: `MongoDB ${String(info.version ?? '')}` };
        } catch {
          await client.db('admin').command({ hello: 1 });
          return { ok: true, serverInfo: 'MongoDB（版本信息不可读）' };
        }
      } catch (e) {
        return { ok: false, error: wrap(e).message };
      }
    },

    async query(sql: string): Promise<QueryResult> {
      try {
        const cmd = parseCommandDoc(sql);
        assertNoWhere(cmd);
        const op = Object.keys(cmd)[0]!;
        if (!READ_OPS.has(op)) {
          throw new Error(`MongoDB query 不支持操作 ${op}。读操作: ${[...READ_OPS].sort().join('/')}；写操作请走 execute`);
        }

        switch (op) {
          case 'find': {
            const name = collOf(cmd, 'find');
            const filter = isPlainObject(cmd.filter) ? cmd.filter : {};
            const sort = isPlainObject(cmd.sort) ? cmd.sort : { _id: 1 };
            const limitRaw = typeof cmd.limit === 'number' && cmd.limit > 0 ? Math.floor(cmd.limit) : 20;
            const limit = Math.min(limitRaw, FIND_MAX_LIMIT);
            const skip = typeof cmd.skip === 'number' && cmd.skip > 0 ? Math.floor(cmd.skip) : undefined;
            const projection = isPlainObject(cmd.projection) ? cmd.projection : undefined;
            const cursor = db.collection(name).find(filter, {
              sort: sort as Record<string, 1 | -1>,
              limit,
              ...(skip !== undefined ? { skip } : {}),
              ...(projection ? { projection: projection as Record<string, 0 | 1> } : {}),
            });
            const docs = await cursor.toArray();
            return docsToResult(docs, false);
          }
          case 'aggregate': {
            let stages: unknown[];
            if (Array.isArray(cmd.aggregate)) {
              stages = cmd.aggregate;
            } else if (Array.isArray(cmd.pipeline)) {
              stages = cmd.pipeline;
            } else {
              throw new Error('MongoDB aggregate 需要阶段数组：{"aggregate":"coll","pipeline":[{"$match":{}}]}');
            }
            const name = typeof cmd.aggregate === 'string' ? cmd.aggregate : undefined;
            if (name === undefined) throw new Error('MongoDB aggregate 需要集合名：{"aggregate":"coll","pipeline":[...]}');
            const docs = await db.collection(name).aggregate(stages as object[]).limit(ROWS_MAX).toArray();
            return docsToResult(docs, docs.length >= ROWS_MAX);
          }
          case 'count': {
            const name = collOf(cmd, 'count');
            const n = await db.collection(name).countDocuments(isPlainObject(cmd.query) ? cmd.query : {});
            return { columns: ['count'], rows: [[n]], rowCount: 1 };
          }
          case 'countDocuments': {
            const name = collOf(cmd, 'countDocuments');
            const n = await db.collection(name).countDocuments(isPlainObject(cmd.filter) ? cmd.filter : {});
            return { columns: ['count'], rows: [[n]], rowCount: 1 };
          }
          case 'estimatedDocumentCount': {
            const name = collOf(cmd, 'estimatedDocumentCount');
            const n = await db.collection(name).estimatedDocumentCount();
            return { columns: ['count'], rows: [[n]], rowCount: 1 };
          }
          case 'distinct': {
            const name = collOf(cmd, 'distinct');
            if (typeof cmd.key !== 'string' || cmd.key === '') {
              throw new Error('MongoDB distinct 需要 key 字段名：{"distinct":"coll","key":"field","query":{}}');
            }
            const vals = await db.collection(name).distinct(cmd.key, isPlainObject(cmd.query) ? cmd.query : {});
            const allRows = (vals as unknown[]).map((v) => [normalizeMongoCell(v)] as NormalizedCell[]);
            // 截断与 truncated 同源：超过 ROWS_MAX 才截断并标记（恰好 ROWS_MAX 不算截断）
            const truncated = allRows.length > ROWS_MAX;
            const rows = allRows.slice(0, ROWS_MAX);
            return { columns: [cmd.key], rows, rowCount: rows.length, truncated: truncated || undefined };
          }
          case 'listCollections': {
            const infos = await db.listCollections().toArray();
            const rows = infos.map((c) => [c.name, c.type ?? 'collection'] as NormalizedCell[]);
            return { columns: ['name', 'type'], rows, rowCount: rows.length };
          }
          case 'dbStats': {
            const stats = await db.command({ dbStats: 1 });
            return objectToResult(stats as Record<string, unknown>);
          }
          case 'collStats': {
            const name = collOf(cmd, 'collStats');
            const stats = await db.command({ collStats: name });
            return objectToResult(stats as Record<string, unknown>);
          }
          case 'indexes': {
            const name = collOf(cmd, 'indexes');
            const idxs = await db.collection(name).indexes();
            const rows = idxs.map((ix) => [
              String(ix.name ?? ''),
              normalizeMongoCell(ix.key),
              ix.unique === true ? 'true' : 'false',
            ]);
            return { columns: ['name', 'key', 'unique'], rows, rowCount: rows.length };
          }
          default:
            throw new Error(`MongoDB query 暂未实现操作 ${op}`);
        }
      } catch (e) {
        throw wrap(e);
      }
    },

    async execute(statement: string): Promise<ExecResult> {
      requireRw('写操作(execute)');
      try {
        const cmd = parseCommandDoc(statement);
        assertNoWhere(cmd);
        const op = Object.keys(cmd)[0]!;
        if (!WRITE_OPS.has(op)) {
          throw new Error(`MongoDB execute 不支持操作 ${op}。写操作: ${[...WRITE_OPS].sort().join('/')}`);
        }
        if (op === 'createCollection') {
          const name = collOf(cmd, 'createCollection');
          await db.createCollection(name);
          return { message: `已创建集合 ${name}` };
        }
        if (op === 'dropCollection') {
          const name = collOf(cmd, 'dropCollection');
          const dropped = await db.dropCollection(name);
          return dropped
            ? { message: `已删除集合 ${name}` }
            : { message: `集合 ${name} 不存在，未删除` };
        }
        if (op === 'renameCollection') {
          const from = collOf(cmd, 'renameCollection');
          if (typeof cmd.to !== 'string' || cmd.to === '') {
            throw new Error('MongoDB renameCollection 需要 to 目标名：{"renameCollection":"a","to":"b"}');
          }
          await db.collection(from).rename(cmd.to);
          return { message: `已将集合 ${from} 重命名为 ${cmd.to}` };
        }
        if (op === 'createIndex' || op === 'createIndexes') {
          const name = collOf(cmd, op);
          const specs = isPlainObject(cmd.index)
            ? [cmd.index]
            : Array.isArray(cmd.index)
              ? cmd.index
              : isPlainObject(cmd.indexes) ? [cmd.indexes] : Array.isArray(cmd.indexes) ? cmd.indexes : null;
          if (!specs) throw new Error('MongoDB createIndex 需要 index 规格对象或数组：{"createIndex":"coll","index":{"key":{"a":1},"name":"a_1"}}');
          // 官方返回索引名数组（mongodb.d.ts: createIndexes(...): Promise<string[]>），
          // 无 createdNewIndexes 字段（曾按记忆臆造，恒 undefined）；驱动不区分
          // 新建/已存在，affectedRows = 规格数
          const created = await db.collection(name).createIndexes(specs as IndexDescription[]);
          return { affectedRows: created.length, message: `已在集合 ${name} 创建索引（${created.length} 个）` };
        }
        if (op === 'dropIndex' || op === 'dropIndexes') {
          const name = collOf(cmd, op);
          const index = typeof cmd.index === 'string' ? cmd.index : undefined;
          if (index === undefined) throw new Error('MongoDB dropIndex 需要 index 名：{"dropIndex":"coll","index":"a_1"}');
          await db.collection(name).dropIndex(index);
          return { message: `已删除集合 ${name} 的索引 ${index}` };
        }

        // ---- 文档级 DML ----
        const name = collOf(cmd, op);
        const c = db.collection(name);
        switch (op) {
          case 'insertOne': {
            // 不设 cmd.insert 别名：该键语义是集合名（insertMany 命令形态），混用会误导报错方向
            const doc = reviveEjson(requireObject(cmd.document, 'insertOne.document'));
            const r = await c.insertOne(doc as object);
            return { affectedRows: 1, message: `已插入 1 条文档到 ${name}（_id=${String(r.insertedId)}）` };
          }
          case 'insertMany': {
            if (!Array.isArray(cmd.documents ?? cmd.docs) || ((cmd.documents ?? cmd.docs) as unknown[]).length === 0) {
              throw new Error('MongoDB insertMany 需要非空 documents 数组：{"insertMany":"coll","documents":[{...}]}');
            }
            const docs = ((cmd.documents ?? cmd.docs) as unknown[]).map((d) => reviveEjson(requireObject(d, 'insertMany.documents[]')) as object);
            const r = await c.insertMany(docs);
            return { affectedRows: r.insertedCount, message: `已插入 ${r.insertedCount} 条文档到 ${name}` };
          }
          case 'updateOne':
          case 'updateMany': {
            if (op === 'updateMany') assertExplicitFilter(op, cmd.filter);
            const filter = reviveEjson(requireObject(cmd.filter, `${op}.filter`));
            const update = reviveEjson(requireObject(cmd.update, `${op}.update`));
            const r = op === 'updateOne'
              ? await c.updateOne(filter as object, update as object)
              : await c.updateMany(filter as object, update as object);
            return {
              affectedRows: r.modifiedCount,
              message: `${op} 完成：匹配 ${r.matchedCount} 条，修改 ${r.modifiedCount} 条（${name}）`,
            };
          }
          case 'replaceOne': {
            const filter = reviveEjson(requireObject(cmd.filter, 'replaceOne.filter'));
            const replacement = reviveEjson(requireObject(cmd.replacement ?? cmd.update, 'replaceOne.replacement'));
            const r = await c.replaceOne(filter as object, replacement as object);
            return {
              affectedRows: r.modifiedCount,
              message: `replaceOne 完成：匹配 ${r.matchedCount} 条，替换 ${r.modifiedCount} 条（${name}）`,
            };
          }
          case 'deleteOne':
          case 'deleteMany': {
            if (op === 'deleteMany') assertExplicitFilter(op, cmd.filter);
            const filter = reviveEjson(requireObject(cmd.filter, `${op}.filter`));
            const r = op === 'deleteOne'
              ? await c.deleteOne(filter as object)
              : await c.deleteMany(filter as object);
            return { affectedRows: r.deletedCount, message: `${op} 完成：删除 ${r.deletedCount} 条（${name}）` };
          }
          default:
            throw new Error(`MongoDB execute 暂未实现操作 ${op}`);
        }
      } catch (e) {
        throw wrap(e);
      }
    },

    async listDatabases(): Promise<string[]> {
      try {
        const infos = await client.db('admin').admin().listDatabases();
        return infos.databases.map((d) => d.name);
      } catch (e) {
        throw wrap(e);
      }
    },

    async listTables(database?: string): Promise<TableInfo[]> {
      try {
        const infos = await dbOf(database).listCollections().toArray();
        return infos.map((c) => ({ name: c.name, type: c.type === 'view' ? 'view' : 'collection' }));
      } catch (e) {
        throw wrap(e);
      }
    },

    async describeTable(name: string): Promise<ColumnInfo[]> {
      try {
        const c = db.collection(name);
        // 视图没有索引（listIndexes 报 CommandNotSupportedOnView，浏览树点开视图会整页报错）：
        // 先探类型，视图跳过索引注入；集合路径行为不变
        const infos = await db.listCollections({ name }).toArray();
        const idxs = infos[0]?.type === 'view' ? [] : await c.indexes();
        const sample = await c.find({}).limit(10).toArray();
        const cols = new Map<string, { types: Set<string>; present: number }>();
        for (const doc of sample) {
          for (const [k, v] of Object.entries(doc)) {
            const entry = cols.get(k) ?? { types: new Set<string>(), present: 0 };
            entry.types.add(inferBsonType(v));
            entry.present += 1;
            cols.set(k, entry);
          }
        }
        const indexByField = new Map<string, string[]>();
        for (const ix of idxs) {
          for (const field of Object.keys((ix.key ?? {}) as Record<string, unknown>)) {
            indexByField.set(field, [...(indexByField.get(field) ?? []), String(ix.name ?? '')]);
          }
        }
        const out: ColumnInfo[] = [];
        for (const [field, entry] of cols) {
          const types = [...entry.types].sort().join('|');
          const indexNames = indexByField.get(field);
          out.push({
            name: field,
            dataType: `${types} (inferred)`,
            nullable: sample.length > 0 && entry.present < sample.length,
            ...(field === '_id' ? { key: 'PRI' as const } : {}),
            comment: indexNames && indexNames.length > 0 ? `index: ${indexNames.join(', ')}` : undefined,
          });
        }
        // _id 未出现在样本中（空集合）也要给出主键提示
        if (!out.some((c) => c.name === '_id')) {
          out.unshift({ name: '_id', dataType: 'ObjectId (inferred)', nullable: false, key: 'PRI', comment: '空集合样本推断' });
        }
        return out;
      } catch (e) {
        throw wrap(e);
      }
    },

    async previewRows(name: string, limit: number, database?: string, offset?: number): Promise<QueryResult> {
      try {
        const n = Math.max(1, Math.min(Math.floor(limit) || 20, FIND_MAX_LIMIT));
        const skip = Math.max(0, Math.floor(offset ?? 0) || 0);
        const docs = await dbOf(database).collection(name).find({}).sort({ _id: 1 }).skip(skip).limit(n).toArray();
        return docsToResult(docs, false);
      } catch (e) {
        throw wrap(e);
      }
    },

    /** 数据锁「随机抽取」专用：$sample 聚合，行数上限 50 由服务层钳制 */
    async sampleRows(name: string, limit: number, database?: string): Promise<QueryResult> {
      try {
        const n = Math.max(1, Math.min(Math.floor(limit) || 20, FIND_MAX_LIMIT));
        const docs = await dbOf(database).collection(name).aggregate([{ $sample: { size: n } }]).toArray();
        return docsToResult(docs, false);
      } catch (e) {
        throw wrap(e);
      }
    },

    async countRows(name: string, database?: string, search?: string, filters?: unknown, logic?: 'and' | 'or', logics?: Array<'and' | 'or'>): Promise<number> {
      try {
        if (filters != null) {
          // 字段筛选计数：谓词与 filterRows 完全一致（parse 双保险，见 filters.ts）
          const conds = parseBrowseFilters(filters);
          if (conds.length === 0) return 0;
          return await dbOf(database).collection(name).countDocuments(browseFilterDoc(conds, logic ?? 'and', logics));
        }
        const filter = await searchFilter(name, database, search);
        if (filter === null) return 0; // 空集合无字段可搜
        return await dbOf(database).collection(name).countDocuments(filter);
      } catch (e) {
        throw wrap(e);
      }
    },

    async searchRows(name: string, keyword: string, limit: number, database?: string, offset?: number): Promise<QueryResult> {
      try {
        const n = Math.max(1, Math.min(Math.floor(limit) || 20, FIND_MAX_LIMIT));
        const skip = Math.max(0, Math.floor(offset ?? 0) || 0);
        const filter = await searchFilter(name, database, keyword);
        if (filter === null) return { columns: [], rows: [], rowCount: 0 }; // 空集合无字段可搜
        const docs = await dbOf(database).collection(name).find(filter).sort({ _id: 1 }).skip(skip).limit(n).toArray();
        return docsToResult(docs, false);
      } catch (e) {
        throw wrap(e);
      }
    },

    async filterRows(table: string, filters: unknown, logic: 'and' | 'or', limit: number, database?: string, offset?: number, logics?: Array<'and' | 'or'>): Promise<QueryResult> {
      try {
        const n = Math.max(1, Math.min(Math.floor(limit) || 20, FIND_MAX_LIMIT));
        const skip = Math.max(0, Math.floor(offset ?? 0) || 0);
        const conds = parseBrowseFilters(filters);
        if (conds.length === 0) return { columns: [], rows: [], rowCount: 0 };
        const filter = browseFilterDoc(conds, logic, logics);
        const docs = await dbOf(database).collection(table).find(filter).sort({ _id: 1 }).skip(skip).limit(n).toArray();
        return docsToResult(docs, false);
      } catch (e) {
        throw wrap(e);
      }
    },

    async close(): Promise<void> {
      await client.close();
    },
  };

  /** 文档数组 → QueryResult（列 = 字段并集，保持首次出现顺序） */
  function docsToResult(docs: Record<string, unknown>[], truncated: boolean): QueryResult {
    const columns: string[] = [];
    for (const d of docs) {
      for (const k of Object.keys(d)) {
        if (!columns.includes(k)) columns.push(k);
      }
    }
    const rows = docs.map((d) => columns.map((c) => normalizeMongoCell(d[c])));
    return { columns, rows, rowCount: rows.length, truncated: truncated || undefined };
  }

  return adapter;
}

/** 单层统计对象 → ['name','value'] 两列 */
function objectToResult(obj: Record<string, unknown>): QueryResult {
  const rows = Object.entries(obj).map(([k, v]) => [k, normalizeMongoCell(v)] as NormalizedCell[]);
  return { columns: ['name', 'value'], rows, rowCount: rows.length };
}

function inferBsonType(v: unknown): string {
  if (v === null) return 'null';
  const M = vendorOrNull();
  if (M) {
    if (v instanceof M.ObjectId) return 'ObjectId';
    if (v instanceof M.Decimal128) return 'Decimal128';
    if (v instanceof M.Long) return 'Long';
    if (v instanceof M.Timestamp) return 'Timestamp';
    if (v instanceof M.Binary) return 'Binary';
  }
  if (v instanceof Date) return 'date';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'object') return 'object';
  return typeof v;
}

/** Mongo Extended JSON（$oid/$date）→ BSON 原生类型：前端单元格写回以 JSON 表达 ObjectId/Date，
 * driver 不识别 EJSON 形态，须经此复活。最小集：仅 $oid/$date；其余键原样递归保留。
 * $oid 需 24 位十六进制，非法抛中文可读错误；vendor 缺失时 $oid 原样返回不抛（降级可用）。 */
const OID_HEX_RE = /^[0-9a-f]{24}$/i;
export function reviveEjson(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(reviveEjson);
  if (!isPlainObject(v)) return v;
  const keys = Object.keys(v);
  if (keys.length === 1 && keys[0] === '$oid') {
    const s = v.$oid;
    if (typeof s !== 'string' || !OID_HEX_RE.test(s)) {
      throw new Error(`MongoDB $oid 值非法（${String(s)}）：需 24 位十六进制字符串，如 {"$oid":"507f1f77bcf86cd799439011"}`);
    }
    const M = vendorOrNull();
    return M ? new M.ObjectId(s) : v;
  }
  if (keys.length === 1 && keys[0] === '$date') {
    const d = v.$date;
    if (typeof d !== 'string' && typeof d !== 'number') return v;
    return new Date(d);
  }
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) out[k] = reviveEjson(val);
  return out;
}

export function buildUri(fields: Record<string, unknown> | undefined, ssl?: boolean): string {
  const host = typeof fields?.host === 'string' && fields.host !== '' ? fields.host : '127.0.0.1';
  // 前端原样发字符串端口：显式校验；历史 typeof==='number' 门把一切字符串（含合法 '14330'）
  // 静默丢弃回退 27017，分字段模式用户所填端口实际永不生效
  const port = validPort(fields?.port, 27017, 'mongodb');
  const user = typeof fields?.user === 'string' ? encodeURIComponent(fields.user) : '';
  const pass = typeof fields?.password === 'string' ? `:${encodeURIComponent(fields.password)}` : '';
  const auth = user !== '' ? `${user}${pass}@` : '';
  // tls 用查询参数表达：mongodb+srv 是 DNS seedlist 形态（禁止显式端口），与 TLS 无关，不可混用
  const params: string[] = [];
  if (typeof fields?.authDatabase === 'string' && fields.authDatabase !== '') {
    params.push(`authSource=${fields.authDatabase}`);
  }
  if (ssl || fields?.ssl === true || fields?.tls === true) params.push('tls=true');
  const qs = params.length > 0 ? `?${params.join('&')}` : '';
  return `mongodb://${auth}${host}:${port}${qs}`;
}

/** URL 模式库名：取 URL path 首段（percent 解码），无则 'test' 兜底（与 pg-like mainDb 同口径） */
function urlDbName(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, '')) || 'test';
  } catch {
    return 'test';
  }
}

function defaultDbName(fields: Record<string, unknown> | undefined): string {
  return typeof fields?.database === 'string' && fields.database !== '' ? fields.database : 'test';
}

function sanitizeUri(uri: string): string {
  return uri.replace(/:\/\/[^@/]*@/, '://***:***@');
}

export const factory: AdapterFactory = async (conn) => createMongoAdapter(conn);

/** 数据传输读写端用的原始通道：client + 目标库句柄 + vendor 模块（BSON 类判别/构造用） */
export interface MongoRaw {
  client: MongoClient;
  db: import('mongodb').Db;
  M: MongoModule;
}

export async function openMongoRaw(conn: ResolvedConnection): Promise<MongoRaw> {
  const M = vendor();
  const uri = conn.url ?? buildUri(conn.fields, conn.ssl);
  const client = new M.MongoClient(uri, {
    maxPoolSize: 10,
    readPreference: 'primary',
    w: 'majority',
    family: 4,
  });
  try {
    await client.connect();
  } catch (e) {
    throw new Error(
      `MongoDB 连接失败（${sanitizeUri(uri)}）：${e instanceof Error ? e.message : String(e)}`,
    );
  }
  const dbName =
    typeof conn.meta.database === 'string' && conn.meta.database !== ''
      ? conn.meta.database
      : conn.url
        ? urlDbName(conn.url)
        : defaultDbName(conn.fields);
  return { client, db: client.db(dbName), M };
}
