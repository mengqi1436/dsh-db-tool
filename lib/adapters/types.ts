/**
 * dsh-db-tool 适配层统一契约
 *
 * 8 种数据库适配器都必须实现 DatabaseAdapter。
 * 语义约定：
 *  - query()   : 只读操作（SELECT / SCAN / find 等）。ro 连接只允许 query。
 *  - execute() : 写操作或管理命令（DML/DDL / 写命令 / drop 等）。ro 连接在服务层直接拒绝。
 *  - 所有返回值中的单元格统一规范化为 NormalizedCell（string | number | null），
 *    DECIMAL/NUMERIC 保持 string（防精度丢失，官方默认行为），日期输出 ISO 字符串，
 *    Lob/CLOB/BLOB 转字符串（截断标注），Mongo ObjectId/Decimal128/Long 统一 toString()。
 */
export type DbKind =
  | 'mysql'
  | 'postgresql'
  | 'gaussdb'
  | 'sqlite'
  | 'redis'
  | 'mongodb'
  | 'oracle'
  | 'dmdb'
  | 'sqlserver';

/** 连接级权限模式 */
export type AccessMode = 'ro' | 'rw';

/** cells 规范化类型 */
export type NormalizedCell = string | number | null;

export interface QueryResult {
  /** 结果列名（Redis 为 ['key','value'] 之类的合成列；Mongo 为投影字段） */
  columns: string[];
  rows: NormalizedCell[][];
  /** 服务端返回的行数（Redis SCAN 为本批键数） */
  rowCount: number;
  /** 结果因上限被截断时为 true */
  truncated?: boolean;
  /** 预览/搜索场景的全量行数（数据浏览计数：表格总行数或关键字匹配行数）。
   *  仅数据浏览路径在请求方明确要求时附带；其余查询路径一律省略。 */
  total?: number;
}

export interface ExecResult {
  /** 受影响行数（无法得知时省略） */
  affectedRows?: number;
  /** 人类可读结果说明（zh，由适配器生成） */
  message: string;
}

export interface TableInfo {
  name: string;
  /** TABLE / VIEW / COLLECTION / hash|list|set|zset|string|stream（Redis 为键类型） */
  type?: string;
  comment?: string;
  /** 所属 database/schema（未指定连接默认库时省略） */
  database?: string;
  /** 数据锁标记（仅服务层 tables() 附加，适配器不设置）：date/sample = 日期筛选/随机抽样
   *  规则表；cap = 部分数据模式下无规则的范围内表（行级上限）。前端据此隐藏翻页与总页数
   *  （锁内表单次读取 ≤50 行且不支持 offset） */
  locked?: 'date' | 'sample' | 'cap';
}

/** 跨库表搜索命中（searchTables 返回）：database 必带，便于前端定位跳转 */
export interface TableSearchHit {
  /** 所属库（mysql=TABLE_SCHEMA；单库语义适配器为连接默认库） */
  database: string;
  /** 库内 schema（PG/GaussDB 三层语义时提供） */
  schema?: string;
  name: string;
  type?: string;
  comment?: string;
}

export interface ColumnInfo {
  name: string;
  /** 官方类型名（如 varchar(255)、NUMBER、ObjectId） */
  dataType: string;
  nullable: boolean;
  /** 'PRI' | 'UNI' | ... （主键必须标 'PRI'） */
  key?: string;
  default?: string | null;
  comment?: string;
}

/** 用户可见的连接配置（secrets 之外的部分，可安全展示/返回给模型） */
export interface ConnectionMeta {
  id: string;
  kind: DbKind;
  /** 显示别名 */
  name?: string;
  /** 脱敏后的 URL（密码替换为 ***） */
  safeUrl?: string;
  /** 连接方式：url（urlSafe 存在）或 fields —— 编辑回填用 */
  mode?: 'url' | 'fields';
  host?: string;
  port?: number;
  user?: string;
  database?: string;
  /** 分字段方式的最低 TLS 版本（仅 sqlserver；缺省=不设置，沿用 Node 默认 TLSv1.2）——编辑回填用 */
  tlsMinVersion?: string;
  /** 分字段方式的加密模式（仅 sqlserver；true/false/'strict'）——编辑回填用 */
  encrypt?: boolean | 'strict';
  /** 分字段方式是否信任任意服务器证书（仅 sqlserver）——编辑回填用 */
  trustServerCertificate?: boolean;
  /** 分字段方式的证书校验用服务器名（仅 sqlserver；IP 直连但证书签给域名时用）——编辑回填用 */
  serverName?: string;
  /** 分字段方式的受信 CA（仅 sqlserver；值是 PEM 文本或文件路径，回填原样返回）——编辑回填用 */
  caCert?: string;
  /** 分字段方式的 Oracle 连接标识类型：'service'（默认）| 'sid'（仅 oracle）——编辑回填用 */
  serviceType?: 'service' | 'sid';
  /** 分字段方式的 Oracle Instant Client（OCI）库目录，启用 Thick 模式连老服务器（仅 oracle）——编辑回填用 */
  ociLibDir?: string;
  /** 分字段方式的认证模式（仅 sqlserver；缺省 sql=SQL 登录，ntlm=显式域账号）——编辑回填用 */
  auth?: 'sql' | 'ntlm';
  /** NTLM 域（NetBIOS 形式，如 LOGX；仅在未写进登录名时需要）——编辑回填用 */
  domain?: string;
  /** 已保存密码（仅布尔指示，明文绝不出库）——编辑表单占位/测试草稿拼回用 */
  hasPassword?: boolean;
}

/** 密码等 secrets 注入后交给适配器工厂的完整配置（绝不返回给模型/HTTP） */
export interface ResolvedConnection {
  meta: ConnectionMeta;
  /** 完整连接 URL（含密码），与 fields 二选一 */
  url?: string;
  /** 分字段配置（host/port/user/password/database/...） */
  fields?: Record<string, unknown>;
  ssl?: boolean;
}

export interface TestConnectResult {
  ok: boolean;
  /** 服务器版本等标识信息（可展示） */
  serverInfo?: string;
  error?: string;
}

export interface DatabaseAdapter {
  readonly kind: DbKind;
  readonly connId: string;

  testConnect(): Promise<TestConnectResult>;

  /** 只读查询。MySQL `?` / PG `$1` / Oracle·DM `:name` 占位符；
   *  Redis 传命令数组（JSON 字符串，如 '["GET","key"]' 或 "GET key"）；
   *  Mongo 传 BSON 文档（JSON 字符串，如 '{"find":"users","filter":{}}'）。
   *  database：可选目标库（Navicat 式跨库操控）。pg/gaussdb/mysql/sqlserver 实现按库名
   *  路由到独立连接池（ro 池同样强制只读）；其余适配器忽略。 */
  query(sql: string, params?: unknown[], database?: string): Promise<QueryResult>;

  /** 写操作 / 管理命令，入参约定同 query() */
  execute(statement: string, params?: unknown[], database?: string): Promise<ExecResult>;

  /** 库/schema 清单（SQLite 返回 ['main']；Redis 返回 ['db0']） */
  listDatabases(): Promise<string[]>;

  /** 可选：库内的 schema 清单（PG/GaussDB 这类「数据库 → schema → 表」三层语义的库实现）。
   *  返回空数组表示该库无用户 schema；未实现时浏览端跳过 schema 层。 */
  listSchemas?(database?: string): Promise<string[]>;

  /** 表/集合/键清单。database 省略时用连接默认库 */
  listTables(database?: string): Promise<TableInfo[]>;

  /** 表结构 / 集合字段推断（Mongo 用抽样推断并标注） / Redis 键类型+编码+长度 */
  describeTable(table: string, database?: string): Promise<ColumnInfo[]>;

  /** 可选：跨库表名模糊搜索（子串匹配，大小写不敏感跟随各库 collation）。
   *  database 省略时搜索全部库；limit 由服务层钳制。未实现的适配器由服务层
   *  回退为「逐库 listTables + 内存过滤」。 */
  searchTables?(keyword: string, database?: string, limit?: number): Promise<TableSearchHit[]>;

  /** 预览行（SQL: LIMIT/OFFSET 或 FETCH；上限 50 由服务层强制）。
   *  offset 为行偏移（默认 0）实现真翻页；无偏移语义的 KV 型（Redis）可忽略。 */
  previewRows(table: string, limit: number, database?: string, offset?: number): Promise<QueryResult>;

  /** 可选：随机抽样（数据锁「随机抽取」模式专用）。各库原生抽样实现
   *  （ORDER BY RAND()/RANDOM()/NEWID()/DBMS_RANDOM、Mongo $sample），
   *  行数上限 50 由服务层钳制；结果冻结与去重由服务层按天缓存负责。
   *  未实现（Redis KV 型）时服务层报 UNSUPPORTED 语义错误。 */
  sampleRows?(table: string, limit: number, database?: string): Promise<QueryResult>;

  /** 可选：数据浏览计数（表格总行数；search 提供时为关键字匹配行数，谓词与 searchRows
   *  完全一致；filters 提供时为字段筛选匹配行数，谓词与 filterRows 完全一致；
   *  logics 为逐行连接符（长度 = 条件数-1，混合 AND/OR 左结合括号），缺省用 logic）。
   *  服务层在预览/搜索/筛选响应里以 total 附带；未实现（Redis KV 型无行级
   *  分页语义）时浏览端不展示总页数/末页。 */
  countRows?(table: string, database?: string, search?: string, filters?: unknown, logic?: 'and' | 'or', logics?: Array<'and' | 'or'>): Promise<number>;

  /** 可选：数据浏览内容搜索（Navicat 式跨列包含搜索）。语义与 previewRows 一致
   *  （同 limit/offset 分页、同 database 路由），关键字大小写不敏感、跨全部列、
   *  通配符字面匹配。未实现（Redis）时服务层报 UNSUPPORTED。 */
  searchRows?(table: string, keyword: string, limit: number, database?: string, offset?: number): Promise<QueryResult>;

  /** 可选：数据浏览字段筛选（Navicat「Filter & Sort」对齐）：逐字段条件，logic 为
   *  缺省连接符，logics 为逐行连接符（logics[i] 连接第 i 与 i+1 个条件，长度=条件数-1；
   *  混合连接符按左结合加括号）。filters 为 [{column, op, value, value2?}] 数组
   *  （op 白名单见 sql-shared/filters），适配器内部二次校验后构造 WHERE（值一律绑定参数）。
   *  语义与 previewRows 一致（同 limit/offset 分页、同 database 路由）。
   *  未实现（Redis）时服务层报 UNSUPPORTED。 */
  filterRows?(table: string, filters: unknown, logic: 'and' | 'or', limit: number, database?: string, offset?: number, logics?: Array<'and' | 'or'>): Promise<QueryResult>;

  close(): Promise<void>;

  /**
   * 可选事务句柄（SQL 系适配器提供）。运行时两种形态：
   *  - pg-like/mysql：{ begin, commit, rollback } 对象；
   *  - oracle/dmdb：函数式 tx(fn)，fn(exec) 内语句走事务连接（exec 返回 ExecResult）。
   */
  tx?:
    | {
        begin(): Promise<void>;
        commit(): Promise<void>;
        rollback(): Promise<void>;
      }
    | (<T>(fn: (exec: (sql: string, params?: unknown[]) => Promise<unknown>) => Promise<T>) => Promise<T>);
}

/** 每种 DbKind 的适配器工厂。实现方在各自模块注册。 */
export type AdapterFactory = (conn: ResolvedConnection) => Promise<DatabaseAdapter>;
