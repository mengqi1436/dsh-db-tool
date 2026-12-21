# dsh-db-tool

[English](README_EN.md) | 简体中文

DSH 宿主插件。在聊天中安全地操作数据库：九种数据库、项目级细粒度授权、危险操作确认、全量审计，配套右侧栏管理台与 SQL 控制台。

## 功能流程

一次数据库操作从入口到落库审计的完整路径——聊天工具与右侧栏两个入口共用一套语义，中间必须穿过项目级授权与语句级风险分级两道闸门：

![dsh-db-tool 功能流程](assets/feature-flow.png)

[打开交互式版本](assets/feature-flow.html) —— 支持缩放、拖动、路径高亮，可点节点查看源码证据。

> 有问题或建议？[提 Issue](https://github.com/mengqi1436/dsh-db-tool/issues/new/choose)。

---

## 支持的数据库

| 类别 | 数据库 |
| --- | --- |
| 关系型 | MySQL、PostgreSQL、GaussDB、SQLite、Oracle、达梦 DM、SQL Server |
| NoSQL | Redis、MongoDB |

连接、元数据浏览、查询与预览覆盖九种数据库。数据传输按能力分层：八种数据库（MySQL / PostgreSQL / GaussDB / SQLite / MongoDB / Oracle / 达梦 / SQL Server）走原生表级互传，Redis 通过固定 envelope 表 `__redis_keys` 降级参与。Redis 原生键空间保真（stream consumer group、跨版本 `DUMP`、逻辑库 `dbN`）不在支持范围内。

方言差异在适配器内部处理，对上层统一暴露 `?` 占位符与标准结果集。

---

## 核心能力

### 模型工具 `DatabaseManager`

单一工具、多 action，减少模型选工具的歧义：

| action | 作用 |
| --- | --- |
| `list_connections` | 列出可选连接（不含凭据） |
| `query` | 执行只读查询，返回列与行 |
| `execute` | 执行写语句，危险操作需确认 |
| `schema` | 查看库 / 表 / 列结构 |
| `preview` | 预览表数据（分页，每页最多 50 行） |
| `run_script` | 在沙箱中跑脚本，可多次调用 `db.query` / `db.execute` |

`run_script` 的隔离边界：独立子进程 + `node:vm` 沙箱，60 秒超时后进程级强杀，只注入受限的 `db.{query,execute}` 句柄——不提供文件系统、网络与 `require`。

### 项目级授权（ro / rw）

授权以「项目路径 → 连接 → 模式」三级存储（`grants.json`）：

- **ro（只读）**：允许查询与浏览，拒绝一切写操作
- **rw（读写）**：允许执行语句、脚本与事务

未授权的项目对任何连接一律拒绝。授权模式变更（含 rw → ro 降级）会立即作废旧会话，无需重连。

Windows 下路径按 NTFS 语义归一（大小写不敏感），`E:\GitHub\MyApp` 与 `e:\github\myapp` 视为同一项目。

### 数据锁（数据范围）

在 ro / rw 之上按「项目 × 连接」配置数据范围（`grants.json` 的 `dataScope`），右侧栏「项目授权」面板内配置：

- **全部数据**（缺省）：不设锁，行为与未配置一致
- **读取范围逐级可配**：锁内按 库（`databaseModes`）→ 模式（`schemaModes`，仅 PostgreSQL / GaussDB / SQL Server）→ 表（`tables[].mode`）三级配置「全部数据 / 部分数据」，表级最优先——每张表可单独放开为全部数据，也可收紧为部分数据
- **全部数据表**：数据浏览支持翻页与总数；自由 SQL 读取（SELECT/WITH，含控制台与脚本）与 Mongo 读取命令放行（写语句仍走危险分级）
- **部分数据表**（缺省）：单次读取最多 50 行、不支持翻页（`offset` 拒绝）、不返回总数，浏览端隐藏分页条
- **白名单与隐藏**：库/表白名单外的对象不出现在任何清单与搜索结果，范围外对象的访问与语句一律 `DATA_DENIED`
- **日期筛选**：按日期列过滤行（滚动天数或绝对起止），服务端把窗口折算成绑定参数条件叠加到预览与字段筛选上；规则表恒为部分数据（与显式「全部数据」矛盾时配置被拒）
- **随机抽取**：不设日期规则的表改为随机抽样，单次 ≤50 行、按天冻结——同一天重复读取返回同一批样本，防反复抽样枚举全表
- **AI 与右侧栏同闸**：模型工具与面板共用同一服务端闸门；部分数据表与规则表的自由 SQL 读取与 Mongo 读取命令一律拒绝，读取只能走数据浏览（preview / 字段筛选）；数据传输不可从部分数据连接读出（不可作为传输源）；工具说明已向模型声明 `DATA_DENIED` 是权限边界、确认与重试均不可绕过
- 锁配置变更即时生效（回收适配器、控制台事务会话与在途传输任务）；Redis 连接不支持部分数据模式（KV 型无库表语义）；无 schema 层的连接（MySQL / MongoDB / SQLite / Oracle / DM）拒绝 `db.schema` 形态的表键与 `schemaModes`

数据锁是应用层闸门（与 ro 在 SQL Server 上的五道闸门同类）：范围外对象的强隔离仍建议为连接配置受限数据库账号兜底；行级约束作用于读取路径，rw 写通道（如 `INSERT … SELECT`）不在行级约束范围。

### 危险操作确认

DDL、`FLUSHALL`、`dropDatabase` 等语句先返回 `NEEDS_CONFIRMATION`，不会直接执行：

1. 首次调用返回待确认状态与一次性 `challengeId`
2. `challengeId` 绑定语句的 SHA256，5 分钟内有效、用后即废
3. 用户确认后携同一 `challengeId` 重试才真正执行

聊天工具侧经对话确认，SQL 控制台侧经弹窗确认——两条路径共用同一套语义，任一处都无法绕过。

### 全量审计

每次执行（包括被拒绝的请求）都追加一行到 `audit.jsonl`：语句、危险级别、是否经过确认、结果与耗时。右侧栏可实时查看。

### 数据浏览

- 连接 → 库 → schema → 表/视图树形展开
- 连接 → 库 → schema → 表四级树形展开
- 目录树按当前数据库账号的权限过滤：库名、schema 与表/视图至少需要可 SELECT（查看权限即可见），无权限的项直接隐藏；MySQL / PostgreSQL / GaussDB / SQL Server 在服务端字典查询中过滤，Oracle / 达梦 / MongoDB / Redis / SQLite 因模型不同维持原有可见范围
- 库筛选 + 跨库表名模糊搜索（MySQL / PostgreSQL / GaussDB 走 `information_schema` 原生查询，其余库回退内存过滤）
- 表/视图结构查看与数据预览，结果网格支持排序、分页、单元格复制
- 分页条含总行数、首页 / 末页直达与页码快跳（总行数由服务端 `COUNT` 提供；Redis 为 KV 型无行级分页语义，仅保留上一页 / 下一页）
- 数据预览字段筛选（对齐 Navicat「Filter & Sort」构建器布局，内容查找统一走筛选）：条件窗格为「工具条（添加条件 / 应用筛选 / 清除筛选）+ 条件行」结构，条件行 = 复选框（启停条件）+ 字段下拉 + 操作符下拉（包含 / 等于 / 比较 / 开头 / 结尾 / 为 NULL / 为空 / 介于 / 在列表中及各自取反）+ 值输入 + 行间 AND/OR 下拉 + 删除；行间连接符逐行指定，混合 AND/OR 按左结合括号求值；列头漏斗对当前列快速添加条件（对某列内容做包含匹配即 Navicat 的按列内容筛选），原跨列「搜索字段内容」搜索框已移除（`/api/preview` 的 `search` 参数与适配器 `searchRows` 契约保留，仅浏览界面不再提供）；筛选态下分页与计数按匹配行数计；条件值一律走绑定参数，字段名经标识符校验与方言转义；Redis 不支持
- **多表页签（Navicat 式）**：树内点表即开为页签，可同时打开多张表切换查看；每个页签各自保留筛选条件、页码与已加载数据——切到别的表再切回，筛选与分页原样保持且不重新请求，只有点「清除筛选」或关闭页签才复位（关闭即丢弃该表的筛选与页码，重开为全新视图）；页签上以 ▽N 徽标标注该表已提交的筛选数；某表查询在途时切到别的表，响应仍并入该表页签（切回原样可见，不覆盖当前查看的表），切回再切走也不会丢掉该表的筛选结果；项目授权收窄时，非授权连接的页签整页关闭。跨表 JOIN 查询走 SQL 控制台
- 面包屑行显式给出当前位置（连接 / 库[.模式] / 表），表名旁标注类型后缀（视图等非普通表）与表注释
- **@库/表/字段/行引用**：@ 图标常显在名称之前（与对话内引用 chip 同序）——对象树库行 / 表行、面包屑库段 / 表名前、结构页字段名前、数据预览列名前；库行 / 面包屑库段 @ 点击即插入该库 `@database:<连接>/<库>`；表行 / 面包屑表名 @ 点击即插入该表 `@db:<连接>/<库>[/<模式>]/<表>`；字段在结构页**双击字段行**或在数据预览**双击列头**即插入 `@col:<连接>/<库>[/<模式>]/<表>/<列>`（字段行 / 列头的 @ 按钮等效）；行引用在数据预览**点开任一单元格后的详情栏**以 @ 图标点击即插入 `@row:<连接>/<库>[/<模式>]/<表>/<主键条件>`（条件为 `列=值`，多列用 `&` 连接，取自主键列值——mongo 取 `_id`；无主键表、Redis 与主键值被截断 / BLOB 时不提供行引用）。插入在对话输入框中为官方引用 chip 同款——仅显示 `@库名`（表为 `@表名`、字段为 `@表.列`、行为 `@表.主键条件`）的蓝色引用样式，发送时经注册的触发源 codec 还原为完整记号给模型；旧宿主缺引用通道时退化为纯文本记号，输入框提交中拒插才退化为复制（均带控制台诊断）；记号在对话文本中渲染为独立引用 chip，模型按工具说明直接用 `DatabaseManager` 的 query / preview / schema 实时读取该库、该表、该列或按主键条件定位该行

### SQL 控制台

Navicat 风格的右侧栏多标签编辑器（CodeMirror 6）：

- **多标签**：每标签独立保存 SQL、结果与历史（50 条上限，点击回填）
- **语法高亮与补全**：按方言自动切换（MySQL / PostgreSQL / SQLite / PL-SQL / T-SQL），表列元数据注入补全
- **快捷键**：`Ctrl/Cmd+Enter` 执行全部，`Ctrl/Cmd+Shift+Enter` 执行选中
- **格式化**：按方言调用 sql-formatter，解析失败回退原文
- **逐条执行**：客户端预分类读写语句，分别路由到查询与执行通道；ro 授权下写语句自动跳过并标注
- **批分隔符 `GO`**：支持 `GO` 与 `GO n`（sqlcmd 语义，`GO 0` / `GO 1` 均等同 1 次），重复上限 1000 次防放大
- **事务**：rw 授权下可开始 / 提交 / 回滚，服务端粘性连接；空闲 5 分钟自动回滚并审计
- **结果网格**：三态排序、每页 50 行、CSV / JSON 导出

### 数据传输

同类或跨类数据库之间的表数据搬运：

- **写入模式**：`insert`（追加）、`ignore`（跳过冲突）、`replace`（覆盖）、`truncate`（先清空）
- **自动建表**：目标表不存在时按源表结构生成 DDL
- **依赖顺序**：目标端已有外键关系时自动排序——删除/清空先处理子表、装载先处理父表；互为引用的表组按各库官方机制整组删除（装载顺序不保证，外键冲突如实报错）；被未选中表引用的目标表在覆盖删除时提前失败并给出明确提示
- **分页读取**：有序游标（keyset）/ 范围 / 偏移三种策略
- **进度与历史**：实时进度推送 + 按项目隔离的传输历史
- **传输配置**：按项目保存，自动保存、重启后回填、失效连接自动清空
- **中间类型模型**：异构列先归一化到统一中间类型再映射目标列，避免九库点对点转换
- **Redis envelope 降级**：Redis 以固定表 `__redis_keys` 参与，六列语义如下

| 列 | 语义 |
| --- | --- |
| `key` | 键名 |
| `type` | string / hash / list / set / zset / stream 等 |
| `ttl_ms` | 剩余 TTL 毫秒，无过期为 0 |
| `encoding` | `OBJECT ENCODING` 内存编码诊断值，与 `payload` 的序列化无关 |
| `payload` | 按类型展平的值，恒为 UTF-8 JSON 字符串 |
| `dump` | `DUMP` 的 RDB 序列化字节，仅同构 Redis 经 `RESTORE` 恢复用 |

### 连接导出 / 导入

一键把所有连接（含密码）导出为口令加密文件，用于跨机器迁移：

- scrypt 派生密钥 + AES-256-GCM 整体加密，文件打开无明文
- 口令最短 8 位，由服务端强制校验
- 导入时已存在的连接 id 一律跳过不覆盖，返回「已导入 / 跳过 / 失败」摘要

---

## 右侧栏

通过 DSH 官方右侧栏（`@deepseek-ai/dsh-client-ui-sidebar-right`）注册一个页签，不依赖任何第三方侧边栏。页签内含五个面板（中英双语）：

| 面板 | 用途 |
| --- | --- |
| 连接管理 | 新增 / 编辑 / 删除连接，卡片式自适应列表，单连接或一键测试连通性，导出导入 |
| 项目授权 | 为当前项目勾选各连接的 ro / rw，并按连接配置数据范围（读取范围按 库 / 模式(schema) / 表 逐级配置全部数据或部分数据） |
| 数据浏览 | 树形浏览库表、搜索、预览数据 |
| SQL 控制台 | 多标签编辑器、事务、历史、结果网格 |
| 数据传输 | 库表级数据迁移，批量 / 并行与写入模式可选，附传输日志 |

### 使用须知

两条都是官方右侧栏的契约行为，容易误判为插件缺陷：

- **未选择会话时，右侧栏不显示数据库面板。** 官方右侧栏的布局状态按会话 id 键控，没有会话就没有停靠面，也就没有入口卡片与页签——先选一个会话再展开右侧栏。
- **若当前 DSH 就绪的入口卡片只有一个，「+」新建格会直接打开数据库页签而不是引导页。** 这是官方默认页规则，不是跳过引导页的异常。

---

## 安全模型

| 层次 | 机制 |
| --- | --- |
| 存储 | 密码与完整 URL 存 `secrets.json`（0600），永不返回给模型，返回给界面的连接信息密码一律脱敏为 `***` |
| 授权 | 项目级 ro / rw 白名单，未授权即拒绝 |
| 数据锁 | 项目×连接的数据范围白名单（库/模式(schema)/表，读取范围「全部数据/部分数据」逐级可配、表级最优先）+ 部分数据表行级约束（日期窗口 / 按天冻结抽样 / 50 行上限与禁翻页），全部数据表放开翻页与自由 SQL 读取；AI 工具与右侧栏共用同一服务端闸门，越权返回 DATA_DENIED |
| 语句级 | 风险分级（danger / warning / none）+ 一次性确认 |
| 只读强制 | MySQL / PostgreSQL 走会话级 `SET TRANSACTION READ ONLY`；SQL Server 退化为应用层五道闸门 |
| 传输加密 | 默认优先明文建连，仅当服务器强制加密时升级；详见「传输加密」 |
| 模型出口 | 模型工具默认 `balanced`：query/preview/run_script 结果中非敏感列原样返回（对象/JSON 保留结构），内置敏感列（password/phone/email/id_card/bank_card 等）默认 `***`；可用 rules 显式配置列级 token/mask/allow/hide；`strict`（全部令牌化）、`allowlist`（仅显式放行非敏感列）为显式更严模式，`off` 仅显式配置并审计；schema 的 default/comment 与 list_connections 元数据最小化；结果按 maxRows=200/maxBytes=262144/maxCellChars=4096 截断 |
| 错误与日志脱敏 | 连接串解析、驱动错误、工具/HTTP 返回错误文案均脱敏（唯一键回显值、失败行、URL 凭据、手机号/邮箱/JWT 等）；audit.jsonl / transfer-log.jsonl 落盘前脱敏 SQL 字面量、筛选/搜索值、错误与 lastKey（存哈希），文件权限 0600（POSIX best-effort） |
| 数据锁残余 | 部分数据/规则表拒绝写语句 `RETURNING`/`OUTPUT` 回读；scoped 下拒绝 `SET`/`RESET`/`ALTER SESSION` 等会话状态语句；Mongo distinct 按上限截断 |
| 自动下载 | Oracle Instant Client 自动下载只访问写死的 download.oracle.com 官方 https 地址，仅在 thin 被老服务器拒绝且本机无可用客户端时触发；信任锚为 Oracle CDN 的 TLS，不做额外哈希校验 |
| 脚本隔离 | 独立子进程 + vm 沙箱 + 60 秒强杀 + 仅注入 db 句柄 |

**SQL Server 的 ro 强度弱于 MySQL / PostgreSQL**：SQL Server 没有等价的会话级只读语句，ro 授权下由应用层五道拦截兜底——首词白名单、拒绝多语句、拒绝 `SELECT ... INTO`、拒绝 `WITH ... (INSERT|UPDATE|DELETE|MERGE)`、拒绝 `OPENQUERY` / `OPENROWSET` / `OPENDATASOURCE`。这仍是应用层拦截，需要数据库侧强隔离时请为连接配置只读账号。

**模型上下文与记忆边界**：工具结果会作为 tool result 进入当前会话，宿主可能持久化会话、生成摘要/标题，记忆插件也可能捕获 user/assistant 消息。`dsh-db-tool` 通过模型出口网关阻断真实值（令牌 TTL 默认 10 分钟，绑定项目+连接；授权/连接变更或服务关闭即失效；令牌仅可放在 `params` 绑定参数回填，SQL 文本内不解引用；`dbtok_` 不可写入记忆/文件）。数据锁只决定「能读哪些表/行」，不是输出或记忆保护；需要更强隔离时请配合宿主/记忆策略与数据库侧最小权限账号。

### 传输加密

**默认可连即可，不强制加密。** SQL Server 默认 `encrypt=auto`：先不带加密建连；仅当服务器**强制加密**时报错，才升级到加密并信任其证书重试一次——只重试一次，只针对这一种原因，显式写 `encrypt` 时不重试。达梦同理：仅当服务器协商了本机 OpenSSL 已移除的加密算法（`[6071]`）时，才关闭通信加密重试一次。

**明文是这条策略的代价**：SQL Server 的 `auto` / `encrypt=false` 与达梦的 `loginEncrypt=false` 都会以明文传输账号密码与查询结果。可信内网无妨；跨公网或不可信网段请显式要求加密，并解决随之而来的证书或算法问题。

---

## 安装

**运行环境**：Node.js ≥ 22（部分数据库驱动要求）；DSH 宿主需提供官方右侧栏。

```bash
# npm（推荐，请钉当前版本号，@latest 会因 release-age 校验回落旧版）
dsh plugin --profile desktop add dsh-db-tool@<版本号> --registry=https://registry.npmjs.org/

# GitHub 源码
dsh plugin --profile web add "dsh-db-tool@github:mengqi1436/dsh-db-tool"

# 本地开发
dsh plugin --profile web add "link:/path/to/dsh-db-tool"
```

桌面端若 `dsh` 命令不在 PATH：打开菜单栏点 **Manage dsh command** 注册。安装完成后重启 DSH 桌面端加载插件。

**关于 oracledb**：其安装脚本会被 pnpm 默认拦截，首次安装会报告失败。在 DSH 插件安装界面点 **Allow these scripts and retry** 即可完成——该脚本仅做 Node 版本检查与横幅打印，批准会持久化到 profile。

**Oracle Instant Client 本机发现与自动下载**：连接 TNS 协议过低的老服务器（报 NJS-138）时，插件按序尝试零配置出口——① 本机已装客户端自动发现（含 Navicat 安装目录自带的 OCI——直接复用本机已装的客户端，即「Navicat 的方式」的本机实现；以及 `C:\oracle` 等常见 Instant Client 目录）；② 系统已装 Instant Client（PATH/LD_LIBRARY_PATH）；③ 从 Oracle 官方地址（download.oracle.com，免登录）下载 19c basiclite 到数据目录 `oci/`，下载一次长期复用，多台电脑各自完成一次下载即可。自动下载遵循 `HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY` 环境变量（本地代理场景）。成功启用过 Thick 的连接会被记住，重启宿主后优先以 Thick 直连、不受其它连接先后影响。下载路径覆盖官方发布过 19c 客户端的平台（Windows / Linux x64、Linux arm64、macOS x64；Apple Silicon 无 19c 客户端，不支持此自动路径）；Windows 需系统已装 VC++ 2017+ 运行库。Thick 模式下客户端版本下限 19、服务器版本下限 11.2 由驱动与互操作矩阵决定；更老服务器仍需手动提供匹配的客户端。

**前端挂载位置**：数据库面板挂在 DSH 自带的右侧栏上，不需要额外安装任何侧边栏插件；`dsh.client.inject` 已声明 `@deepseek-ai/dsh-client-ui-sidebar-right` 作为加载前置。

### ZCode 插件形态

本仓库同时是 ZCode 插件：仓库根的 `marketplace.json` 为本地市场清单，`.zcode-plugin/plugin.json` 为插件清单（MCP server 名 `dsh-db-tool`）。

- **构建**：`npm run build:mcp` 产出 `dist-mcp/`（server 单文件 bundle、script 沙箱 worker、驱动加载自检），与 DSH 形态的 `dist/` 互不影响；`npm pack` 发布内容不含任何 ZCode 形态文件。
- **安装**：构建后在 ZCode「设置 → 插件 → 添加市场」选择仓库根的 `marketplace.json`（市场名 `dsh-db-tool-market`），再安装 `dsh-db-tool` 插件（安装 = 目录复制，`dist-mcp/` 随磁盘内容进入插件缓存）。
- **启动器路径**：插件清单 `.zcode-plugin/plugin.json` 中 MCP server 的启动命令按发布者本机的 ZCode 安装路径配置（`command` 与 `args` 前两项指向 ZCode 可执行文件与其 CLI 入口脚本）。在其他机器或其他 ZCode 安装路径上安装前，需先把这两处改成实际路径，否则 MCP server（`DatabaseManager` / `DbToolApi`）无法启动。定位本机路径：ZCode 安装目录即 `ZCode.exe` 所在目录（Windows 可在快捷方式属性或任务管理器里查看完整路径），启动器 `zcode.cjs` 在安装目录的 `resources/glm/` 下。
- **能力形态**：ZCode 侧是 MCP 工具 + skill 手册，没有右侧栏面板。数据库业务操作（查询/写/结构/预览/脚本）走 `DatabaseManager` 工具；连接管理与只读状态端点经 `DbToolApi` 工具（白名单桥）。
- **数据共享**：数据目录与 DSH 形态共享（`<我的文档>/DSH/db-tool`）——连接、凭据、项目授权一处配置两宿主可用。
- **授权不经模型**：项目授权（ro/rw）与数据锁只能在 DSH 面板操作，或由用户手动编辑 `grants.json`；未授权项目的业务操作返回 `UNAUTHORIZED_PROJECT` 属预期。

---

## 数据存放

`<我的文档>/DSH/db-tool/`（目录权限 0700；与传输日志同根，用户可直接打开查看）：

| 文件 | 内容 |
| --- | --- |
| `connections.json` | 连接定义（`urlSafe` 中密码脱敏为 `***`） |
| `secrets.json` | 0600，密码与完整 URL，永不返回给模型 |
| `grants.json` | 项目授权与数据锁（归一化路径 → connId → ro / rw + 数据范围 dataScope） |
| `transfer-config.json` | 0600，数据传输页按项目的连接与选项配置 |
| `audit.jsonl` | 追加式审计日志，每行一条 JSON |
| `oci/` | 自动下载的 Oracle Instant Client 与 thick 连接优先标记（老服务器 Thick 连接用；可整目录删除，下次连接自动重新下载） |

同级还有 `transfer-log.jsonl`（传输过程日志与历史）。路径解析优先级：显式注入（测试）> `DSH_DB_TOOL_DIR` > `<我的文档>/DSH`。「我的文档」在 Windows 下由 Shell API 解析，自动跟随重定向（OneDrive 等）；非 Windows 走 `XDG_DOCUMENTS_DIR` 或 `~/Documents`。旧版本存放于 `$DSH_HOME/db-tool/` 的数据在首次启动时按文件粒度迁移（目标已存在则跳过，旧文件保留不删）。

---

## 开发

```bash
npm install
npm run build        # 编译 + 生成 vendor bundle（mongodb / sqlserver / codemirror）
npm test             # vitest 全量
npm run typecheck    # tsc --noEmit
```

真机冒烟测试由环境变量门控，设置了才运行：

```
DBT_TEST_MYSQL_URL / DBT_TEST_PG_URL / DBT_TEST_REDIS_URL / DBT_TEST_DM_CONNECT
DBT_TEST_MONGO_URL / DBT_TEST_ORACLE_CONNECT / DBT_TEST_SQLSERVER_URL
```

CI 见 [`.github/workflows/ci.yml`](.github/workflows/ci.yml)：Node 22 与 24 两档，跑 `npm ci → build → typecheck → test`。

### 目录结构

```
lib/          插件主体
  adapters/   9 种数据库适配器 + 传输实现
  store/      连接/授权/审计/密钥存储
  guard/      语句风险分级
  manager.ts  业务编排（授权、分派、确认、审计）
  http/       右侧栏 HTTP 路由
  script/     run_script 沙箱与子进程
client/       右侧栏单文件产物
skills/       db-admin skill
scripts/      构建与工具脚本
patches/      DSH 宿主热修复补丁
tests/        vitest（离线 mock + 真机门控）
assets/       功能流程图
vendor/       驱动与编辑器 bundle（构建产物，发布时收录）
```

---

## 贡献者

感谢所有把修复真正推进到 `master` 的外部贡献者，逐条记录见 [CONTRIBUTORS.md](CONTRIBUTORS.md)：

- [a19920714liou](https://github.com/a19920714liou) — [PR #1](https://github.com/mengqi1436/dsh-db-tool/pull/1)：ro 连接钩子卡死 + Windows 路径大小写授权错位
- [weicy98](https://github.com/weicy98) — [PR #12](https://github.com/mengqi1436/dsh-db-tool/pull/12)：达梦 DM 通信加密为 DES_CFB 时的连接失败

欢迎提交缺陷修复与适配器支持，提交约定见 [CONTRIBUTORS.md](CONTRIBUTORS.md#贡献方式)。

---

## 许可证

[Apache License 2.0](LICENSE) © 2026 mengqi1436

可自由商用、修改、分发与再许可，需保留版权与许可声明，修改过的文件需标注改动；附带的专利授权不可撤回，但对本作品发起专利诉讼时终止。
