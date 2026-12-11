window.__ModuleLoader__.load({
	id: "dsh-db-tool",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		const React = require("react");

		/* ============================================================
		 * dsh-db-tool 右侧栏客户端
		 * 形态与 dsh-ssh-tunnel 一致：单文件 __ModuleLoader__ 模块，
		 * exports.inject / exports.apply(ctx) 由 DSH web 宿主加载，
		 * 经 DSH 官方右侧栏（@deepseek-ai/dsh-client-ui-sidebar-right）
		 * 的 sidebarRightTabs + slots 两段式注册页签，不依赖第三方侧边栏。
		 * ============================================================ */

		// --- i18n（ctx.locale 注册 + useSyncExternalStore 订阅语言切换）---
		// i18n 字典/HTTP 封装/CSS/对话框均无单元断言，仅变异下方纯函数层（Stryker 区段指令需精确匹配，不得带后缀文本）
	// Stryker disable all
	const LOCALE_NS = "dbTool";
		const zh = {
			tabTitle: "数据库",
			tabDesc: "多库连接管理、项目授权、数据浏览与 SQL 控制台",
			tabUnavailable: "页签尚未就绪，请切换页签后重试",
			projectLabel: "项目: {path}",
			pluginVersion: "插件版本",
			projectUnbound: "未识别当前项目路径，请在下方填写工作区绝对路径",
			projectPathPlaceholder: "工作区绝对路径（如 E:\\Code\\my-app）",
			viewManage: "连接管理",
			viewGrants: "项目授权",
			viewBrowse: "数据浏览",
			viewConsole: "SQL 控制台",
			viewTransfer: "数据传输",
			viewTransferLog: "传输日志",
			tlogEmpty: "暂无传输日志",
			tlogAuto: "自动刷新",
			tlogClear: "清除日志",
			tlogClearConfirm: "确定清除全部传输日志？",
			tlogTypeStart: "开始",
			tlogTypeTable: "表",
			tlogTypeProgress: "进度",
			tlogTypeFinish: "完成",
			trSource: "源连接",
			trTarget: "目标连接",
			trTables: "数据库对象",
			trGroupTable: "表",
			trGroupCollection: "集合",
			trGroupView: "视图",
			trGroupOther: "其他",
			trSelectAll: "全选",
			trClear: "清空",
			trWriteMode: "写入模式",
			trModeInsert: "插入（冲突报错）",
			trModeIgnore: "跳过重复",
			trModeReplace: "覆盖（按主键）",
			trModeTruncate: "清空后写入（危险）",
			trBatchSize: "每批行数",
			trTableConcurrency: "表级并行",
			trShardConcurrency: "分片并行",
			trStart: "开始传输",
			trCancel: "取消任务",
			trProgress: "传输进度",
			trStatus: "状态",
			trRows: "已写入行数",
			trShards: "分片",
			trFailures: "失败清单",
			trStatusRunning: "进行中",
			trStatusDone: "已完成",
			trStatusFailed: "有失败",
			trStatusCancelled: "已取消",
			trStatusPending: "排队中",
			trxOverwrite: "覆盖已有表结构（删除重建，危险）",
			trxOverwriteHint: "已存在的目标表将被删除重建，其中数据全部丢失",
			trHistory: "传输历史",
			trHistoryClear: "清除历史",
			trHistoryClearConfirm: "确定清除当前项目的全部传输历史？",
			trHistoryEmpty: "暂无历史记录",
			trSameConn: "源与目标上下文相同，请更改库或模式",
			trLoadingTables: "加载表清单…",
			// 数据传输（Navicat 式双栏）
			trxSource: "源",
			trxTarget: "目标",
			trxConn: "连接:",
			trxDatabase: "数据库:",
			trxSchema: "模式:",
			trxInfo: "信息",
			trxConnType: "连接类型",
			trxConnName: "连接名称",
			trxHost: "主机",
			trxPort: "端口",
			trxServerVer: "服务器版本",
			trxNoDbLevel: "默认上下文",
			trxPickSource: "请选择源连接以加载表清单",
			trxSelectedCount: "已选 {n} 项",
			trxOptions: "传输选项",
			trxArrowLabel: "传输方向：源到目标",
			trxPickTable: "请至少勾选一张表",
			trxLoadDbsFail: "库清单加载失败",
			footerHint: "管理在此侧栏；业务操作要求当前项目已获得对应连接的授权。",
			// 连接管理
			newConn: "新建连接",
			editConn: "编辑连接",
			noConns: "还没有连接，点击「新建连接」添加。",
			needProjectPath: "项目路径为空，数据浏览不可用：请在顶部输入框填写当前项目的绝对路径（如 E:\\Code\\my-app）后重试。",
			connName: "名称 / 别名",
			connId: "连接 ID",
			urlMode: "URL 方式",
			fieldsMode: "分字段方式",
			url: "连接 URL（密码将自动拆入密钥存储）",
			urlUser: "用户名（可选，自动注入 URL）",
			urlPassword: "密码（可选，自动注入 URL；留空保持已存）",
			fieldsHost: "主机地址",
			fieldsHostInstance: "主机地址（命名实例填 主机\\实例名，无需端口）",
			fieldsPort: "端口",
			fieldsUser: "用户名",
			fieldsPassword: "密码",
			passwordSaved: "已保存（留空保持不变）",
			fieldsDatabase: "数据库名",
			fieldsInitialDatabase: "初始数据库",
			fieldsService: "服务名",
			fieldsSid: "SID",
			fieldsServiceType: "连接标识类型（服务名/SID）",
			fieldsOciLibDir: "OCI 库路径（Oracle Instant Client 目录，如 /opt/oracle/instantclient_19_19 或 C:\\oracle\\instantclient_19_19）",
			ociHint: "服务器报 NJS-138（Thin 模式不支持该服务器版本，Navicat 走 OCI 可连）时填写本机 Oracle Instant Client 目录启用 Thick 模式；库位数须与宿主一致，客户端版本需兼容服务器版本。",
			fieldsTlsMinVersion: "最低 TLS 版本（连老实例报协议族错误时才需要下探）",
			tlsMinDefault: "默认（TLSv1.2）",
			fieldsEncrypt: "加密",
			encryptAuto: "自动（推荐）",
			// 原「默认（请求加密）」空值项已由 auto 取代；本键现在是 value=true 的文案（强制加密）
			encryptDefault: "强制加密",
			encryptOff: "不主动加密（encrypt=false）",
			encryptStrict: "严格加密 TDS 8.0（strict）",
			fieldsTrustCert: "信任服务器证书（跳过证书校验）",
			fieldsServerName: "证书校验用名称（用 IP 连接但证书签给域名时填）",
			fieldsCaCert: "受信 CA（PEM 文件路径或证书文本，推荐）",
			tlsHint: "证书类错误请装 CA（推荐）或勾选信任证书；协议版本类错误请下探最低 TLS 版本。两者解法不同，不能互相替代。",
			// 连接配置弹窗（Navicat 式：标题栏 + 左导航页签「常规/SSL/高级」+ 底部「测试连接」操作条）
			connTabGeneral: "常规",
			connTabSsl: "SSL",
			connTabAdvanced: "高级",
			connFormSections: "连接配置分区",
			testConnection: "测试连接",
			dialogClose: "关闭",
			sslHintGeneric: "开启加密传输；握手与证书校验策略沿用该库适配器默认值，细粒度参数可通过连接 URL 配置。",
			advancedIdHint: "连接 ID 是项目授权与审计引用的稳定键：编辑态不可修改，新建留空自动生成。",
			ssl: "启用 SSL",
			test: "测试",
			testing: "测试中…",
			testOk: "连接成功",
			testFail: "连接失败",
			// 一键测试：一次点击测完全部连接，卡片各自亮连通状态
			testAll: "一键测试",
			testAllDone: "一键测试完成：{ok} 个成功，{fail} 个失败",
			edit: "编辑",
			trRefresh: "刷新（重新拉取已展开的库/模式/表）",
			delete: "删除",
			deleteConnConfirm: "确定删除连接「{name}」？将级联删除其密钥与所有项目的授权。",
			fieldKind: "数据库类型",
			requiredMark: "（必填）",
			deleteConnTitle: "删除连接",
			auditShort: "审计日志",
			noConnsGuide: "还没有连接，先添加一个，再授权给项目使用。",
			addConn: "添加连接",
			confirmParams: "参数",
			grantModeGroup: "{name} 授权模式",
			save: "保存",
			cancel: "取消",
			saving: "保存中…",
			idAutoHint: "留空则自动生成",
			auditTitle: "操作审计（最近 {n} 条）",
			auditEmpty: "当前项目暂无审计记录",
			auditTime: "时间",
			auditAction: "操作",
			auditConn: "连接",
			auditDetail: "详情",
			auditDenied: "拒绝",
			auditConfirmed: "已确认",
			// 连接导出/导入（口令加密备份）
			exportConns: "导出",
			importConns: "导入",
			passphrase: "口令",
			passphraseHint: "8 位以上，仅本次导出/导入使用",
			exportDone: "已导出 {n} 条连接",
			importResult: "已导入 {i} 条，跳过 {s} 条",
			importPartialFail: "部分失败：成功 {i} 条，跳过 {s} 条，失败 {f} 条",
			importDecryptFail: "口令错误或文件已损坏",
			pickFile: "选择文件",
			// 授权
			grantsHint: "为当前项目授权连接。只读=仅查询/浏览，读写=允许执行语句与脚本。未授权的连接在业务操作中一律拒绝。",
			grantsEmptyHint: "当前项目尚未授权任何连接，在下方每张卡片选择「只读」或「读写」即可完成授权。",
			grantsSummary: "已授权 {granted}/{total} 个连接",
			modeBadgeRo: "只读",
			modeBadgeRw: "读写",
			modeNone: "未授权",
			modeRo: "只读",
			modeRw: "读写",
			scopeSegLabel: "数据范围",
			scopeAll: "全部数据",
			scopeScoped: "部分数据",
			scopeEditHint: "勾选可见库；读取范围按 库 → 模式(schema) → 表 逐级可配（表级最优先）：「全部数据」表放开翻页/总数/自由 SQL 读取，「部分数据」（缺省）单次最多 50 行、不支持翻页。表可另设日期筛选（仅窗口内行）或随机抽取（≤50 行、按天冻结）；部分数据表的自由 SQL 读取与传输源被拒。",
			scopeModeFull: "全部数据",
			scopeModePartial: "部分数据",
			scopeSchemaLabel: "模式",
			scopeSchemaHint: "按模式（schema）配置读取范围，表级可再单独覆盖；PG/GaussDB/SQL Server 三层命名专用",
			scopeDatabases: "库",
			scopeTableToggle: "表级白名单",
			scopeRuleDate: "日期筛选",
			scopeRuleSample: "随机抽取",
			scopeDateColumn: "日期列",
			scopeFrom: "起",
			scopeTo: "止",
			scopeDaysPlaceholder: "如 30（与起止二选一）",
			scopeSave: "保存范围",
			scopeCancel: "取消",
			scopeLoading: "加载库清单…",
			scopeRedisUnsupported: "Redis 连接不支持部分数据模式",
			scopeEmptyDb: "至少勾选一个库",
			lockedBadge: "数据锁",
			lockedDateBadge: "数据锁·日期",
			lockedSampleBadge: "数据锁·抽样",
			lockedPagerHint: "锁内表：单次最多 50 行，不支持翻页",
			// 浏览
			noDatabases: "无可用数据库",
			dbFilterAll: "全部库",
			dbFilterLabel: "按库筛选",
			searchPlaceholder: "模糊搜索表名，回车执行",
			searchGo: "搜索",
			searchBack: "返回目录树",
			searchResults: "搜索结果",
			searchEmpty: "没有匹配的表",
			noSchemas: "无模式",
			noTables: "无表",
			defaultDb: "默认库",
			loadFailed: "加载失败",
			structure: "结构",
			preview: "数据预览",
			column: "列名",
			dataType: "类型",
			nullable: "可空",
			keyCol: "键",
			defaultVal: "默认值",
			comment: "注释",
			nextPage: "下一页",
			prevPage: "上一页",
			pageInfo: "第 {page} 页（每页 50 行）",
			jumpPrefix: "第",
			jumpSuffix: "/ {last} 页",
			firstPage: "首页",
			lastPage: "末页",
			pageTotal: "共 {n} 行",
			pageMatch: "匹配 {n} 行",
			pageJumpAria: "跳转到指定页",
			cellSearchClear: "清除",
			searchNoMatch: "无匹配数据",
			// 字段筛选（Navicat「Filter & Sort」对齐：逐字段条件 + 多字段联合）
			cellFilterAdd: "筛选此字段",
			filterTitle: "筛选",
			filterAddCondition: "添加条件",
			filterApply: "应用筛选",
			filterClear: "清除筛选",
			filterLogicAria: "条件间逻辑",
			filterLogicAnd: "且（AND）",
			filterLogicOr: "或（OR）",
			filterValuePlaceholder: "筛选值",
			filterValue2Placeholder: "筛选上界",
			filterInHint: "多个值用英文逗号分隔",
			filterValuesTitle: "按值筛选",
			filterValuesCount: "已选 {n} 项",
			filterValuesLoading: "取值中…",
			filterValuesOpen: "按值筛选",
			filterRowEnable: "启用此条件",
			filterOpContains: "包含",
			filterOpNotContains: "不包含",
			filterOpBeginWith: "开头为",
			filterOpNotBeginWith: "开头不是",
			filterOpEndWith: "结尾为",
			filterOpNotEndWith: "结尾不是",
			filterOpIsNull: "为 NULL",
			filterOpIsNotNull: "不为 NULL",
			filterOpIsEmpty: "为空字符串",
			filterOpIsNotEmpty: "不为空字符串",
			filterOpBetween: "介于",
			filterOpNotBetween: "不介于",
			filterOpIn: "在列表中",
			filterOpNotIn: "不在列表中",
			previewTruncated: "结果已截断",
			browseDialogTitle: "{conn} / {db} / {table}",
			close: "关闭",
			emptyStructure: "暂无字段信息",
			emptyData: "暂无数据",
			retry: "重试",
			selectTableHint: "在上方对象树选择表后查看数据",
			browseCrumbEmpty: "未选择表",
			browseNoGrant: "当前项目没有已授权的连接。数据浏览只显示已授权的连接，未授权的连接已隐藏。",
			browseGoGrants: "前往授权",
			browseHiddenGrant: "已隐藏 {n} 个未授权连接",
			mentionHint: "把当前表以 @db: 引用插入对话输入框，发送后助手可直接读取该表数据",
			mentionDbHint: "把当前库以 @database: 引用插入对话输入框，发送后助手可直接浏览该库结构",
			mentionRowHint: "把当前行以 @row: 引用插入对话输入框，发送后助手可按主键条件定位该行数据",
			mentionColHint: "把该字段以 @col: 引用插入对话输入框，发送后助手可直接读取该列的结构与数据",
			mentionColDblHint: "双击插入该字段的 @col: 引用",
			mentionCopied: "对话输入框暂不可插入，引用已复制，请粘贴到对话",
			objects: "对象树",
			// 单元格底部详情栏（Navicat 式就地写回）
			cellValue: "完整值",
			copyBtn: "复制",
			copied: "已复制",
			setNull: "设为 NULL",
			cellSaving: "保存中…",
			readOnlyRo: "只读授权，不可编辑",
			noPkHint: "该表无主键，不支持就地编辑",
			truncatedNoEdit: "值已截断显示，就地编辑可能覆盖数据，请改用 SQL 控制台",
			blobNoEdit: "二进制值不支持就地编辑",
			redisTypeRo: "Redis 该类型不支持就地编辑",
			// SQL 控制台
			modeScript: "脚本",
			run: "执行",
			running: "执行中…",
			sqlPlaceholder: "输入 SQL / 命令…（Redis: [\"GET\",\"key\"]；Mongo: {\"find\":\"users\",\"filter\":{}}）",
			// SQL 控制台（多标签重构）：标签 / 工具 / 预分类 / 事务 / 历史
			modeSql: "SQL",
			newTab: "新建标签",
			closeTab: "关闭标签页",
			queryTab: "查询 {n}",
			runSelection: "执行选中",
			formatSql: "格式化",
			skippedRo: "已跳过（只读授权）",
			locate: "定位",
			historyTitle: "历史",
			historyEmpty: "暂无历史",
			txBegin: "开始事务",
			txCommit: "提交事务",
			txRollback: "回滚事务",
			txActive: "事务进行中",
			txInline: "事务内",
			txDefaultDbOnly: "事务绑定连接默认库：请先清空库选择",
			routeQuery: "查询",
			routeExec: "写入",
			routeScript: "脚本",
			// 视图状态与控制台（T2）
			selectConn: "选择连接…",
			copyFailed: "复制失败",
			scriptPlaceholder: "输入 JS 脚本（vm 沙箱，含 db 助手对象）…",
			paramsJson: "查询参数（JSON 数组，可选；多语句时每条共用同一组参数）",
			rowsResult: "{n} 行",
			execResult: "受影响 {n} 行",
			needConfirmTitle: "危险操作确认",
			dangerLevel: "风险等级",
			reason: "原因",
			confirmRun: "确认执行",
			confirmCancel: "取消",
			confirmHint: "该语句经服务端判定为危险操作，需人工确认后才执行（确认凭据 5 分钟内有效）。",
			cancelled: "已取消",
			// 通用
			error: "错误",
			ok: "操作完成",
		};
		const en = {
			tabTitle: "Databases",
			tabDesc: "Connection management, project grants, data browse and a SQL console",
			tabUnavailable: "This tab is not ready yet; switch tabs and try again",
			projectLabel: "Project: {path}",
			pluginVersion: "Plugin version",
			projectUnbound: "Cannot detect current project path; enter the workspace absolute path below",
			projectPathPlaceholder: "workspace absolute path (e.g. /home/me/my-app)",
			viewManage: "Connections",
			viewGrants: "Project Access",
			viewBrowse: "Browse",
			viewConsole: "SQL Console",
			viewTransfer: "Data Transfer",
			viewTransferLog: "Transfer Log",
			tlogEmpty: "No transfer log yet",
			tlogAuto: "Auto refresh",
			tlogClear: "Clear log",
			tlogClearConfirm: "Clear all transfer log?",
			tlogTypeStart: "Start",
			tlogTypeTable: "Table",
			tlogTypeProgress: "Progress",
			tlogTypeFinish: "Finish",
			trSource: "Source connection",
			trTarget: "Target connection",
			trTables: "Database objects",
			trGroupTable: "Tables",
			trGroupCollection: "Collections",
			trGroupView: "Views",
			trGroupOther: "Other",
			trSelectAll: "Select all",
			trClear: "Clear",
			trWriteMode: "Write mode",
			trModeInsert: "Insert (error on conflict)",
			trModeIgnore: "Skip duplicates",
			trModeReplace: "Replace (by primary key)",
			trModeTruncate: "Clear then write (dangerous)",
			trBatchSize: "Batch size",
			trTableConcurrency: "Table parallelism",
			trShardConcurrency: "Shard parallelism",
			trStart: "Start transfer",
			trCancel: "Cancel task",
			trProgress: "Transfer progress",
			trStatus: "Status",
			trRows: "Rows written",
			trShards: "Shards",
			trFailures: "Failures",
			trStatusRunning: "Running",
			trStatusDone: "Done",
			trStatusFailed: "Failed",
			trStatusCancelled: "Cancelled",
			trStatusPending: "Pending",
			trxOverwrite: "Overwrite existing table structure (drop & recreate, dangerous)",
			trxOverwriteHint: "Existing target tables will be dropped and recreated; their data will be lost",
			trHistory: "Transfer History",
			trHistoryClear: "Clear history",
			trHistoryClearConfirm: "Clear all transfer history for this project?",
			trHistoryEmpty: "No history yet",
			trSameConn: "Source and target share the same context; pick a different database or schema",
			trLoadingTables: "Loading tables…",
			// Data transfer (Navicat-style two columns)
			trxSource: "Source",
			trxTarget: "Target",
			trxConn: "Connection:",
			trxDatabase: "Database:",
			trxSchema: "Schema:",
			trxInfo: "Information",
			trxConnType: "Type",
			trxConnName: "Name",
			trxHost: "Host",
			trxPort: "Port",
			trxServerVer: "Server version",
			trxNoDbLevel: "Default context",
			trxPickSource: "Pick a source connection to load tables",
			trxSelectedCount: "{n} selected",
			trxOptions: "Transfer options",
			trxArrowLabel: "Transfer direction: source to target",
			trxPickTable: "Select at least one table",
			trxLoadDbsFail: "Failed to load databases",
			footerHint: "Manage here in the sidebar; business operations require a project grant on the connection.",
			newConn: "New Connection",
			editConn: "Edit Connection",
			noConns: "No connections yet. Click \"New Connection\" to add one.",
			needProjectPath: "Project path is empty and browsing is unavailable: enter the current project's absolute path in the input above (e.g. /home/me/my-app), then retry.",
			connName: "Name / alias",
			connId: "Connection ID",
			urlMode: "URL",
			fieldsMode: "Fields",
			url: "Connection URL (password moved to secrets automatically)",
			urlUser: "Username (optional, injected into URL)",
			urlPassword: "Password (optional, injected into URL; blank keeps saved)",
			fieldsHost: "Host",
			fieldsHostInstance: "Host (named instance: host\\instance, no port needed)",
			fieldsPort: "Port",
			fieldsUser: "User",
			fieldsPassword: "Password",
			passwordSaved: "Saved (leave blank to keep)",
			fieldsDatabase: "Database",
			fieldsInitialDatabase: "Initial database",
			fieldsService: "Service Name",
			fieldsSid: "SID",
			fieldsServiceType: "Connect identifier type (service name/SID)",
			fieldsOciLibDir: "OCI library path (Oracle Instant Client directory, e.g. /opt/oracle/instantclient_19_19 or C:\\oracle\\instantclient_19_19)",
			ociHint: "Fill this in when the server reports NJS-138 (Thin mode does not support that server version; Navicat connects via OCI) to enable Thick mode with a local Oracle Instant Client directory. The library bitness must match the host, and the client version must be compatible with the server.",
			fieldsTlsMinVersion: "Minimum TLS version (lower it only when an old instance reports a protocol error)",
			tlsMinDefault: "Default (TLSv1.2)",
			fieldsEncrypt: "Encryption",
			encryptAuto: "Automatic (recommended)",
			encryptDefault: "Mandatory encryption",
			encryptOff: "Optional (encrypt=false)",
			encryptStrict: "Strict TDS 8.0 (strict)",
			fieldsTrustCert: "Trust server certificate (skip certificate validation)",
			fieldsServerName: "Name to validate (set when connecting by IP but the certificate names a host)",
			fieldsCaCert: "Trusted CA (PEM file path or certificate text, recommended)",
			tlsHint: "Certificate errors: install the CA (recommended) or trust the certificate. Protocol-version errors: lower the minimum TLS version. These are different fixes and cannot substitute for each other.",
			// Connection dialog (Navicat-style: title bar + left nav tabs General/SSL/Advanced + footer Test Connection)
			connTabGeneral: "General",
			connTabSsl: "SSL",
			connTabAdvanced: "Advanced",
			connFormSections: "Connection sections",
			testConnection: "Test Connection",
			dialogClose: "Close",
			sslHintGeneric: "Enables encrypted transport; handshake and certificate policy follow this adapter's defaults, fine-grained parameters can be set via the connection URL.",
			advancedIdHint: "The connection ID is the stable key referenced by project grants and audit: it cannot change when editing; leave blank to auto-generate when creating.",
			ssl: "Enable SSL",
			test: "Test",
			testing: "Testing…",
			testOk: "Connection OK",
			testFail: "Connection failed",
			testAll: "Test all",
			testAllDone: "Test all done: {ok} passed, {fail} failed",
			edit: "Edit",
			trRefresh: "Refresh (reload expanded databases/schemas/tables)",
			delete: "Delete",
			deleteConnConfirm: "Delete connection \"{name}\"? Its secrets and all project grants will be removed.",
			fieldKind: "Database type",
			requiredMark: " (required)",
			deleteConnTitle: "Delete Connection",
			auditShort: "Audit log",
			noConnsGuide: "No connections yet — add one first, then grant it to your project.",
			addConn: "Add Connection",
			confirmParams: "Params",
			grantModeGroup: "Access mode for {name}",
			save: "Save",
			cancel: "Cancel",
			saving: "Saving…",
			idAutoHint: "leave empty to auto-generate",
			auditTitle: "Audit (last {n})",
			auditEmpty: "No audit entries for this project",
			auditTime: "Time",
			auditAction: "Action",
			auditConn: "Conn",
			auditDetail: "Detail",
			auditDenied: "denied",
			auditConfirmed: "confirmed",
			exportConns: "Export",
			importConns: "Import",
			passphrase: "Passphrase",
			passphraseHint: "8+ characters, used only for this export/import",
			exportDone: "Exported {n} connection(s)",
			importResult: "Imported {i}, skipped {s}",
			importPartialFail: "Partial failure: {i} imported, {s} skipped, {f} failed",
			importDecryptFail: "Wrong passphrase or corrupted file",
			pickFile: "Pick file",
			grantsHint: "Grant connections to the current project. ro = read-only (query/browse), rw = read-write (execute/script allowed). Unauthorized connections are always rejected.",
			grantsEmptyHint: "No connections granted to this project yet. Pick read-only or read-write on a card below to grant.",
			grantsSummary: "{granted}/{total} connections granted",
			modeBadgeRo: "RO",
			modeBadgeRw: "RW",
			modeNone: "none",
			modeRo: "read-only ro",
			modeRw: "read-write rw",
			scopeSegLabel: "Data scope",
			scopeAll: "All data",
			scopeScoped: "Partial data",
			scopeEditHint: "Pick visible databases; read scope is configured per database / schema / table (table level wins): full-data tables allow paging, totals and free SQL reads; partial data (default) reads at most 50 rows per request with no pagination. Tables may also set date-window filtering (rows inside the window) or random sampling (≤50 rows, frozen per day); free SQL reads on partial tables and transfer sources are rejected.",
			scopeModeFull: "Full data",
			scopeModePartial: "Partial data",
			scopeSchemaLabel: "Schema",
			scopeSchemaHint: "Configure read scope per schema; tables can override individually (three-layer kinds: PostgreSQL/GaussDB/SQL Server)",
			scopeDatabases: "Databases",
			scopeTableToggle: "Table whitelist",
			scopeRuleDate: "Date window",
			scopeRuleSample: "Random sample",
			scopeDateColumn: "Date column",
			scopeFrom: "From",
			scopeTo: "To",
			scopeDaysPlaceholder: "e.g. 30 (or use from/to)",
			scopeSave: "Save scope",
			scopeCancel: "Cancel",
			scopeLoading: "Loading databases…",
			scopeRedisUnsupported: "Redis connections do not support partial data",
			scopeEmptyDb: "Select at least one database",
			lockedBadge: "Locked",
			lockedDateBadge: "Locked · date",
			lockedSampleBadge: "Locked · sample",
			lockedPagerHint: "Locked table: max 50 rows per read, no pagination",
			noDatabases: "No databases available",
			dbFilterAll: "All databases",
			dbFilterLabel: "Filter by database",
			searchPlaceholder: "Fuzzy-search table names, Enter to run",
			searchGo: "Search",
			searchBack: "Back to tree",
			searchResults: "Search results",
			searchEmpty: "No matching tables",
			noSchemas: "No schemas",
			noTables: "No tables",
			defaultDb: "Default DB",
			loadFailed: "Failed to load",
			structure: "Structure",
			preview: "Preview",
			column: "Column",
			dataType: "Type",
			nullable: "Nullable",
			keyCol: "Key",
			defaultVal: "Default",
			comment: "Comment",
			nextPage: "Next",
			prevPage: "Prev",
			pageInfo: "Page {page} (50 rows/page)",
			jumpPrefix: "Page",
			jumpSuffix: "/ {last}",
			firstPage: "First",
			lastPage: "Last",
			pageTotal: "{n} rows",
			pageMatch: "{n} matches",
			pageJumpAria: "Jump to page",
			cellSearchClear: "Clear",
			searchNoMatch: "No matching rows",
			// Per-column filters (Navicat "Filter & Sort" aligned)
			cellFilterAdd: "Filter this column",
			filterTitle: "Filter",
			filterAddCondition: "Add condition",
			filterApply: "Apply filter",
			filterClear: "Clear filter",
			filterLogicAria: "Condition logic",
			filterLogicAnd: "AND",
			filterLogicOr: "OR",
			filterValuePlaceholder: "Filter value",
			filterValue2Placeholder: "Upper bound",
			filterInHint: "Separate values with commas",
			filterValuesTitle: "Filter by values",
			filterValuesCount: "{n} selected",
			filterValuesLoading: "Loading values…",
			filterValuesOpen: "Filter by values",
			filterRowEnable: "Enable this condition",
			filterOpContains: "contains",
			filterOpNotContains: "does not contain",
			filterOpBeginWith: "begins with",
			filterOpNotBeginWith: "does not begin with",
			filterOpEndWith: "ends with",
			filterOpNotEndWith: "does not end with",
			filterOpIsNull: "is null",
			filterOpIsNotNull: "is not null",
			filterOpIsEmpty: "is empty",
			filterOpIsNotEmpty: "is not empty",
			filterOpBetween: "is between",
			filterOpNotBetween: "is not between",
			filterOpIn: "is in list",
			filterOpNotIn: "is not in list",
			previewTruncated: "Result truncated",
			browseDialogTitle: "{conn} / {db} / {table}",
			close: "Close",
			emptyStructure: "No columns",
			emptyData: "No rows",
			retry: "Retry",
			selectTableHint: "Select a table in the object tree above to view data",
			browseCrumbEmpty: "No table selected",
			browseNoGrant: "No connections are granted to this project. Data browse only shows granted connections; ungranted ones are hidden.",
			browseGoGrants: "Go to grants",
			browseHiddenGrant: "{n} ungranted connections hidden",
			mentionHint: "Insert the current table as an @db: reference into the chat input so the assistant can read its data after you send",
			mentionDbHint: "Insert the current database as an @database: reference into the chat input so the assistant can browse its structure after you send",
			mentionRowHint: "Insert this row as an @row: reference into the chat input so the assistant can locate it by its key conditions after you send",
			mentionColHint: "Insert this column as an @col: reference into the chat input so the assistant can read its structure and data after you send",
			mentionColDblHint: "Double-click to insert an @col: reference for this column",
			mentionCopied: "Chat input unavailable; reference copied — paste it into the chat",
			objects: "Objects",
			// Cell bottom detail bar (Navicat-style in-place write-back)
			cellValue: "Full value",
			copyBtn: "Copy",
			copied: "Copied",
			setNull: "Set NULL",
			cellSaving: "Saving…",
			readOnlyRo: "Read-only grant; editing disabled",
			noPkHint: "No primary key; in-place editing unavailable",
			truncatedNoEdit: "Value shown truncated; edit via SQL Console instead",
			blobNoEdit: "Binary values cannot be edited here",
			redisTypeRo: "This Redis type cannot be edited here",
			modeScript: "script",
			run: "Run",
			running: "Running…",
			sqlPlaceholder: "SQL / command… (Redis: [\"GET\",\"key\"]; Mongo: {\"find\":\"users\",\"filter\":{}})",
			// SQL console (multi-tab rework): tabs / toolbar / pre-classification / transactions / history
			modeSql: "SQL",
			newTab: "New tab",
			closeTab: "Close tab",
			queryTab: "Query {n}",
			runSelection: "Run selection",
			formatSql: "Format",
			skippedRo: "Skipped (read-only grant)",
			locate: "Locate",
			historyTitle: "History",
			historyEmpty: "No history yet",
			txBegin: "Begin",
			txCommit: "Commit",
			txRollback: "Roll back",
			txActive: "In transaction",
			txInline: "In tx",
			txDefaultDbOnly: "Transactions bind the connection's default database: clear the database selection first",
			routeQuery: "read",
			routeExec: "write",
			routeScript: "script",
			// View state & console (T2)
			selectConn: "Select a connection…",
			copyFailed: "Copy failed",
			scriptPlaceholder: "JS script (vm sandbox, with db helper)…",
			paramsJson: "params (JSON array, optional; shared by every statement in a batch)",
			rowsResult: "{n} rows",
			execResult: "{n} rows affected",
			needConfirmTitle: "Dangerous operation",
			dangerLevel: "Danger",
			reason: "Reason",
			confirmRun: "Confirm & run",
			confirmCancel: "Cancel",
			confirmHint: "The server flagged this statement as dangerous; it only runs after manual confirmation (challenge valid for 5 minutes).",
			cancelled: "Cancelled",
			error: "Error",
			ok: "Done",
		};

		let activeLocale = "zh";
		// 持有 locale 服务引用：切语言时不会重新 apply，故 t() 必须每次现读快照，
		// activeLocale 仅作取不到服务时的兜底（apply 期写入一次即过期）。
		let localeService = null;
		function attachLocale(locale) {
			try {
				if (locale && typeof locale.getSnapshot === "function") localeService = locale;
				// 取不到有效语言时保留原值：否则重新 apply 会把已切好的语言打回默认
				const active = locale && locale.getSnapshot && locale.getSnapshot().active;
				if (active) activeLocale = active;
			} catch (e) { /* 保持默认 */ }
		}
		// 当前语言：优先读 locale 服务实时快照，读不到才回落 apply 期缓存值
		function currentLocale() {
			try {
				if (localeService) {
					const snapshot = localeService.getSnapshot();
					if (snapshot && snapshot.active) return snapshot.active;
				}
			} catch (e) { /* 回落缓存值 */ }
			return activeLocale;
		}
		function t(key, params) {
			let text = (currentLocale() === "en" ? en[key] : undefined) || zh[key] || en[key] || key;
			if (params !== undefined && params !== null) {
				for (const [name, value] of Object.entries(params)) {
					text = String(text).split("{" + name + "}").join(String(value));
				}
			}
			return text;
		}

		const TAB_ID = "dsh-db-tool";
		const API = "/dsh-db-tool/api";
		const DB_KINDS = ["mysql", "postgresql", "gaussdb", "sqlite", "redis", "mongodb", "oracle", "dmdb", "sqlserver"];
		// kind 展示名：PostgreSQL 全称在窄侧栏里挤压卡片名与下拉宽度，展示统一用简称 PG；
		// 数据层 kind 值不变，仅展示层映射（未列出的 kind 原样展示，本就足够短）
		const KIND_SHORT = { postgresql: "PG" };
		const kindLabel = (kind) => KIND_SHORT[kind] || kind;
		// 连接按数据库类型分组：组序固定按 DB_KINDS（同类相邻、列表稳定），组内保持既有顺序；
		// DB_KINDS 之外的 kind（历史数据兜底）追加在末尾；空组直接滤掉不渲染
		function groupByKind(conns) {
			const map = new Map();
			for (const k of DB_KINDS) map.set(k, []);
			for (const c of conns) {
				if (!map.has(c.kind)) map.set(c.kind, []);
				map.get(c.kind).push(c);
			}
			return [...map.entries()].filter(([, list]) => list.length > 0);
		}
		const PAGE_SIZE = 50; // 契约：preview limit≤50 服务端强制

		// 字段筛选操作符（Navicat「Filter & Sort」构建器对齐；label 为 i18n 键，null=直接用操作符符号）
		const FILTER_OPS = [
			{ v: "contains", k: "filterOpContains" },
			{ v: "eq", k: null },
			{ v: "ne", k: null },
			{ v: "begin_with", k: "filterOpBeginWith" },
			{ v: "end_with", k: "filterOpEndWith" },
			{ v: "not_contains", k: "filterOpNotContains" },
			{ v: "not_begin_with", k: "filterOpNotBeginWith" },
			{ v: "not_end_with", k: "filterOpNotEndWith" },
			{ v: "lt", k: null },
			{ v: "le", k: null },
			{ v: "gt", k: null },
			{ v: "ge", k: null },
			{ v: "is_null", k: "filterOpIsNull" },
			{ v: "is_not_null", k: "filterOpIsNotNull" },
			{ v: "is_empty", k: "filterOpIsEmpty" },
			{ v: "is_not_empty", k: "filterOpIsNotEmpty" },
			{ v: "between", k: "filterOpBetween" },
			{ v: "not_between", k: "filterOpNotBetween" },
			{ v: "in", k: "filterOpIn" },
			{ v: "not_in", k: "filterOpNotIn" },
		];
		/** 操作符是否需要取值（is_null/is_not_null/is_empty/is_not_empty 无值；between 需双值，其余单值） */
		const FILTER_VALUELESS = new Set(["is_null", "is_not_null", "is_empty", "is_not_empty"]);
		const FILTER_TWO_VALUES = new Set(["between", "not_between"]);

		// --- 浏览分页纯函数（PreviewGrid/BrowsePane 共用，tests/client 契约断言） ---
		/** 总行数 → 总页数（至少 1 页；非法输入按 0 行处理） */
		function lastPageOf(total, size) {
			const t = Math.max(0, Math.floor(Number(total) || 0));
			const s = Math.max(1, Math.floor(Number(size) || 1));
			return Math.max(1, Math.ceil(t / s));
		}
		/** 页码跳转输入钳制到 [1, lastPage]（非数字/越界回退边界） */
		function clampJumpPage(raw, lastPage) {
			const n = Math.floor(Number(raw));
			if (!Number.isFinite(n) || n < 1) return 1;
			return n > lastPage ? lastPage : n;
		}

		// --- @database: 库引用 / @db: 表引用 / @col: 字段引用 / @row: 行引用（数据浏览 → 对话输入框）纯函数（tests/client 契约断言） ---
		// 记号形态 @database:<连接>/<库>、@db:<连接>/<库>[/<模式>]/<表>、@col:<连接>/<库>[/<模式>]/<表>/<列>
		// 与 @row:<连接>/<库>[/<模式>]/<表>/<主键条件>：单 token（无空白）不破坏 @ 语法；段内空白与 '/'
		// 一律 URL 转义为 %XX——空白会截断 @ token，'/' 是段分隔符。模型侧按工具说明解码后传参
		//（host 端不解析该记号）。
		const DATABASE_MENTION_NS = "@database:";
		const DB_MENTION_NS = "@db:";
		const COL_MENTION_NS = "@col:";
		const ROW_MENTION_NS = "@row:";
		function encodeMentionSegment(value) {
			return String(value == null ? "" : value).replace(/[\s/]/gu, (ch) => encodeURIComponent(ch));
		}
		function decodeMentionSegment(value) {
			try { return decodeURIComponent(value); } catch (e) { return value; } // 非法 % 序列原样保留
		}
		// 行引用条件段编码：在段级转义之外再转义 '%=&'——% 保证解码 round-trip（数据值可能含任意
		// "%XX" 形态文本），'=' 与 '&' 是条件段内的列/值与多条件分隔符，值里出现时必须转义
		function encodeMentionCond(value) {
			return String(value == null ? "" : value).replace(/[\s/%=&]/gu, (ch) => encodeURIComponent(ch));
		}
		function buildDatabaseMention(connId, database) {
			return DATABASE_MENTION_NS + [connId, database].map(encodeMentionSegment).join("/");
		}
		function buildDbMention(connId, database, schemaName, table) {
			const segs = [connId, database];
			if (schemaName) segs.push(schemaName);
			segs.push(table);
			return DB_MENTION_NS + segs.map(encodeMentionSegment).join("/");
		}
		function buildDbColMention(connId, database, schemaName, table, column) {
			const segs = [connId, database];
			if (schemaName) segs.push(schemaName);
			segs.push(table, column);
			return COL_MENTION_NS + segs.map(encodeMentionSegment).join("/");
		}
		// @row: 末段是主键条件（列=值，多列用 & 连接）；列与值先经 encodeMentionCond（含 %=&）再拼接，
		// 分隔符本身保持字面——解析时按「先拆段/拆条件，后逐段解码」还原，值内的 %26/%3D 不会被误拆
		function buildRowMention(connId, database, schemaName, table, conds) {
			const segs = [connId, database];
			if (schemaName) segs.push(schemaName);
			segs.push(table);
			const condStr = (conds || []).map((c) => encodeMentionCond(c.col) + "=" + encodeMentionCond(c.value)).join("&");
			segs.push(condStr);
			return ROW_MENTION_NS + segs.map(encodeMentionSegment).join("/");
		}
		// @database:：2 段 = 连接/库。@db:：3 段 = 连接/库/表；4 段 = 连接/库/模式/表（database 归并为
		// "库.模式"，与 query/preview 的 database 参数一致）。@col:：4 段 = 连接/库/表/列；5 段 =
		// 连接/库/模式/表/列。@row:：4 段 = 连接/库/表/条件；5 段 = 连接/库/模式/表/条件。其余形态
		// 不臆测，invalid=true 只保留原文供 chip 展示
		function parseMentionBody(ns, token) {
			const body = String(token).slice(ns.length);
			const segs = body.split("/").map(decodeMentionSegment);
			return { body, segs };
		}
		function parseDatabaseMention(token) {
			const { body, segs } = parseMentionBody(DATABASE_MENTION_NS, token);
			if (segs.length === 2 && segs.every(Boolean)) {
				return { raw: token, connId: segs[0], database: segs[1], label: segs[1], invalid: false };
			}
			return { raw: token, label: body, invalid: true };
		}
		function parseDbMention(token) {
			const { body, segs } = parseMentionBody(DB_MENTION_NS, token);
			if (segs.length === 3 && segs.every(Boolean)) {
				return { raw: token, connId: segs[0], database: segs[1], schemaName: null, table: segs[2], label: segs[2], invalid: false };
			}
			if (segs.length === 4 && segs.every(Boolean)) {
				return { raw: token, connId: segs[0], database: segs[1] + "." + segs[2], schemaName: segs[2], table: segs[3], label: segs[3], invalid: false };
			}
			return { raw: token, label: body, invalid: true };
		}
		function parseDbColMention(token) {
			const { body, segs } = parseMentionBody(COL_MENTION_NS, token);
			if (segs.length === 4 && segs.every(Boolean)) {
				return { raw: token, connId: segs[0], database: segs[1], schemaName: null, table: segs[2], column: segs[3], label: segs[2] + "." + segs[3], invalid: false };
			}
			if (segs.length === 5 && segs.every(Boolean)) {
				return { raw: token, connId: segs[0], database: segs[1] + "." + segs[2], schemaName: segs[2], table: segs[3], column: segs[4], label: segs[3] + "." + segs[4], invalid: false };
			}
			return { raw: token, label: body, invalid: true };
		}
		// @row: 条件段在解码前拆分（先 & 后首个 =），值里的 %26/%3D 解码还原后才不会误拆；
		// 空列/空值/缺 = 的条件与坏段数一样判 invalid
		function parseRowMention(token) {
			const { body } = parseMentionBody(ROW_MENTION_NS, token);
			const rawSegs = body.split("/");
			const bad = () => ({ raw: token, label: body, invalid: true });
			if ((rawSegs.length !== 4 && rawSegs.length !== 5) || !rawSegs.every(Boolean)) return bad();
			const conds = [];
			for (const part of rawSegs[rawSegs.length - 1].split("&")) {
				const eq = part.indexOf("=");
				if (eq <= 0 || eq === part.length - 1) return bad();
				const col = decodeMentionSegment(part.slice(0, eq));
				const value = decodeMentionSegment(part.slice(eq + 1));
				if (!col || !value) return bad();
				conds.push({ col, value });
			}
			const segs = rawSegs.map(decodeMentionSegment);
			const schemaName = rawSegs.length === 5 ? segs[2] : null;
			const table = schemaName ? segs[3] : segs[2];
			return {
				raw: token, connId: segs[0], database: schemaName ? segs[1] + "." + segs[2] : segs[1],
				schemaName, table, conds,
				label: table + "." + conds.map((c) => c.col + "=" + c.value).join("&"), invalid: false,
			};
		}
		// 对话文本识别规则：注册进宿主 uiConversation.userText。order 25 早于宿主文件/目录引用
		// 规则（order 30），同起点命中时低序规则胜出——@database: / @db: / @col: / @row: 记号由本插件
		// 渲染成库/表/字段/行引用 chip，不再落成指向不存在文件的宿主文件 chip。词法边界与尾标点剥离
		// 镜像宿主 nextPath；节点 id 按命名空间分流（db-database / db-table / db-column / db-row），
		// 各挂各的渲染席位。
		function mentionRuleMatch(text, from) {
			const tokens = /(?<!\S)(@(?:database|db|col|row):[^\s]+)/gu;
			tokens.lastIndex = from;
			for (let match = tokens.exec(text); match !== null; match = tokens.exec(text)) {
				const token = match[1].replace(/[.,;:!?，。；：！？]+$/u, "");
				if (token.startsWith(DATABASE_MENTION_NS)) {
					if (token.length <= DATABASE_MENTION_NS.length) continue; // 裸 @database: 不是引用
					return { id: "db-database", start: match.index, end: match.index + token.length, data: parseDatabaseMention(token) };
				}
				if (token.startsWith(ROW_MENTION_NS)) {
					if (token.length <= ROW_MENTION_NS.length) continue; // 裸 @row: 不是引用
					return { id: "db-row", start: match.index, end: match.index + token.length, data: parseRowMention(token) };
				}
				if (token.startsWith(COL_MENTION_NS)) {
					if (token.length <= COL_MENTION_NS.length) continue; // 裸 @col: 不是引用
					return { id: "db-column", start: match.index, end: match.index + token.length, data: parseDbColMention(token) };
				}
				if (token.length <= DB_MENTION_NS.length) continue; // 裸 @db: 不是引用
				return { id: "db-table", start: match.index, end: match.index + token.length, data: parseDbMention(token) };
			}
			return undefined;
		}
		const DB_MENTION_RULE = {
			id: "db-mention",
			order: 25,
			match: mentionRuleMatch,
		};
		// 对话文本中的 @database: / @db: / @col: / @row: chip：官方引用 chip 同款形态（@ 标记 + 库名/
		// 表名/表.列/表.主键条件，business 蓝，无边框），只展示（title 保留完整记号），不挂任何点击
		// 行为——库/表/字段/行引用不是文件路径，宿主的文件预览打开必然失败
		function mentionChip(props) {
			const node = props.node || {};
			const data = node.data || {};
			const raw = typeof props.raw === "string" ? props.raw : String(data.raw || "");
			return React.createElement("span", { className: "dbt-mention-chip", title: raw },
				React.createElement("span", { className: "dbt-mention-marker" }, "@"),
				React.createElement("span", { className: "dbt-mention-label" }, String(data.label || "")));
		}
		function DbDatabaseChip(props) {
			return mentionChip(props);
		}
		function DbTableChip(props) {
			return mentionChip(props);
		}
		function DbColumnChip(props) {
			return mentionChip(props);
		}
		function DbRowChip(props) {
			return mentionChip(props);
		}
		// 官方触发源注册：输入框里的引用 chip 在提交时按 source 名路由 codec 序列化，未注册源的
		// chip 会挡发送（inputTriggers.serializeReference 无 owner 即 reject）。序列化与剪贴板投影
		// 都保持记号原文，模型侧约定（TOOL_DESCRIPTION / SKILL.md）不变；candidates 恒空——@ 菜单
		// 不新增可见分组，全空组自动收起（宿主 menu allReadyEmpty），不影响官方文件 @ 菜单。
		const DB_MENTION_SOURCE_NAME = "db";
		const DB_MENTION_SOURCE = {
			trigger: "@",
			name: DB_MENTION_SOURCE_NAME,
			candidates() { return Promise.resolve([]); },
			onPick() { return undefined; },
			codec: {
				clipboardText(ref) { return ref; },
				serialize(ref) { return Promise.resolve(ref); },
			},
		};
		let dbMentionSourceDisposer = null;
		// 注册/撤销之间置位 dbMentionSourceDisposer：插入端以它判定 chip 路径可用（源在，序列化才在）
		function registerDbMentionSource(inputTriggers) {
			try {
				const dispose = inputTriggers.registerSource(DB_MENTION_SOURCE);
				dbMentionSourceDisposer = typeof dispose === "function" ? dispose : null;
				return true;
			} catch (e) {
				console.warn("[dsh-db-tool] @引用：触发源注册失败（@ 源重名或旧宿主），引用退化为纯文本插入", e);
				dbMentionSourceDisposer = null;
				return false;
			}
		}
		function unregisterDbMentionSource() {
			if (!dbMentionSourceDisposer) return;
			try { dbMentionSourceDisposer(); } catch (e) { /* 撤销失败不阻碍卸载 */ }
			dbMentionSourceDisposer = null;
		}
		// 把 @database: / @db: / @col: / @row: 记号插入当前会话输入框光标处（宿主 conversation.input 通道，CAS span）。
		// 首选官方 @ 引用同款：insertReference 塞正式引用 chip 节点——输入框只显示 @ + 库名/表名/表.列/表.主键条件
		// （business 蓝链接样式），提交时经注册触发源的 codec 还原为记号原文给模型；触发源未注册
		// 或旧宿主 face 无 insertReference 时退化为纯文本记号。返回 "inserted"（已插入并聚焦）/
		// "busy"（输入框提交中拒插）/ "unsupported"（宿主链路缺失）。
		function insertDbMention(ctx, sessionId, token) {
			// 诊断走 console.warn：宿主链路失败时用户侧能看到具体断点（否则只剩「已退回复制」无从排查）
			try {
				const sessions = ctx && typeof ctx.get === "function" ? ctx.get("sessions") : undefined;
				if (!sessions || (typeof sessions.scope !== "function" && typeof sessions.binding !== "function")) {
					console.warn("[dsh-db-tool] @引用：宿主 sessions 服务不可用");
					return "unsupported";
				}
				// 会话作用域两路解析：scope(id)（已保留作用域）优先，缺失回退 binding(id).ctx（同一保留代的借用句柄）
				let sctx = typeof sessions.scope === "function" ? sessions.scope(sessionId) : undefined;
				if (!sctx && typeof sessions.binding === "function") {
					const b = sessions.binding(sessionId);
					sctx = b && b.ctx ? b.ctx : undefined;
				}
				if (!sctx) {
					console.warn("[dsh-db-tool] @引用：会话作用域不存在（sessionId=", sessionId, "）");
					return "unsupported";
				}
				// conversation 解析对齐宿主自身 scopedConversation 的取法（dsh-client-ui-conversation/apply：
				// sessions.scope(id) 后走 sctx.get("conversation")）；旧宿主 scope ctx 无 get 时回落属性读取
				const conv = typeof sctx.get === "function" ? sctx.get("conversation") : sctx.conversation;
				const input = conv && conv.input ? conv.input.for(sctx) : undefined;
				const actions = input && input.actions;
				if (!actions || typeof actions.captureInsertion !== "function" || typeof actions.insertText !== "function") {
					console.warn("[dsh-db-tool] @引用：宿主 conversation.input 通道不可用（可能为旧版宿主）");
					return "unsupported";
				}
				// 正式引用 chip：仅当触发源已注册（codec 随源注册，缺了会挡发送）且 face 提供 insertReference。
				// 拒插（busy）不再回落纯文本——同一相位/CAS 守卫下纯文本同样被拒，回落只会掩盖断点
				if (dbMentionSourceDisposer && typeof input.insertReference === "function") {
					const parsed = token.startsWith(DATABASE_MENTION_NS) ? parseDatabaseMention(token)
						: token.startsWith(ROW_MENTION_NS) ? parseRowMention(token)
						: token.startsWith(COL_MENTION_NS) ? parseDbColMention(token) : parseDbMention(token);
					const ok = input.insertReference(
						{ source: DB_MENTION_SOURCE_NAME, ref: token, label: parsed.label, clipboardText: token },
						actions.captureInsertion(),
					);
					if (ok && typeof input.focus === "function") input.focus();
					if (!ok) console.warn("[dsh-db-tool] @引用：输入框拒插引用 chip（提交中或编辑器忙碌）");
					return ok ? "inserted" : "busy";
				}
				const ok = actions.insertText(token + " ", actions.captureInsertion());
				if (ok && typeof input.focus === "function") input.focus();
				if (!ok) console.warn("[dsh-db-tool] @引用：输入框拒插（提交中或编辑器忙碌）");
				return ok ? "inserted" : "busy";
			} catch (e) {
				console.warn("[dsh-db-tool] @引用：宿主链路异常", e);
				return "unsupported";
			}
		}

		// --- HTTP 封装：保留 code / challengeId 供确认通道使用 ---
		async function api(path, opts) {
			opts = opts || {};
			const method = opts.method || "GET";
			const init = { method, headers: {} };
			if (opts.body !== undefined) {
				init.headers["content-type"] = "application/json";
				init.body = JSON.stringify(opts.body);
			}
			const response = await fetch(API + "/" + path, init);
			const text = await response.text();
			let data;
			try { data = text ? JSON.parse(text) : {}; }
			catch (e) { throw new Error("bad JSON (" + response.status + "): " + text.slice(0, 200)); }
			if (data && data.ok) return data.data;
			const err = new Error(String((data && data.error) || ("HTTP " + response.status)));
			err.code = data && data.code;
			if (data && data.challengeId) {
				err.challengeId = data.challengeId;
				err.statement = data.statement;
				err.danger = data.danger;
				err.reason = data.reason;
				err.params = data.params; // 服务端如回传参数则透传（对话框代入展示用；缺失时 undefined 无害）
			}
			throw err;
		}
		function qs(params) {
			const u = new URLSearchParams();
			for (const [k, v] of Object.entries(params)) {
				if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
			}
			const s = u.toString();
			return s ? "?" + s : "";
		}

		// --- 危险操作确认通道：NEEDS_CONFIRMATION → 对话框 → 带 challengeId 重发 ---
		async function runGuarded(send, askConfirm) {
			try {
				return await send(undefined);
			} catch (e) {
				if (e && e.code === "NEEDS_CONFIRMATION" && e.challengeId) {
					const yes = await askConfirm({ statement: e.statement, danger: e.danger, reason: e.reason, params: e.params });
					if (!yes) { const err = new Error(t("cancelled")); err.cancelled = true; throw err; }
					return await send(e.challengeId);
				}
				throw e;
			}
		}

		function icon(size) {
			const s = size || 16;
			return React.createElement(
				"svg",
				{ width: s, height: s, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8" },
				React.createElement("ellipse", { cx: "12", cy: "5.5", rx: "8", ry: "3" }),
				React.createElement("path", { d: "M4 5.5v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" }),
				React.createElement("path", { d: "M4 11.5v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" }),
			);
		}

		// 官方右侧栏 guide 入口的 icon 是 React 组件（宿主按 <Icon size className /> 渲染），
		// 这里把既有 icon(size) 适配成组件形态，保持同一枚数据库图标。
		function DbIcon(props) {
			return icon(props && props.size);
		}

		let styleEl = null;
		function ensureStyles() {
			if (styleEl) return;
			styleEl = document.createElement("style");
			styleEl.textContent = [
				"/* ===== Apple-style Design Tokens（dark 基线，light 经 media query 反转；.dbt-browse-root 并入以承载内嵌浏览面板与单元格浮层） ===== */",
				".dbt-panel,.dbt-browse-root{--dbt-accent:var(--dsh-accent,#0a84ff);--dbt-bg:transparent;--dbt-surface:rgba(120,120,128,.12);--dbt-surface-strong:rgba(120,120,128,.18);--dbt-separator:rgba(120,120,128,.24);--dbt-text:rgba(235,235,245,.92);--dbt-text-secondary:rgba(235,235,245,.6);--dbt-danger:#ff453a;--dbt-success:#30d158;--dbt-warning:#ffd60a;--dbt-dialog-bg:rgba(40,40,44,.85);--dbt-th-bg:rgba(30,30,32,.72);--dbt-seg-active:rgba(255,255,255,.14);--dbt-shadow:0 8px 32px rgba(0,0,0,.28);--dbt-canvas-solid:#151517;--dbt-radius-card:12px;--dbt-radius-ctrl:8px;--dbt-radius-pill:6px;--dbt-caption:11px;--dbt-caption-xs:10px;--dbt-ctrl-h:28px;--dbt-row-h:32px;--dbt-chip-h:18px;--dbt-ease:cubic-bezier(.25,.1,.25,1);--dbt-mono:ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',system-ui,sans-serif;}",
				"@media (prefers-color-scheme: light){.dbt-panel,.dbt-browse-root{--dbt-accent:var(--dsh-accent,#007aff);--dbt-surface:rgba(120,120,128,.08);--dbt-surface-strong:rgba(120,120,128,.14);--dbt-separator:rgba(60,60,67,.18);--dbt-text:rgba(30,30,32,.92);--dbt-text-secondary:rgba(60,60,67,.6);--dbt-danger:#ff3b30;--dbt-success:#34c759;--dbt-warning:#ff9f0a;--dbt-dialog-bg:rgba(252,252,252,.9);--dbt-th-bg:rgba(255,255,255,.72);--dbt-seg-active:rgba(255,255,255,.9);--dbt-shadow:0 8px 32px rgba(0,0,0,.12);--dbt-canvas-solid:#ffffff;}}",
				// 浏览面板根自持文字色：PiP 独立文档挂 body 后无侧栏祖先 color 可继承（内嵌/浮窗两态共用）
				".dbt-browse-root{color:var(--dbt-text);}",
				"/* ===== 根容器 ===== */",
				".dbt-panel{font-size:13px;line-height:1.45;display:flex;flex-direction:column;gap:10px;padding:16px;height:100%;box-sizing:border-box;overflow-y:auto;}",
				".dbt-panel input[type=\"checkbox\"]{width:16px;height:16px;flex:none;margin:0;accent-color:var(--dbt-accent);}",
				"/* ===== iOS segmented control（顶部 tab） ===== */",
				".dbt-tabs{display:flex;gap:2px;background:var(--dbt-surface);border-radius:var(--dbt-radius-ctrl);padding:2px;}",
				".dbt-tabs button{flex:1;display:inline-flex;align-items:center;justify-content:center;height:calc(var(--dbt-ctrl-h,28px) - 4px);box-sizing:border-box;border:none;background:transparent;color:inherit;border-radius:var(--dbt-radius-pill);padding:0 8px;font-size:12px;font-weight:500;line-height:1;cursor:pointer;transition:background .18s var(--dbt-ease),box-shadow .18s var(--dbt-ease);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
				".dbt-tabs button.active{background:var(--dbt-seg-active);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12);}",
				"/* ===== inset grouped 卡片 ===== */",
				".dbt-card{background:var(--dbt-surface);border:none;border-radius:var(--dbt-radius-card);padding:12px;display:flex;flex-direction:column;gap:8px;}",
				".dbt-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;}",
				"/* ===== 共享列布局（T1 逐步替换各视图内联 flex-column） ===== */",
				".dbt-col{display:flex;flex-direction:column;gap:8px;}",
				".dbt-col.dbt-col-tight{gap:2px;}",
				"/* ===== 填充式无边框输入：高度统一取 --dbt-ctrl-h，与 .dbt-btn / .dbt-seg 项等高 ===== */",
				".dbt-row input,.dbt-row select,.dbt-card input,.dbt-card select,.dbt-group input,.dbt-group select{flex:1;min-width:60px;height:var(--dbt-ctrl-h,28px);box-sizing:border-box;background:var(--dbt-surface-strong);border:none;color:inherit;border-radius:var(--dbt-radius-ctrl);padding:0 12px;font-size:13px;font-family:inherit;line-height:1.45;transition:outline-color .18s var(--dbt-ease),outline-width .18s var(--dbt-ease);}",
				".dbt-card textarea{flex:1;min-width:60px;box-sizing:border-box;background:var(--dbt-surface-strong);border:none;color:inherit;border-radius:var(--dbt-radius-ctrl);padding:5px 12px;font-size:13px;font-family:inherit;line-height:1.45;transition:outline-color .18s var(--dbt-ease),outline-width .18s var(--dbt-ease);}",
				".dbt-row input:focus,.dbt-row select:focus,.dbt-card input:focus,.dbt-card select:focus,.dbt-card textarea:focus,.dbt-group input:focus,.dbt-group select:focus{outline:2px solid var(--dbt-accent);outline-offset:-1px;}",
				/* select 弹出层配色自洽：option 弹层是原生控件，不继承 .dbt 面板背景——Windows Chromium
				 * 未声明 color-scheme 时固定白底，而 option 文字 color:inherit 在第三方主题（深色面板）下
				 * 是白字 → 白底白字。option 显式配一套自带对比度的深/浅对（不透明，弹层是独立原生窗口，
				 * 半透明会混入白底），并声明 color-scheme 让原生层按系统深浅渲染（选中项高亮/滚动条） */
				".dbt-row select,.dbt-card select,.dbt-group select{color-scheme:dark light;}",
				".dbt-row select option,.dbt-card select option,.dbt-group select option{color:var(--dbt-text);background:#28282c;}",
				"@media (prefers-color-scheme: light){.dbt-row select option,.dbt-card select option,.dbt-group select option{background:#fcfcfc;}}",
				".dbt-card textarea{font-family:var(--dbt-mono);min-height:96px;resize:vertical;}",
				"/* ===== 按钮 ===== */",
				".dbt-btn{display:inline-flex;align-items:center;justify-content:center;height:var(--dbt-ctrl-h,28px);box-sizing:border-box;border:none;background:var(--dbt-surface);color:inherit;border-radius:var(--dbt-radius-ctrl);padding:0 12px;font-size:13px;font-weight:500;line-height:1;cursor:pointer;white-space:nowrap;transition:background .18s var(--dbt-ease),filter .18s var(--dbt-ease),transform .18s var(--dbt-ease),opacity .18s var(--dbt-ease);}",
				".dbt-btn:active{transform:scale(.97);}",
				".dbt-btn.primary{background:var(--dbt-accent);color:#fff;}",
				".dbt-btn.danger{color:var(--dbt-danger);background:transparent;border:1px solid var(--dbt-danger);}",
				".dbt-btn:disabled{opacity:.4;cursor:default;transform:none;}",
				"/* ===== 文本反馈 ===== */",
				".dbt-panel strong,.dbt-browse-root strong{font-size:13px;font-weight:600;}",
				".dbt-muted,.dbt-readhint{color:var(--dbt-text-secondary);font-size:11px;}",
				".dbt-err{color:var(--dbt-danger);font-size:12px;white-space:pre-wrap;}",
				".dbt-msg{color:var(--dbt-success);font-size:12px;white-space:pre-wrap;}",
				"/* ===== 行 hairline 表格 + 毛玻璃 sticky 表头 ===== */",
				".dbt-table{width:100%;border-collapse:collapse;font-size:12px;}",
				".dbt-table th,.dbt-table td{border:none;border-bottom:1px solid var(--dbt-separator);padding:7px 10px;text-align:left;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				".dbt-table th{position:sticky;top:0;z-index:1;background:var(--dbt-th-bg);-webkit-backdrop-filter:blur(20px) saturate(180%);backdrop-filter:blur(20px) saturate(180%);font-weight:600;font-size:12px;}",
				".dbt-table td{font-family:var(--dbt-mono);}",
				".dbt-tablewrap{border:none;border-radius:var(--dbt-radius-card);overflow:auto;max-height:320px;background:var(--dsw-alias-bg-base,var(--dbt-canvas-solid));}",
				"/* ===== 结果网格（SQL 控制台）：可排序表头按钮（毛玻璃 sticky 表头复用 .dbt-table th，不另设） ===== */",
				".dbt-grid-sort{border:none;background:transparent;color:inherit;font:inherit;font-weight:600;font-size:12px;padding:0;margin:0;cursor:pointer;display:block;width:100%;text-align:left;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				".dbt-grid-sort:focus-visible{outline:2px solid var(--dbt-accent);outline-offset:-1px;border-radius:2px;}",
				"/* ===== SQL 控制台（多标签）：标签条 / 编辑器宿主 / 结果行路由徽标（全 token，跟随明暗） ===== */",
				".dbt-cm-tabbar{display:flex;gap:2px;background:var(--dbt-surface);border-radius:var(--dbt-radius-ctrl);padding:2px;overflow-x:auto;}",
				".dbt-cm-tab{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:calc(var(--dbt-ctrl-h,28px) - 4px);box-sizing:border-box;border:none;background:transparent;color:inherit;font-size:12px;line-height:1;padding:0 8px;border-radius:var(--dbt-radius-pill);cursor:pointer;white-space:nowrap;transition:background .18s var(--dbt-ease);}",
				".dbt-cm-tab.active{background:var(--dbt-seg-active);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12);}",
				".dbt-cm-tabclose{border:none;background:transparent;color:inherit;opacity:.5;padding:0 1px;cursor:pointer;font-size:11px;line-height:1;}",
				".dbt-cm-tabclose:hover{opacity:1;}",
				// 页签筛选徽标（筛选按表独立生效的可见凭证）：该页签有已提交筛选时显示 ▽N
				".dbt-cm-tabfilter{flex:none;font-size:10px;font-weight:400;opacity:.75;}",
				".dbt-editor-host{height:280px;display:flex;flex-direction:column;}",
				".dbt-editor-host textarea{flex:1;font-family:var(--dbt-mono);background:var(--dbt-surface-strong);border:none;color:inherit;border-radius:var(--dbt-radius-ctrl);padding:8px 10px;resize:none;}",
				".dbt-editor-host textarea:focus{outline:2px solid var(--dbt-accent);outline-offset:-1px;}",
				".dbt-routechip{flex:none;display:inline-flex;align-items:center;height:var(--dbt-chip-h,18px);box-sizing:border-box;background:var(--dbt-surface-strong);color:var(--dbt-text-secondary);border-radius:6px;padding:0 6px;font-size:var(--dbt-caption-xs,10px);font-weight:600;line-height:1;}",
				// 技术元数据胶囊（连接类型 kind）：与 routechip 同高同圆角，仅字号/配色不同，避免两处各拼一套 padding
				".dbt-kindchip{flex:none;display:inline-flex;align-items:center;height:var(--dbt-chip-h,18px);box-sizing:border-box;background:var(--dbt-surface-strong);border-radius:6px;padding:0 6px;font-size:var(--dbt-caption,11px);line-height:1;}",
				"/* ===== 浏览面板表格：列分明（列间 hairline + 表头加深一档 + 行 hover） ===== */",
				".dbt-browse-root .dbt-table th + th,.dbt-browse-root .dbt-table td + td{border-left:1px solid var(--dbt-separator);}",
				".dbt-browse-root .dbt-table th{background:rgba(30,30,32,.85);}",
				".dbt-browse-root .dbt-table td{font-size:12px;}",
				"@media (prefers-color-scheme: light){.dbt-browse-root .dbt-table th{background:rgba(242,242,247,.9);}}",
				"/* ===== 对话框（macOS alert 材质） ===== */",
				".dbt-overlay{position:fixed;inset:0;background:rgba(0,0,0,.4);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;z-index:9999;}",
				".dbt-dialog{background:var(--dbt-dialog-bg);color:inherit;border:1px solid var(--dbt-separator);border-radius:var(--dbt-radius-card);padding:16px;max-width:460px;width:90%;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;font-size:13px;-webkit-backdrop-filter:blur(20px) saturate(180%);backdrop-filter:blur(20px) saturate(180%);box-shadow:var(--dbt-shadow);}",
				".dbt-dialog pre{background:var(--dbt-surface-strong);border-radius:var(--dbt-radius-pill);padding:8px;font-family:var(--dbt-mono);font-size:12px;white-space:pre-wrap;word-break:break-all;max-height:160px;overflow:auto;}",
				".dbt-dialog .dbt-row{justify-content:flex-end;}",
				/* ===== 连接配置弹窗（Navicat 式：标题栏 + 左导航页签 + 内容区 + 底部操作条） ===== */
				".dbt-conndialog{max-width:640px;width:94%;padding:0;gap:0;overflow:hidden;}",
				".dbt-connhead{flex:none;display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--dbt-separator);}",
				".dbt-connclose{flex:none;margin-left:auto;width:24px;height:24px;box-sizing:border-box;border:none;background:transparent;color:inherit;border-radius:var(--dbt-radius-pill);font-size:14px;line-height:1;cursor:pointer;transition:background .18s var(--dbt-ease);}",
				".dbt-connmain{flex:1;min-height:0;display:flex;}",
				".dbt-connnav{flex:none;width:100px;display:flex;flex-direction:column;gap:2px;padding:10px;border-right:1px solid var(--dbt-separator);}",
				".dbt-connnav button{display:flex;align-items:center;height:30px;box-sizing:border-box;border:none;background:transparent;color:inherit;font-size:12px;line-height:1;padding:0 10px;border-radius:var(--dbt-radius-pill);cursor:pointer;text-align:left;font-family:inherit;transition:background .18s var(--dbt-ease);}",
				".dbt-connnav button.active{background:var(--dbt-seg-active);font-weight:600;}",
				".dbt-connbody{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:auto;max-height:420px;}",
				".dbt-connfoot{flex:none;display:flex;align-items:center;gap:8px;padding:10px 16px;border-top:1px solid var(--dbt-separator);}",
				".dbt-connfoot .dbt-footmsg{flex:1;min-width:0;font-size:12px;white-space:pre-wrap;}",
				"@media (hover:hover) and (pointer:fine){.dbt-connnav button:hover,.dbt-connclose:hover{background:var(--dbt-surface-strong);}}",
				"/* ===== 授权/连接列表：inset grouped（一张卡多行 hairline） ===== */",
				".dbt-group{background:var(--dbt-surface);border-radius:var(--dbt-radius-card);overflow:hidden;display:flex;flex-direction:column;}",
				".dbt-listrow{display:flex;gap:8px;align-items:center;min-height:var(--dbt-row-h,32px);box-sizing:border-box;padding:6px 12px;border-bottom:1px solid var(--dbt-separator);transition:background .18s var(--dbt-ease);}",
				".dbt-listrow:last-child{border-bottom:none;}",
				// 连接管理卡片网格：auto-fill + minmax 让列数与卡片大小随侧栏宽度自适应
				// （窄栏 1 列、宽栏多列，卡片始终等分拉伸）；样式全部走既有 --dbt-* token，
				// 深/浅主题由 token 媒体查询统一反转。卡片带 hairline 描边 + 独立表面，
				// 让每张连接读作一个离散卡片对象而非表单行。
				"/* ===== 连接管理：卡片网格（auto-fill 随侧栏宽度自适应列数与卡片大小） ===== */",
				".dbt-conncards{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--dbt-card-min,200px),1fr));gap:8px;}",
				".dbt-conncard{background:var(--dbt-surface);border:1px solid var(--dbt-separator);border-radius:var(--dbt-radius-card);padding:12px;display:flex;flex-direction:column;gap:6px;min-width:0;box-sizing:border-box;}",
				".dbt-conncard-head{display:flex;gap:6px;align-items:center;min-width:0;}",
				".dbt-conncard-name{flex:1;min-width:0;font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				// 地址副行单行省略 + title 全文（对齐表注释 treecomment 的展示语言）：多行 break-all 会读作表单字段
				".dbt-conncard-sub{color:var(--dbt-text-secondary);font-family:var(--dbt-mono);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				".dbt-conncard-actions{display:flex;gap:8px;margin-top:auto;}",
				"/* ===== 按数据库类型分组的小节 ===== */",
				".dbt-kindgroup{display:flex;flex-direction:column;gap:8px;}",
				".dbt-kindgroup-head{display:flex;gap:6px;align-items:center;}",
				".dbt-kindgroup-title{display:inline-flex;align-items:center;gap:4px;font-family:var(--dbt-mono);font-size:var(--dbt-caption,11px);font-weight:600;color:var(--dbt-text-secondary);}",
				".dbt-kindgroup-count{font-family:var(--dbt-mono);font-size:var(--dbt-caption-xs,10px);color:var(--dbt-text-secondary);background:var(--dbt-surface-strong);border-radius:999px;padding:1px 6px;line-height:1.4;}",
				// 数据范围编辑器展开时授权卡独占整行（:has 提升网格跨列）：库/模式/表 chips 与日期输入
				// 获得整行宽度，不再挤在 200px 窄卡里；宿主 webview 不支持 :has 时静默降级为原窄卡布局
				".dbt-conncards>.dbt-conncard:has(.dbt-scope-open){grid-column:1/-1;}",
				// 连通状态圆点：装饰性冗余编码（文字状态才是读屏事实源，aria-hidden）；
				// 灰=未测试 / 黄闪=测试中 / 绿=成功 / 红=失败，语义色与 DESIGN 约定一致
				".dbt-statusdot{flex:none;width:8px;height:8px;border-radius:50%;background:var(--dbt-surface-strong);box-sizing:border-box;}",
				".dbt-statusdot.ok{background:var(--dbt-success);}",
				".dbt-statusdot.fail{background:var(--dbt-danger);}",
				".dbt-statusdot.testing{background:var(--dbt-warning);animation:dbt-pulse 1.2s ease-in-out infinite;}",
				"@keyframes dbt-pulse{0%,100%{opacity:1;}50%{opacity:.35;}}",
				".dbt-tree{display:flex;flex-direction:column;}",
				"/* ===== Navicat 式对象树（数据浏览） ===== */",
				".dbt-treerow{display:flex;gap:6px;align-items:center;min-height:var(--dbt-row-h,32px);box-sizing:border-box;padding:0 12px;font-size:13px;cursor:pointer;user-select:none;border-bottom:1px solid var(--dbt-separator);transition:background .15s var(--dbt-ease);}",
				".dbt-treerow:last-child{border-bottom:none;}",
				".dbt-treerow.active{color:var(--dbt-accent);font-weight:600;}",
				".dbt-chev{flex:none;width:12px;text-align:center;color:var(--dbt-text-secondary);font-size:var(--dbt-caption-xs);line-height:1;transition:transform .18s var(--dbt-ease);}",
				".dbt-chev.open{transform:rotate(90deg);}",
				".dbt-chev.leaf{visibility:hidden;}",
				".dbt-treename{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				// 表行注释（Apple 设置列表式）：表名居左、中文注释右对齐置灰，左右分区 + 行间既有分隔线承担
				// 「隔断」职责，中间不留竖线；注释块限宽保证长注释不挤占表名
				".dbt-treecomment{flex:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dbt-text-secondary);font-size:11px;font-weight:400;}",
				/* ===== Navicat 式浏览（内嵌面板，纵向流式）：工具栏 → 对象树 → 面包屑 → 分段 → 内容 → 分页 → 详情栏 ===== */
				".dbt-browse-body{display:flex;flex-direction:column;gap:10px;min-height:0;}",
				// 顶部工具条：连接/库筛选 + 表名搜索（原树内内嵌行上提，树只负责导航）
				// 控件高度全部由 --dbt-ctrl-h 决定，与 .dbt-btn / select / input 完全等高，不靠 padding 拼凑
				".dbt-browse-toolbar{flex:none;padding:6px 10px;background:var(--dbt-surface);border-radius:var(--dbt-radius-card);}",
				".dbt-browse-toolbar select{flex:none;max-width:150px;}",
				".dbt-browse-toolbar input{flex:1 1 120px;min-width:80px;}",
				".dbt-browse-toolbar .dbt-btn{flex:none;}",
				// 对象树外壳：标题行（可折叠）+ 限高滚动树体
				".dbt-browse-treeshell{flex:none;background:var(--dbt-surface);border-radius:var(--dbt-radius-card);overflow:hidden;}",
				".dbt-browse-treehead{display:flex;align-items:center;gap:6px;height:var(--dbt-row-h,32px);box-sizing:border-box;padding:0 10px;font-size:var(--dbt-caption,11px);font-weight:600;color:var(--dbt-text-secondary);cursor:pointer;user-select:none;background:transparent;border:none;width:100%;text-align:left;font-family:inherit;line-height:1;}",
				".dbt-browse-treehead:focus-visible{outline:2px solid var(--dbt-accent);outline-offset:-2px;}",
				".dbt-browse-tree{max-height:240px;overflow-y:auto;}",
				// 面包屑：当前位置（连接 / 库[.模式] / 表），替代此前仅靠树高亮表达位置
				".dbt-browse-crumb{flex:none;display:flex;align-items:center;gap:6px;min-height:var(--dbt-row-h,32px);box-sizing:border-box;font-size:var(--dbt-caption,11px);color:var(--dbt-text-secondary);min-width:0;}",
				".dbt-browse-crumb .dbt-crumb-seg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:38%;}",
				".dbt-browse-crumb .dbt-crumb-sep{flex:none;opacity:.55;}",
				// 表身份补全（更完整布局）：表名旁给类型后缀（视图等，树内同款）与注释（超宽省略，title 全文）
				".dbt-browse-crumb .dbt-crumb-type{flex:none;opacity:.75;}",
				".dbt-browse-crumb .dbt-crumb-comment{flex:none;max-width:22%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				".dbt-browse-crumb strong{color:var(--dbt-text);font-weight:600;}",
				// 对话文本里的 @database:/@db:/@col: 引用 chip（宿主 UserText 管线渲染本插件节点）：
				// 只描边不着色，浅色/深色主题均沿用 currentColor；label 超宽省略
				// 官方引用 chip 同款（composer-editor.reference + ReferenceChip.module.css 的指标与配色）
				".dbt-mention-chip{display:inline-flex;align-items:baseline;gap:3px;padding:0 4px;border-radius:var(--dsw-radius-sm,4px);line-height:inherit;max-width:240px;vertical-align:baseline;color:var(--dsw-alias-state-business-primary,#3b82f6);background:transparent;box-decoration-break:clone;-webkit-box-decoration-break:clone;}",
				".dbt-mention-chip .dbt-mention-marker{flex:none;font-weight:500;}",
				".dbt-mention-chip .dbt-mention-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				"@media (hover: hover){.dbt-mention-chip:hover{background:var(--dsw-alias-state-business-tertiary,#3b82f622);}}",
				// @database:/@db:/@col: 库/表/字段引用入口：常显在名称之前（树行名前/面包屑名前/结构页字段名前/列头名前），
				// 与对话内 @表名 引用 chip 同序；不再悬停浮现（常显避免浮现时行内容横移，入口也易被发现）。
				// 按钮为 24px 命中区 + 14px @ 字形的紧凑图标钮（对齐宿主 Rows .iconButton 规格），
				// 静置 tertiary、悬停 primary，配色走宿主 alias token，旧宿主缺 token 回退插件变量
				".dbt-rowactions{display:inline-flex;flex:none;align-items:center;}",
				".dbt-mention-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:none;border-radius:var(--dsw-radius-xs,4px);background:transparent;cursor:pointer;color:var(--dsw-alias-label-tertiary,var(--dbt-text-secondary));font-size:14px;font-weight:500;line-height:1;}",
				".dbt-mention-btn:hover{color:var(--dsw-alias-label-primary,var(--dbt-text));}",
				".dbt-browse-main{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;}",
				".dbt-browse-tabs{flex:none;}",
				".dbt-browse-content{flex:1;min-height:0;position:relative;display:flex;flex-direction:column;}",
				".dbt-browse-tablewrap{flex:1 1 auto;min-height:120px;overflow:auto;border:none;border-radius:var(--dbt-radius-card);background:var(--dbt-surface);}",
				// 页脚：与工具栏同一控件高度体系，内部按钮/文字垂直居中对齐
				".dbt-browse-footer{flex:none;display:flex;align-items:center;gap:6px;min-height:36px;box-sizing:border-box;padding:4px 8px;background:var(--dsw-alias-bg-base,var(--dbt-canvas-solid));border-radius:var(--dbt-radius-ctrl);flex-wrap:nowrap;overflow-x:auto;}",
				// 分页快跳与内容搜索输入：填充式等高控件（同 .dbt-row input 视觉），窄面板可换行
				".dbt-browse-footer input{flex:none;height:var(--dbt-ctrl-h,28px);box-sizing:border-box;background:var(--dbt-surface-strong);border:none;color:inherit;border-radius:var(--dbt-radius-ctrl);padding:0 10px;font-size:12px;font-family:inherit;}",
				".dbt-browse-footer input:focus{outline:2px solid var(--dbt-accent);outline-offset:-1px;}",
				".dbt-browse-jump{width:64px;text-align:center;appearance:textfield;-moz-appearance:textfield;}",
				".dbt-browse-jump::-webkit-outer-spin-button,.dbt-browse-jump::-webkit-inner-spin-button{-webkit-appearance:none;margin:0;}",
				// 字段筛选窗格（Navicat「Filter & Sort」式条件行）
				// Navicat 构建器密度：窗格不挤占数据区（条件行区限高内部滚动）、行单行不换行、控件定宽对齐
				".dbt-filter-pane{border:1px solid var(--dbt-separator);border-radius:var(--dbt-radius-card);padding:6px;display:flex;flex-direction:column;gap:4px;font-size:12px;background:var(--dsw-alias-bg-base,var(--dbt-canvas-solid));}",
				".dbt-filter-rows{display:flex;flex-direction:column;gap:4px;max-height:150px;overflow:auto;}",
				".dbt-filter-row{display:flex;align-items:center;gap:4px;flex-wrap:nowrap;}",
				".dbt-filter-row select,.dbt-filter-row input{height:24px;box-sizing:border-box;border:1px solid var(--dbt-separator);border-radius:var(--dbt-radius-ctrl);background:var(--dbt-surface);color:inherit;font-size:12px;padding:0 4px;}",
				".dbt-filter-row select{width:140px;flex:0 1 auto;min-width:0;}",
				".dbt-filter-row input{flex:1 1 120px;min-width:80px;}",
				".dbt-filter-row.dbt-filter-off{opacity:.45;}",
				".dbt-filter-row .dbt-filter-logic{width:80px;flex:none;}",
				".dbt-filter-row .dbt-btn{padding:0 8px;flex:none;}",
				// 列头值清单弹层（Navicat 同款）：不透明卡片、限高内部滚动
				".dbt-browse-crumb{position:relative;}",
				".dbt-valuesmenu{position:absolute;top:calc(100% + 4px);right:0;z-index:30;width:240px;max-width:90vw;box-sizing:border-box;border:1px solid var(--dbt-separator);border-radius:var(--dbt-radius-card);padding:8px;display:flex;flex-direction:column;gap:6px;font-size:12px;background:var(--dsw-alias-bg-base,var(--dbt-canvas-solid));box-shadow:var(--dbt-shadow);}",
				".dbt-valuesmenu-list{max-height:180px;overflow:auto;display:flex;flex-direction:column;}",
				// 分页条单行紧凑（窄面板横向滚动兜底）：按钮 24px 高、短内距，避免多行换行压占数据区
				".dbt-browse-footer .dbt-btn{height:24px;min-width:28px;padding:0 6px;font-size:12px;flex:none;justify-content:center;}",
				".dbt-browse-crumb .dbt-btn{height:24px;padding:0 8px;font-size:12px;flex:none;margin-left:0;}",
				".dbt-browse-root .dbt-browse-tablewrap{border-radius:0;}",
				".dbt-browse-footer .dbt-muted{white-space:nowrap;}",
				".dbt-colfilter{border:none;background:transparent;color:inherit;cursor:pointer;padding:0 2px;margin-left:2px;font-size:10px;line-height:1;opacity:.55;}",
				".dbt-colfilter.active{opacity:1;font-weight:700;}",
				"@media (hover:hover) and (pointer:fine){.dbt-colfilter:hover{opacity:1;}}",
				".dbt-browse-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--dbt-text-secondary);font-size:13px;padding:24px 12px;text-align:center;}",
				".dbt-browse-errorbox{display:flex;flex-direction:column;gap:8px;align-items:flex-start;}",
				".dbt-browse-skel{display:flex;flex-direction:column;gap:8px;}",
				".dbt-browse-skelrow{display:flex;gap:8px;}",
				".dbt-browse-skelcell{flex:1;height:24px;background:var(--dbt-surface-strong);border-radius:var(--dbt-radius-pill);}",
				"/* ===== 数据传输（Navicat 式双栏：摘要条 + 源/目标栏 + 信息区） ===== */",
				".dbt-transfer-summary{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;}",
				".dbt-transfer-endpoint{display:flex;align-items:baseline;gap:4px;min-width:0;}",
				".dbt-transfer-endpoint strong,.dbt-transfer-endpoint span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:150px;}",
				".dbt-transfer-cols{display:flex;gap:8px;align-items:stretch;}",
				".dbt-transfer-col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:6px;}",
				".dbt-transfer-coltitle,.dbt-transfer-infotitle{font-size:var(--dbt-caption,11px);font-weight:600;color:var(--dbt-accent);}",
				".dbt-transfer-field{display:flex;flex-direction:column;gap:2px;min-width:0;}",
				".dbt-transfer-fieldlabel{font-size:var(--dbt-caption-xs,10px);color:var(--dbt-text-secondary);}",
				".dbt-transfer-divider{flex:none;align-self:center;color:var(--dbt-text-secondary);}",
				".dbt-transfer-info{border-top:1px solid var(--dbt-separator);padding-top:6px;display:flex;flex-direction:column;gap:3px;}",
				".dbt-transfer-kv{display:grid;grid-template-columns:auto 1fr;gap:2px 8px;margin:0;font-size:var(--dbt-caption-xs,10px);}",
				".dbt-transfer-kv dt{color:var(--dbt-text-secondary);}",
				".dbt-transfer-kv dd{margin:0;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				".dbt-transfer-tablelist{max-height:220px;overflow:auto;border:1px solid var(--dbt-separator);border-radius:var(--dbt-radius-ctrl,6px);padding:3px 0;font-size:12px;background:var(--dbt-surface-strong);}",
				".dbt-tr-group-head{display:flex;align-items:center;gap:6px;padding:3px 8px;min-height:26px;font-weight:600;cursor:pointer;user-select:none;}",
				".dbt-tr-group-head:hover{background:var(--dbt-surface);}",
				".dbt-tr-caret{display:inline-block;width:0;height:0;border-left:4px solid currentColor;border-top:3px solid transparent;border-bottom:3px solid transparent;opacity:.55;transform:rotate(0deg);transition:transform .12s var(--dbt-ease);flex:none;}",
				".dbt-tr-caret.open{transform:rotate(90deg);}",
				".dbt-tr-item{display:flex;align-items:center;padding:1px 8px 1px 26px;min-height:24px;}",
				".dbt-tr-item:hover{background:var(--dbt-surface);}",
				".dbt-tr-pair{display:flex;align-items:center;gap:6px;cursor:pointer;min-width:0;}",
				".dbt-tr-pair span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
				".dbt-tr-comment{color:var(--dbt-text-secondary);font-size:11px;font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0;}",
				".dbt-transfer-options>summary{cursor:pointer;font-size:var(--dbt-caption,11px);color:var(--dbt-text-secondary);padding:4px 0;}",
				"/* ===== 浏览面板：单元格按钮与详情底栏（Apple 分区卡） ===== */",
				".dbt-cellbtn{border:none;background:transparent;color:inherit;font:inherit;padding:0;margin:0;cursor:pointer;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;width:100%;text-align:left;}",
				".dbt-cellbtn:focus-visible{outline:2px solid var(--dbt-accent);outline-offset:-1px;border-radius:2px;}",
				".dbt-celldetail{flex:none;margin-top:10px;padding:12px;background:#2c2c2e;border-radius:var(--dbt-radius-card);display:flex;flex-direction:column;gap:8px;}",
				"@media (prefers-color-scheme: light){.dbt-celldetail{background:#f5f5f7;}}",
				".dbt-celldetail-input{font-family:var(--dbt-mono);font-size:12px;min-height:72px;resize:vertical;background:var(--dbt-surface-strong);border:none;color:inherit;border-radius:var(--dbt-radius-ctrl);padding:8px;width:100%;box-sizing:border-box;}",
				".dbt-celldetail-input:focus{outline:2px solid var(--dbt-accent);outline-offset:-1px;}",
				".dbt-celledit{display:flex;flex-direction:column;gap:8px;}",
				".dbt-celledit textarea{font-family:var(--dbt-mono);font-size:13px;min-height:96px;resize:vertical;background:var(--dbt-surface-strong);border:none;color:inherit;border-radius:var(--dbt-radius-ctrl);padding:5px 12px;}",
				".dbt-celledit textarea:focus{outline:2px solid var(--dbt-accent);outline-offset:-1px;}",
				".dbt-nullchip{display:inline-flex;align-items:center;height:var(--dbt-chip-h,18px);box-sizing:border-box;border:1px solid var(--dbt-warning);color:var(--dbt-warning);border-radius:999px;padding:0 8px;font-size:11px;font-weight:600;line-height:1;}",
				"/* ===== 视图切换入场（仅 transform/opacity；reduced-motion 全局已禁） ===== */",
				"@keyframes dbt-in{from{opacity:0;transform:translateY(4px);}to{opacity:1;transform:none;}}",
				".dbt-view{display:flex;flex-direction:column;gap:10px;animation:dbt-in .22s var(--dbt-ease);}",
				"/* ===== mini segmented（ro/rw 等切换） ===== */",
				".dbt-seg{display:flex;gap:2px;background:var(--dbt-surface);border-radius:var(--dbt-radius-ctrl);padding:2px;}",
				".dbt-seg button{flex:none;display:inline-flex;align-items:center;justify-content:center;height:calc(var(--dbt-ctrl-h,28px) - 4px);box-sizing:border-box;border:none;background:transparent;color:inherit;font-size:12px;line-height:1;padding:0 12px;border-radius:var(--dbt-radius-pill);cursor:pointer;transition:background .18s var(--dbt-ease),box-shadow .18s var(--dbt-ease);}",
				".dbt-seg button.active{background:var(--dbt-seg-active);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12);}",
				"/* ===== hover 仅精确指针（触屏 tap 不残留 hover 底色） ===== */",
				"@media (hover:hover) and (pointer:fine){.dbt-btn:hover{background:var(--dbt-surface-strong);}.dbt-btn.primary:hover{filter:brightness(1.1);}.dbt-btn.danger:hover{background:rgba(255,69,58,.12);}.dbt-listrow:hover{background:var(--dbt-surface-strong);}.dbt-treerow:hover{background:var(--dbt-surface-strong);}.dbt-browse-root .dbt-table tbody tr:hover td{background:var(--dbt-surface-strong);}}",
				"/* ===== 降级：透明度减弱 / 动效减弱 ===== */",
				"@media (prefers-reduced-transparency: reduce){.dbt-overlay{backdrop-filter:none;-webkit-backdrop-filter:none;background:rgba(0,0,0,.55);}.dbt-dialog{backdrop-filter:none;-webkit-backdrop-filter:none;background:#2c2c2e;}.dbt-celldetail{background:#2c2c2e;}.dbt-table th{backdrop-filter:none;-webkit-backdrop-filter:none;background:#1e1e20;}.dbt-browse-root .dbt-table th{background:#1e1e20;}}",
				"@media (prefers-color-scheme: light) and (prefers-reduced-transparency: reduce){.dbt-dialog{background:#f2f2f7;}.dbt-celldetail{background:#f2f2f7;}.dbt-table th,.dbt-browse-root .dbt-table th{background:#f2f2f7;}}",
				"@media (prefers-reduced-motion: reduce){.dbt-panel *,.dbt-browse-root *{transition:none!important;animation:none!important;}.dbt-btn:active{transform:none;}}",
			].join("\n");
			document.head.appendChild(styleEl);
		}

		function DangerDialog(props) {
			const ch = props.challenge; // {statement, danger, reason, resolve, target?, params?, title?, confirmLabel?, hint?}
			const dialogRef = React.useRef(null);
			const cancelRef = React.useRef(null);
			const titleId = "dbt-confirm-title";
			function done(v) { props.onClose(); ch.resolve(v); }
			// 键盘契约：Escape=取消；Tab/Shift+Tab 在「确认执行」「取消」两枚按钮间循环锁定，焦点不逃出对话框
			function onKeyDown(e) {
				if (e.key === "Escape") { e.preventDefault(); done(false); return; }
				if (e.key !== "Tab") return;
				const dialog = dialogRef.current;
				if (!dialog) return;
				const btns = dialog.querySelectorAll("button");
				if (btns.length === 0) return;
				const first = btns[0];
				const last = btns[btns.length - 1];
				const doc = dialog.ownerDocument || document;
				if (!dialog.contains(doc.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
				if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
				else if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
			}
			// 挂载后焦点落「取消」：次动作为键盘默认，防回车/空格误触危险确认
			React.useEffect(() => {
				if (cancelRef.current && typeof cancelRef.current.focus === "function") cancelRef.current.focus();
			}, []);
			// 有 params 时 pre 展示代入后的完整语句（? → 字面量）；params 为空/非法 JSON 视为无参数
			let hasParams = false;
			try {
				const parsed = typeof ch.params === "string" ? JSON.parse(ch.params) : ch.params;
				if (Array.isArray(parsed) && parsed.length > 0) hasParams = true;
			} catch (e) { /* 非法 JSON：按无参数展示 */ }
			const shownStatement = hasParams ? renderStatementWithParams(ch.statement, ch.params) : (ch.statement || "(?)");
			// 目标条徽标：ro=muted、rw=danger，形状对齐 kind 徽标（纯内联样式，样式块不承载对话框专属规则）
			const target = ch.target;
			const modeBadge = target && target.mode
				? React.createElement("span", {
					style: {
						background: "var(--dbt-surface-strong, rgba(120,120,128,.18))",
						borderRadius: "6px",
						padding: "2px 6px",
						fontSize: "11px",
						lineHeight: 1.45,
						fontWeight: 600,
						color: target.mode === "rw" ? "var(--dbt-danger, #ff453a)" : "var(--dbt-text-secondary, rgba(235,235,245,.6))",
					},
				}, target.mode === "rw" ? t("modeRw") : t("modeRo"))
				: null;
			return React.createElement(
				"div",
				{ className: "dbt-overlay", onClick: () => done(false), onKeyDown },
				React.createElement(
					"div",
					{
						className: "dbt-dialog",
						onClick: (e) => e.stopPropagation(),
						role: "dialog",
						"aria-modal": "true",
						"aria-labelledby": titleId,
						ref: dialogRef,
					},
					// macOS alert 风格：纯文字标题 + danger 色，不用 emoji；title 可被 challenge 覆盖（如删除连接）
					React.createElement("strong", { id: titleId, style: { color: "var(--dbt-danger, #ff453a)" } }, ch.title || t("needConfirmTitle")),
					// 目标条：连接名（semibold 主行）+ kind/db（muted）+ ro/rw 徽标；target 缺失不渲染
					target && target.conn ? React.createElement(
						"div",
						{ className: "dbt-row" },
						React.createElement("strong", { style: { fontWeight: 600, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, target.conn),
						target.kind ? React.createElement("span", { className: "dbt-muted" }, kindLabel(target.kind)) : null,
						target.db ? React.createElement("span", { className: "dbt-muted" }, target.db) : null,
						modeBadge,
					) : null,
					React.createElement("pre", null, shownStatement),
					hasParams ? React.createElement(
						"div",
						{ className: "dbt-muted", style: { fontFamily: MONO_FONT, wordBreak: "break-all" } },
						t("confirmParams") + " " + (typeof ch.params === "string" ? ch.params : JSON.stringify(ch.params)),
					) : null,
					// 风险等级/原因行仅服务端危险判定场景渲染（删除连接等本地确认无此二字段）
					(ch.danger || ch.reason) ? React.createElement(
						"div",
						{ className: "dbt-muted" },
						t("dangerLevel") + ": " + (ch.danger || "danger") + " · " + t("reason") + ": " + (ch.reason || "-"),
					) : null,
					React.createElement("div", { className: "dbt-muted" }, ch.hint || t("confirmHint")),
					React.createElement(
						"div",
						// 末对齐由样式层 .dbt-dialog .dbt-row 规则承担，无需内联 style
						{ className: "dbt-row" },
						React.createElement("button", { className: "dbt-btn danger", onClick: () => done(true) }, ch.confirmLabel || t("confirmRun")),
						React.createElement("button", { className: "dbt-btn", onClick: () => done(false), ref: cancelRef }, t("confirmCancel")),
					),
				),
			);
		}

		/* ---------------- 连接管理 ---------------- */
		// encrypt 默认 'auto'：对齐 Navicat 的「自动」策略（适配器按服务端能力协商），
		// 而不是把「强制加密」当默认，避免老实例连不上时用户被迫先找开关。
		// oracle.serviceType 默认 'service'（服务名）；'sid' 时服务端拼完整 TNS 描述符。
		const EMPTY_FORM = { id: "", kind: "mysql", name: "", mode: "url", url: "", urlUser: "", urlPassword: "", host: "", port: "", user: "", password: "", database: "", serviceType: "service", ociLibDir: "", tlsMinVersion: "", encrypt: "auto", trustServerCertificate: false, serverName: "", caCert: "", ssl: false };

		/** 是否有任一高级选项字段被存过（编辑时据此默认落在「高级」页，避免用户看不到自己存过的配置）：
		 *  sqlserver 的 TLS 族 + oracle 的 OCI 库目录族 */
		function hasAdvancedTls(meta) {
			if (!meta) return false;
			return !!(meta.tlsMinVersion || meta.serverName || meta.caCert || meta.trustServerCertificate || meta.ociLibDir
				|| (meta.encrypt !== undefined && meta.encrypt !== null && meta.encrypt !== "" && meta.encrypt !== "auto"));
		}

		// ssl 开关真实生效的库（适配器侧消费 conn.ssl 的全部种类）。连接弹窗的「SSL」页签只对这些库出现——
		// 与 Navicat 的 SSL 页签库集合一致（Navicat 18 手册：SSL 仅 MySQL/PostgreSQL/MariaDB/MongoDB/Redis）；
		// 其余库（sqlserver/oracle/dmdb/sqlite）的加密出口在「高级」页或连接 URL，不放一个不生效的开关。
		const SSL_TAB_KINDS = ["mysql", "postgresql", "gaussdb", "mongodb", "redis"];

		// 口令弹窗（ManageView 局部复用，导出/导入共用）：键盘契约对齐 DangerDialog
		// （Escape=取消、Tab 在对话框内循环锁定）；差异：初始焦点在口令输入框，确认按钮主色。
		// ponytail: 仅两处使用，故为 ManageView 内部局部组件，不抽通用模块。
		function PassphraseDialog(props) {
			const [value, setValue] = React.useState("");
			const [err, setErr] = React.useState(""); // 就地错误（如口令过短）；读屏经 role=alert 播报
			const inputRef = React.useRef(null);
			const dialogRef = React.useRef(null);
			const titleId = "dbt-pass-title";
			function done(v) { props.onClose(v); }
			function submit() {
				const v = value.trim();
				if (v.length < 8) { setErr(t("passphraseHint")); return; } // 与服务端 PASSPHRASE_MIN=8 对齐（服务端为权威边界）
				done(v);
			}
			function onKeyDown(e) {
				if (e.key === "Escape") { e.preventDefault(); done(null); return; }
				if (e.key === "Enter" && e.target === inputRef.current) { e.preventDefault(); submit(); return; }
				if (e.key !== "Tab") return;
				const dialog = dialogRef.current;
				if (!dialog) return;
				const els = dialog.querySelectorAll("input,button");
				if (els.length === 0) return;
				const first = els[0];
				const last = els[els.length - 1];
				const doc = dialog.ownerDocument || document;
				if (!dialog.contains(doc.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
				if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
				else if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
			}
			// 挂载后焦点落口令输入框（与 DangerDialog 落「取消」不同：本弹窗无危险语义，输入即主路径）
			React.useEffect(() => {
				if (inputRef.current && typeof inputRef.current.focus === "function") inputRef.current.focus();
			}, []);
			return React.createElement(
				"div",
				{ className: "dbt-overlay", onClick: () => done(null), onKeyDown },
				React.createElement(
					"div",
					{
						className: "dbt-dialog",
						onClick: (e) => e.stopPropagation(),
						role: "dialog",
						"aria-modal": "true",
						"aria-labelledby": titleId,
						ref: dialogRef,
					},
					React.createElement("strong", { id: titleId }, props.title),
					React.createElement("input", {
						type: "password",
						"aria-label": t("passphrase"),
						placeholder: t("passphrase"),
						autoComplete: "off",
						value,
						ref: inputRef,
						onChange: (e) => { setValue(e.target.value); if (err) setErr(""); },
					}),
					React.createElement("div", { className: "dbt-muted" }, t("passphraseHint")),
					err ? React.createElement("div", { className: "dbt-err", role: "alert" }, err) : null,
					React.createElement(
						"div",
						{ className: "dbt-row" },
						React.createElement("button", { className: "dbt-btn primary", onClick: submit }, props.confirmLabel),
						React.createElement("button", { className: "dbt-btn", onClick: () => done(null) }, t("cancel")),
					),
				),
			);
		}
		// 通用表格渲染：columns + rows（审计列表与查询结果共用）；wrapClass 可选（浏览弹窗用自适应高度容器）
		function resultTable(columns, rows, cellTitles, wrapClass, rowProps) {
			// rowProps(i)：可选的行级 props 工厂（如结构页字段行 onDoubleClick 插入 @col: 引用）
			return React.createElement(
				"div",
				{ className: wrapClass || "dbt-tablewrap" },
				React.createElement(
					"table",
					{ className: "dbt-table" },
					React.createElement(
						"thead",
						null,
						React.createElement("tr", null, columns.map((c, i) => React.createElement("th", { key: i }, c))),
					),
					React.createElement(
						"tbody",
						null,
						rows.map((row, i) =>
							React.createElement("tr", { key: i, ...(rowProps ? rowProps(i) : null) },
								row.map((cell, j) =>
									React.createElement("td", { key: j, title: React.isValidElement(cell) ? undefined : cellTitles ? cellTitles(row, cell, j) : cell === null ? "NULL" : String(cell) },
										// NULL 用 muted 弱化；React 元素（行内操作按钮）原样渲染；其余保持 String(cell) 渲染语义不变
										cell === null ? React.createElement("span", { className: "dbt-muted" }, "NULL") : React.isValidElement(cell) ? cell : String(cell)))),
						),
					),
				),
			);
		}

	/* ---------------- 单元格写回：方言与命令构造（纯函数层，PreviewGrid 与测试共用） ---------------- */
		// Stryker restore all（以下至 buildMongoOp 为变异目标区）
		// 统一返回形状：{ ok:true, ops:[{statement, params?, database?}] }（多条顺序执行，如 redis 两步）
		// 或 { ok:false, error:"<i18n key>" }（error 为 key 名，组件侧 t() 本地化；null 表示通用错误）

		// 方言判定：q=问号占位符（mysql/sqlite/sqlserver，sqlserver 的 @pN 由适配器内部重写）、
		// dollar=$n（postgresql/gaussdb）、colon=:n（oracle/dmdb）
		function dialectOf(kind) {
			if (kind === "mysql" || kind === "sqlite" || kind === "sqlserver") return "q";
			if (kind === "postgresql" || kind === "gaussdb") return "dollar";
			if (kind === "oracle" || kind === "dmdb") return "colon";
			if (kind === "redis") return "redis";
			if (kind === "mongodb") return "mongo";
			return null;
		}

		// 标识符引用：mysql 用反引号（内部双写转义），sqlserver 用方括号（] 双写转义），
		// 其余统一双引号（内部双写转义）
		function quoteIdent(kind, name) {
			if (kind === "sqlserver") return "[" + String(name).split("]").join("]]") + "]";
			const q = kind === "mysql" ? "`" : "\"";
			return q + String(name).split(q).join(q + q) + q;
		}

		// 单元格文本 → 写回值：JSON 可解析且结果非字符串才用解析值（类型不漂移：显示 "123" 保持字符串，
		// 数字列显示 123 → parse 得 number 123）
		function parseCellText(text) {
			try {
				const v = JSON.parse(text);
				if (typeof v !== "string") return v;
			} catch (e) { /* 非 JSON 按原字符串 */ }
			return text;
		}

		// 截断/BLOB 标记（后端 normalize 产物）：命中即禁止就地编辑，防旧值覆盖真实数据
		function isTruncatedCell(text) {
			const s = String(text);
			// sql-shared 嵌套 JSON 以 "…[已截断]" 结尾；redis/mongo/oracle/dmdb 的 "…[截断,共N字符]"
			// 结尾是"字符]"，endsWith 永不命中，故该形态用 includes 检测
			return s.endsWith("…[已截断]") || s.includes("…[截断,共");
		}
		function isBlobCell(text) {
			const s = String(text);
			return s.startsWith("[BLOB ") && s.endsWith("bytes]");
		}

		// SQL 6 库 UPDATE 构造：全限定表名 + 方言占位符 + 主键 WHERE；params 顺序 = [新值(非 NULL 时), ...pkValues]
		function buildUpdate(kind, tableName, dbRef, schemaName, colName, newRawText, isNull, pkCols, pkValues) {
			if (!Array.isArray(pkCols) || pkCols.length === 0 || !colName || !tableName) {
				return { ok: false, error: "noPkHint" };
			}
			// 表全限定：pg/gauss 用 schema 前缀（库由 execute 的 database 参数路由，语句内不写库名）；
			// mysql 表名同样带库名（execute 的 database 参数已按库路由，全限定在目标库上执行等价，双保险）；
			// oracle/dmdb 的 dbRef 即 OWNER；sqlite 仅表名；
			// sqlserver 有 schema 时写 [库].[schema].[表] 三段
			// execute 的 database 参数只传库名（db.schema 形态取点前段），连接目标只能是库，schema 靠语句内全限定
			let table;
			if (kind === "postgresql" || kind === "gaussdb") {
				table = schemaName
					? quoteIdent(kind, schemaName) + "." + quoteIdent(kind, tableName)
					: quoteIdent(kind, tableName);
			} else if (kind === "mysql" || kind === "oracle" || kind === "dmdb") {
				table = quoteIdent(kind, dbRef) + "." + quoteIdent(kind, tableName);
			} else if (kind === "sqlserver") {
				// 无 schema 时只写表名：T-SQL 两段式是 schema.object（不是 database.object），
				// 写 [库].[表] 会被解析成 schema=库名 → 报 208 对象不存在；库由 database 参数路由
				// （适配器按库名切池），与 pg/gauss 分支同构。
				table = schemaName
					? quoteIdent(kind, String(dbRef).split(".")[0]) + "." + quoteIdent(kind, schemaName) + "." + quoteIdent(kind, tableName)
					: quoteIdent(kind, tableName);
			} else {
				table = quoteIdent(kind, tableName);
			}
			const dialect = dialectOf(kind);
			// 占位符编号按 params 顺序：新值（非 NULL 时占 1 号）→ 主键逐列
			const params = [];
			const ph = (i) => (dialect === "dollar" ? "$" + i : dialect === "colon" ? ":" + i : "?");
			let setSql;
			if (isNull) {
				setSql = quoteIdent(kind, colName) + " = NULL";
			} else {
				params.push(parseCellText(newRawText));
				setSql = quoteIdent(kind, colName) + " = " + ph(params.length);
			}
			const wheres = pkCols.map((c, i) => quoteIdent(kind, c) + " = " + ph((isNull ? 0 : 1) + i + 1));
			for (const v of (pkValues || [])) params.push(v);
			return {
				ok: true,
				ops: [{
					statement: "UPDATE " + table + " SET " + setSql + " WHERE " + wheres.join(" AND "),
					params,
					database: kind === "sqlite" ? undefined : dbRef.split(".")[0],
				}],
			};
		}

		// Redis 写命令构造（命令数组 JSON 化后经 execute 透传）：仅数据位（value/score/member）可改，
		// 键名/字段名只读；list/stream 与 NULL 写入不支持
		function buildRedisOp(tableName, tableType, columns, rowValues, colName, newRawText, isNull) {
			if (tableType === "list" || tableType === "stream" || isNull) {
				return { ok: false, error: "redisTypeRo" };
			}
			const valueOf = (col) => rowValues[columns.indexOf(col)];
			const one = (args) => ({ ok: true, ops: [{ statement: JSON.stringify(args) }] });
			const two = (a, b) => ({ ok: true, ops: [{ statement: JSON.stringify(a) }, { statement: JSON.stringify(b) }] });
			if (tableType === "string") {
				if (colName === "value") return one(["SET", tableName, newRawText]);
				if (colName === "key") return { ok: false, error: "readOnlyRo" };
			} else if (tableType === "hash") {
				if (colName === "value") return one(["HSET", tableName, valueOf("field"), newRawText]);
				if (colName === "field") return { ok: false, error: "readOnlyRo" };
			} else if (tableType === "zset") {
				if (colName === "score") {
					const score = Number(newRawText);
					if (!Number.isFinite(score)) return { ok: false, error: null };
					return one(["ZADD", tableName, score, valueOf("member")]);
				}
				if (colName === "member") {
					// member 是有序集身份值：两步「删旧加新」，score 保持原值
					return two(["ZREM", tableName, valueOf("member")], ["ZADD", tableName, valueOf("score"), newRawText]);
				}
			} else if (tableType === "set") {
				if (colName === "member") return two(["SREM", tableName, valueOf("member")], ["SADD", tableName, newRawText]);
			}
			return { ok: false, error: "redisTypeRo" };
		}

		// MongoDB updateOne 命令文档构造：$set 单字段；filter 的 _id 按主键类型用 $oid 表达，
		// date 列字符串值包 $date（Extended JSON 由服务端 reviveEjson 复活为 BSON 类型）
		function buildMongoOp(tableName, idValue, idIsObjectId, colName, newRawText, isNull, colDataType) {
			if (colName === "_id") return { ok: false, error: "readOnlyRo" };
			let value = isNull ? null : parseCellText(newRawText);
			if (!isNull && typeof value === "string" && typeof colDataType === "string" && colDataType.startsWith("date")) {
				value = { "$date": value };
			}
			const filter = idIsObjectId ? { _id: { "$oid": idValue } } : { _id: idValue };
			return {
				ok: true,
				ops: [{ statement: JSON.stringify({ updateOne: tableName, filter, update: { "$set": { [colName]: value } } }) }],
			};
		}

		// 危险确认对话框展示用：把语句里的 ? 占位符逐个替换为参数的字面渲染（仅展示，不参与真实执行）
		// params 支持 JSON 字符串/数组/undefined；字符串加单引号并内部双写转义，数字/布尔原样，
		// null/undefined 渲染为 NULL；字面量超 120 字符截断加省略号；占位符多于参数时剩余 ? 原样保留
		function renderStatementWithParams(statement, params) {
			let arr = params;
			if (typeof arr === "string") {
				try { arr = JSON.parse(arr); } catch (e) { arr = null; }
			}
			if (!Array.isArray(arr)) arr = [];
			const lit = (v) => {
				let s;
				if (v === null || v === undefined) s = "NULL";
				else if (typeof v === "number" || typeof v === "boolean") s = String(v);
				else s = "'" + String(v).split("'").join("''") + "'";
				return s.length > 120 ? s.slice(0, 120) + "…" : s;
			};
			const parts = String(statement == null ? "" : statement).split("?");
			return parts.map((seg, i) => (i === parts.length - 1 ? seg : seg + (i < arr.length ? lit(arr[i]) : "?"))).join("");
		}

		/* ---------------- 控制台工具纯函数（语句切分 / 格式化方言 / 导出 / 耗时，ConsoleView 与测试共用） ---------------- */

		// sql-formatter 方言映射（vendor bundle 的 format() 用）；mongodb/redis 非 SQL 方言返回 null
		function fmtDialectOf(kind) {
			if (kind === "mysql") return "mysql";
			if (kind === "postgresql" || kind === "gaussdb") return "postgresql";
			if (kind === "sqlite") return "sqlite";
			if (kind === "oracle" || kind === "dmdb") return "plsql";
			if (kind === "sqlserver") return "transactsql";
			return null;
		}

		// SQL 文本 → 语句列表 [{ text, start }]：text 为原文切片（保留内部注释/空白），start 为语句
		// 首字符偏移（跳过前导空白/注释，错误就地显示后定位光标用）。词法跳过与 lang-sql 方言 spec
		// 一一对应：单/双引号字符串（双写转义；反斜杠转义是 MySQL 专有语义，其它 kind 按标准 SQL）、
		// -- 行注释（slashComments）、/* */ 块注释、$$...$$ dollar-quoting（doubleDollarQuotedStrings，仅
		// postgresql/gaussdb）、MySQL DELIMITER 自定义分隔符（客户端指令：仅语句缓冲为空时切换后续
		// 分隔符，指令行不产生语句）、Oracle/达梦 BEGIN..END 块（块内分号不切分；CREATE
		// PROCEDURE/FUNCTION 体的分号由该块覆盖）、SQL Server [方括号] 标识符与 GO 批分隔符
		// （GO 支持重复计数与行尾 -- 注释；GO n 按总数语义展开上一批）。
		// 空/纯注释语句被过滤；无尾分隔符的最后一条也返回。
		// ponytail: depth 计数不识别 CASE..END/LOOP/IF 等（块内混用可能提前切分）；需要时换完整 PL/SQL 词法
		// GO n 的重复上限：GO 是客户端批分隔符，n 次展开会成倍放大执行请求数，钳制防手滑/恶意写出天量请求
		const GO_REPEAT_MAX = 1000;
		function splitSqlStatements(sql, kind) {
			const src = String(sql == null ? "" : sql);
			const out = [];
			const isWord = (c) => /[A-Za-z0-9_$]/.test(c);
			let sep = ";";
			let i = 0, stmtStart = 0, contentStart = 0, hasContent = false, depth = 0; // depth: BEGIN..END 嵌套计数
			let batchFrom = 0; // 当前批（GO 之间）在 out 中的起始下标，供 GO n 整批重复用
			while (i < src.length) {
				const c = src[i];
				if (c === "-" && src[i + 1] === "-") { // -- 行注释至行尾
					while (i < src.length && src[i] !== "\n") i++;
					continue;
				}
				if (c === "/" && src[i + 1] === "*") { // /* 块注释至 */（未闭合则吞到结尾）
					i += 2;
					while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++;
					i = Math.min(src.length, i + 2);
					continue;
				}
				if (c === "'" || c === '"' || (kind === "mysql" && c === "`")) { // 引号串：双写转义；反斜杠转义仅 MySQL 语义
					if (!hasContent) contentStart = i;
					hasContent = true;
					i++;
					while (i < src.length) {
						// 反斜杠转义是 MySQL 专有语义；其它 kind（pg/oracle/sqlite/sqlserver）按标准 SQL，
						// \ 是普通字符（T-SQL 下 'C:\temp\' 正常闭合，否则会误吞后续语句）
						if (kind === "mysql" && src[i] === "\\") { i += 2; continue; }
						if (src[i] === c) {
							if (src[i + 1] === c) { i += 2; continue; } // 双写转义
							i++;
							break;
						}
						i++;
					}
					continue;
				}
				// [方括号] 标识符（sqlserver）：内部 ; 不切分，]] 为转义（方括号内反斜杠无转义语义）
				if (kind === "sqlserver" && c === "[") {
					if (!hasContent) contentStart = i;
					hasContent = true;
					i++;
					while (i < src.length) {
						if (src[i] === "]") {
							if (src[i + 1] === "]") { i += 2; continue; }
							i++;
							break;
						}
						i++;
					}
					continue;
				}
				if ((kind === "postgresql" || kind === "gaussdb") && c === "$" && src[i + 1] === "$") {
					if (!hasContent) contentStart = i; // $$dollar 串至下一 $$（未闭合则吞到结尾）
					hasContent = true;
					i += 2;
					while (i < src.length && !(src[i] === "$" && src[i + 1] === "$")) i++;
					i = Math.min(src.length, i + 2);
					continue;
				}
				// DELIMITER <sep> 客户端指令：仅当前语句缓冲无内容时生效（mysql cli 行首语义）
				if (kind === "mysql" && depth === 0 && !hasContent
					&& (i === 0 || !isWord(src[i - 1]))
					&& src.slice(i, i + 9).toUpperCase() === "DELIMITER"
					&& (src[i + 9] === " " || src[i + 9] === "\t")) {
					let j = i + 9, e = j;
					while (e < src.length && src[e] !== "\n" && src[e] !== "\r") e++;
					while (j < e && (src[j] === " " || src[j] === "\t")) j++;
					if (j < e) { sep = src.slice(j, e); stmtStart = e; i = e; continue; }
				}
				// GO 批分隔符（sqlserver）：独占一行——行首可缩进、行尾可跟空白与 -- 行注释，
				// 可带重复计数（GO 3 = 上一批执行 3 次，总数语义，与 sqlcmd 一致）；大小写不敏感；
				// GO 行本身不产生语句。计数超 GO_REPEAT_MAX 时截断（防天量请求）。
				if (kind === "sqlserver" && depth === 0 && (i === 0 || src[i - 1] === "\n")) {
					let j = i;
					while (j < src.length && (src[j] === " " || src[j] === "\t")) j++;
					if (src.slice(j, j + 2).toUpperCase() === "GO" && !isWord(src[j + 2] || " ")) {
						let k = j + 2, count = 1;
						while (k < src.length && (src[k] === " " || src[k] === "\t")) k++;
						if (src[k] >= "0" && src[k] <= "9") { // 可选重复计数：GO 0 / GO 1 均等同 1 次
							let n = 0;
							while (k < src.length && src[k] >= "0" && src[k] <= "9") {
								n = Math.min(n * 10 + (src.charCodeAt(k) - 48), GO_REPEAT_MAX);
								k++;
							}
							count = Math.max(1, n);
						}
						while (k < src.length && (src[k] === " " || src[k] === "\t")) k++;
						if (src[k] === "-" && src[k + 1] === "-") { // 行尾注释：GO -- 说明
							while (k < src.length && src[k] !== "\n") k++;
						}
						if (k >= src.length || src[k] === "\n" || src[k] === "\r") { // 确认行尾：行内 GO 不算
							if (hasContent) {
								// 语句切到 GO 行首前一行的行尾换行之前（text 不带 GO 行前导换行）
								let end = i;
								if (end > stmtStart && src[end - 1] === "\n") end -= src[end - 2] === "\r" ? 2 : 1;
								out.push({ text: src.slice(stmtStart, end), start: contentStart });
							}
							// 批重复：把刚切出的当前批再追加 count-1 遍（总数语义；复制对象，不共享引用）
							if (count > 1 && out.length > batchFrom) {
								const batch = out.slice(batchFrom);
								for (let r = 1; r < count; r++) {
									for (const s of batch) out.push({ text: s.text, start: s.start });
								}
							}
							batchFrom = out.length; // 下一批从后续新语句开始
							i = k;
							stmtStart = k;
							contentStart = k;
							hasContent = false;
							continue;
						}
					}
				}
				// BEGIN/END 词计数（oracle/dmdb）：块内分号不切分；END 不把 depth 减到负（顶层 CASE..END 不受影响）
				if ((kind === "oracle" || kind === "dmdb") && (i === 0 || !isWord(src[i - 1]))) {
					if (src.slice(i, i + 5).toUpperCase() === "BEGIN" && !isWord(src[i + 5] || " ")) {
						if (!hasContent) contentStart = i;
						depth++; hasContent = true; i += 5; continue;
					}
					if (src.slice(i, i + 3).toUpperCase() === "END" && !isWord(src[i + 3] || " ")) {
						if (depth > 0) depth--;
						if (!hasContent) contentStart = i;
						hasContent = true; i += 3; continue;
					}
				}
				if (depth === 0 && src.startsWith(sep, i)) { // 语句终止：收割有内容的语句
					if (hasContent) out.push({ text: src.slice(stmtStart, i), start: contentStart });
					i += sep.length;
					stmtStart = i;
					contentStart = i;
					hasContent = false;
					continue;
				}
				if (!/\s/.test(c)) { if (!hasContent) contentStart = i; hasContent = true; }
				i++;
			}
			if (hasContent) out.push({ text: src.slice(stmtStart), start: contentStart }); // 无尾分隔符的最后一条
			return out;
		}

		// 结果导出：CSV 侧 NULL/undefined → 空串，含逗号/引号/换行的值按 RFC 4180 双引号包裹且内部
		// 双写转义，行尾统一 \r\n；JSON 侧 NULL 保留 null（不落为空串，避免与空字符串列混淆）
		function csvCell(v) {
			const s = v == null ? "" : String(v);
			return /[",\r\n]/.test(s) ? '"' + s.split('"').join('""') + '"' : s;
		}
		function toCsv(columns, rows) {
			const cols = Array.isArray(columns) ? columns : [];
			const lines = [cols.map(csvCell).join(",")];
			for (const row of (Array.isArray(rows) ? rows : [])) {
				lines.push(cols.map((_, i) => csvCell((row || [])[i])).join(","));
			}
			return lines.join("\r\n") + "\r\n";
		}
		function toJson(columns, rows) {
			const cols = Array.isArray(columns) ? columns : [];
			return JSON.stringify((Array.isArray(rows) ? rows : []).map((row) => {
				const o = {};
				cols.forEach((c, i) => { o[c] = (row || [])[i] == null ? null : (row || [])[i]; });
				return o;
			}));
		}

		// 耗时展示：<1000ms 取整为 "N ms"，否则秒保留两位小数
		function fmtMs(n) {
			return n < 1000 ? Math.round(n) + " ms" : (n / 1000).toFixed(2) + " s";
		}

		// Stryker disable all（buildMongoOp 之后：以下 auditTable/KIND_DEFAULTS/buildEditForm 为连接表单工具，无单元断言）
		function auditTable(audit) {
			return resultTable(
				[t("auditTime"), t("auditAction"), t("auditConn"), t("auditDetail")],
				audit.map((a) => [
					a.ts || "",
					(a.action || "") +
						(a.ok === false ? "（" + t("auditDenied") + (a.error ? "：" + a.error : "") + "）" : "") +
						(a.confirmed ? "（" + t("auditConfirmed") + "）" : ""),
					a.connId || "",
					a.statement || "",
				]),
				// statement 全文进 td：视觉截断由 .dbt-table td 的 ellipsis 承担，title 悬浮看全文
			);
		}

		// 各数据库官方默认连接参数（分字段方式自动填充；用户仍可改）
		const KIND_DEFAULTS = {
			mysql: { host: "127.0.0.1", port: 3306, user: "root" },
			postgresql: { host: "127.0.0.1", port: 5432, user: "postgres", database: "postgres" },
			gaussdb: { host: "127.0.0.1", port: 8000, user: "gaussdb", database: "postgres" },
			sqlite: {},
			redis: { host: "127.0.0.1", port: 6379 },
			mongodb: { host: "127.0.0.1", port: 27017, database: "test" },
			oracle: { host: "127.0.0.1", port: 1521, user: "system" },
			dmdb: { host: "127.0.0.1", port: 5236, user: "SYSDBA" },
			sqlserver: { host: "127.0.0.1", user: "sa" },
		};

		/**
		 * 按当前 kind 重填官方默认值。语义：用户手动改过的字段（dirty）保留，
		 * 其余字段重置为该库默认值；该库无此字段时清空（如 sqlite 无 host/port）。
		 */
		function withKindDefaults(form, dirty) {
			const def = KIND_DEFAULTS[form.kind] || {};
			const next = Object.assign({}, form);
			for (const k of ["host", "port", "user", "database"]) {
				if (dirty && dirty.has(k)) continue; // 手改过 → 保留
				next[k] = def[k] !== undefined ? String(def[k]) : "";
			}
			return next;
		}

		/** URL→分字段的字段反解：只取可信部分。safeUrl 仅脱敏密码段（用户名/主机/端口为真值），
		 *  密码不可反解——留空走编辑语义，clearUrl 时由服务端迁移 URL 内嵌密码。非法 URL 返回 null。 */
		function urlToFieldsPatch(url) {
			if (!url) return null;
			try {
				const u = new URL(url);
				const decoded = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
				const patch = {
					host: u.hostname,
					port: u.port,
					user: decoded(u.username),
					database: decoded(u.pathname.replace(/^\//, "")),
				};
				// oracle 专有参数反解：URL 带了才带上（切分字段模式不丢 SID/OCI 配置）
				const st = u.searchParams.get("serviceType");
				if (st === "sid" || st === "service") patch.serviceType = st;
				const oci = (u.searchParams.get("ociLibDir") || "").trim();
				if (oci) patch.ociLibDir = oci;
				return patch;
			} catch {
				return null;
			}
		}

		/** 新建表单初始态：分字段模式 + 当前 kind 的官方默认值 */
		const freshForm = () => withKindDefaults({ ...EMPTY_FORM, mode: "fields" });

		/** 编辑回填：从 meta 还原已存配置（密码不出库，留空=保留原密码）。
		 *  url 方式 → 回填脱敏 url；分字段方式 → 回填 host/port/user/database 与 TLS 相关项。 */
		function buildEditForm(c) {
			const mode = c.mode || (c.safeUrl ? "url" : "fields");
			return {
				...EMPTY_FORM,
				id: c.id, kind: c.kind, name: c.name || "", mode,
				url: c.safeUrl || "",
				urlUser: "", urlPassword: "",
				host: c.host || "", port: c.port != null ? String(c.port) : "",
				user: c.user || "", database: c.database || "",
				// oracle 高级项：serviceType 仅 'sid' 合法（其余/缺省回落 'service'）；ociLibDir 留空=Thin 模式
				serviceType: c.serviceType === "sid" ? "sid" : "service",
				ociLibDir: c.ociLibDir || "",
				tlsMinVersion: c.tlsMinVersion || "",
				// encrypt 四态：'auto'（推荐，交适配器协商）/ true / false / 'strict'，回填时保持原样。
				// 缺省（老记录没有该键）回落到 EMPTY_FORM 的 'auto'：下拉已无空值项，
				// 回填空串会让 select 显示为空白选中项。
				encrypt: typeof c.encrypt === "boolean" ? String(c.encrypt)
					: (c.encrypt === "strict" || c.encrypt === "auto" ? c.encrypt : EMPTY_FORM.encrypt),
				trustServerCertificate: !!c.trustServerCertificate,
				serverName: c.serverName || "",
				caCert: c.caCert || "",
				ssl: !!c.ssl,
				// sqlserver NTLM：表单无专属输入，纯透传（同 ssl）——编辑重发 fields 是整体替换，漏发即静默降级回 SQL 登录
				auth: c.auth === "ntlm" ? "ntlm" : "sql",
				domain: c.domain || "",
			};
		}

	// UI 组件渲染层无单元断言（纯函数层止于此），禁用至文件尾
	// Stryker disable all
	// 键盘焦点环（单一事实源，ConnDialog/ManageView/treerow/preview tr 共用）：样式块本轮冻结、
	// :focus-visible 无内联 style 通道，focus 事件中探测键盘聚焦后直写 accent 内缩描边，blur 还原。
	// selfCheck=true 用于行容器（tr）：子元素聚焦冒泡（React onFocus 走 focusin）时忽略，仅行自身生效。
	function focusRingProps(selfCheck) {
		return {
			onFocus: (e) => {
				const el = e.currentTarget;
				if (selfCheck && e.target !== el) return;
				if (el.matches && el.matches(":focus-visible")) {
					el.style.outline = "2px solid var(--dbt-accent, #0a84ff)";
					el.style.outlineOffset = "-1px";
				}
			},
			onBlur: (e) => { e.currentTarget.style.outline = ""; e.currentTarget.style.outlineOffset = ""; },
		};
	}
	// 连接配置弹窗（Navicat 式连接窗口）：覆盖层 + 标题栏 + 左导航页签（常规/SSL/高级）+ 底部操作条。
	// 与 DangerDialog/PassphraseDialog 同一 overlay 材质与键盘契约；差异：不响应点击空白关闭
	// （表单输入多，误触丢配置代价高），退出 = Escape / 标题栏 × / 取消，三路都走 onCancel。
	function ConnDialog(props) {
			// 新建（无 initial）默认分字段模式并预填官方默认值；编辑保持用户数据原样
			const [form, setForm] = React.useState(() => props.initial || freshForm());
			const [dirty, setDirty] = React.useState(() => new Set()); // 用户手改过的字段（切 kind 时保留）
			const [draftTest, setDraftTest] = React.useState(null); // null | {ok, msg}
			// 左导航页签态：默认「常规」；编辑已有连接且存过任一高级字段时默认落「高级」页，
			// 让用户一眼看到自己存过的加密/证书/OCI 配置。页签只决定「渲染哪一页」，form 状态跨页共享
			// —— 未显示的页照样回填与提交，绝不因切换丢配置。
			const [page, setPage] = React.useState(() => (hasAdvancedTls(props.initial) ? "advanced" : "general"));
			// 无障碍：页签切换/URL-分字段切换（及弹窗挂载）后焦点引导进该页首个输入，避免键盘/SR 用户滞留页签
			const firstInputRef = React.useRef(null);
			const dialogRef = React.useRef(null);
			React.useEffect(() => { if (firstInputRef.current) firstInputRef.current.focus(); }, [form.mode, page]);
			// 按钮焦点环：统一走模块级 focusRingProps()（语义同前）
			function patch(p) {
				setForm((prev) => Object.assign({}, prev, p));
				setDirty((prev) => { const n = new Set(prev); for (const k of Object.keys(p)) n.add(k); return n; });
			}
			function switchKind(kind) {
				// oracle 高级项（serviceType/ociLibDir）随 kind 切换重置：残留值对新 kind 无意义，
				// 留着还会在切回 oracle 时以旧值回显误导（提交侧虽按 kind 门控，回显本身就是错的）
				setForm((prev) => withKindDefaults(Object.assign({}, prev, { kind, serviceType: "service", ociLibDir: "" }), dirty));
				setDirty(new Set());
				setDraftTest(null);
			}
			/** 从 URL 模式切回分字段：表单已有值保留；空字段先从已填 URL 反解真实值，仍空的才补官方默认值——
			 *  直接补默认会把 URL 里的真实主机/端口悄悄换成 127.0.0.1/1433（丢端口 bug）。 */
			function reenterFields() {
				setForm((prev) => {
					const keep = new Set(dirty);
					for (const k of ["host", "port", "user", "database"]) if (prev[k]) keep.add(k);
					const next = Object.assign({}, prev, { mode: "fields" });
					const fromUrl = urlToFieldsPatch(prev.url);
					if (fromUrl) {
						for (const k of ["host", "port", "user", "database"]) {
							if (!prev[k] && fromUrl[k]) { next[k] = fromUrl[k]; keep.add(k); }
						}
						// oracle 专有参数：URL 带了就跟随（用户在分字段模式手改过的值优先级更高——
						// serviceType 恒为 'service'/'sid' 二选一，不存在「留空」态，故只看 dirty）
						if (fromUrl.serviceType && !dirty.has("serviceType")) next.serviceType = fromUrl.serviceType;
						if (fromUrl.ociLibDir && !prev.ociLibDir) next.ociLibDir = fromUrl.ociLibDir;
					}
					return withKindDefaults(next, keep);
				});
				setDraftTest(null);
			}
			function draftBody() {
				const body = { kind: form.kind, ssl: !!form.ssl };
				// 编辑已有连接：透传 connId，服务端测试草稿时拼回已存机密（密码留空/url 未改动语义）
				if (props.initial) body.connId = form.id;
				// 编辑保存语义：url 模式未改动（仍等于回填的脱敏 url）→ 不发 url，保留 secrets 原值
				const origUrl = props.initial && props.initial.mode === "url" ? props.initial.url : undefined;
				if (form.mode === "url") {
					if (form.url && form.url !== origUrl) body.url = form.url;
					// 新建 url 连接必须发
					if (!props.initial && form.url) body.url = form.url;
					// URL 模式独立凭据：trim 后非空才发（服务端注入 userinfo；url 未发时以已存 URL 为基底）
					const uu = (form.urlUser || "").trim();
					const up = (form.urlPassword || "").trim();
					if (uu) body.urlUser = uu;
					if (up) body.urlPassword = up;
				} else {
					body.fields = { host: form.host, user: form.user, database: form.database || undefined };
					// 端口原样发字符串：Number("abc")=NaN 会被 JSON 序列化成 null，服务端按「未提供端口」静默回退默认值，配置错误被掩盖
					if (form.port) body.fields.port = form.port;
					if (form.password) body.fields.password = form.password;
					// oracle 高级项：serviceType 仅 'sid' 才发（缺省=服务端默认 service）；OCI 库路径 trim 后非空才发
					if (form.kind === "oracle") {
						if (form.serviceType === "sid") body.fields.serviceType = "sid";
						const oci = (form.ociLibDir || "").trim();
						if (oci) body.fields.ociLibDir = oci;
					}
					// TLS 相关项仅 sqlserver 有：其它库即使表单残留旧值也不发，避免无关库收到未知键。
					// 空值一律不注入 —— 留空语义是「沿用适配器默认」（encrypt=true / 信任证书=false /
					// 不改 TLS 下限），发空字符串反而会触发服务端「取值非法」的 fail-closed 校验。
					if (form.kind === "sqlserver") {
						if (form.tlsMinVersion) body.fields.tlsMinVersion = form.tlsMinVersion;
						// encrypt 四态：'auto' / true / false / 'strict'。这是证书族与协议族错误的正确出口，
						// 也是「服务器强制加密」与「TDS 8.0 严格加密」两条路径的开关。
						// 'auto' 必须原样发出字符串，不得退化成布尔（退化成 true 就丢了协商语义）。
						if (form.encrypt === "auto") body.fields.encrypt = "auto";
						else if (form.encrypt === "true") body.fields.encrypt = true;
						else if (form.encrypt === "false") body.fields.encrypt = false;
						else if (form.encrypt === "strict") body.fields.encrypt = "strict";
						// 信任自签证书：只影响证书校验，不影响加密协商；strict 下驱动不传
						// rejectUnauthorized，此开关会完全失效（UI 已就此提示）。
						if (form.trustServerCertificate) body.fields.trustServerCertificate = true;
						if (form.serverName) body.fields.serverName = form.serverName;
						if (form.caCert) body.fields.caCert = form.caCert;
						// NTLM 显式域账号：把已存值原样带出（缺省 sql 不发键，与「留空=沿用默认」同口径）
						if (form.auth === "ntlm") body.fields.auth = "ntlm";
						if (form.domain) body.fields.domain = form.domain;
					}
					// 从 url 方式切到分字段保存 → 服务端清除已存 url（否则连接仍走旧 url）
					if (props.initial && props.initial.mode === "url") body.clearUrl = true;
				}
				return body;
			}
			function submit() {
				const body = Object.assign(draftBody(), { id: form.id || undefined, name: form.name || undefined });
				props.onSubmit(body, () => setForm(freshForm()));
			}
			async function testDraft() {
				setDraftTest({ ok: null, msg: t("testing") });
				try {
					const r = await api("test-draft", { method: "POST", body: draftBody() });
					setDraftTest(r && r.ok ? { ok: true, msg: t("testOk") + (r.serverInfo ? " · " + r.serverInfo : "") } : { ok: false, msg: t("testFail") + (r && r.error ? "：" + r.error : "") });
				} catch (e) {
					setDraftTest({ ok: false, msg: t("testFail") + "：" + (e && e.message ? e.message : String(e)) });
				}
			}
			// aria-label 局部文案：与 placeholder 同源，避免表达式重复
			const pwLabel = props.initial && props.initial.hasPassword ? t("passwordSaved") : t("fieldsPassword");
			const idLabel = t("connId") + "（" + t("idAutoHint") + "）";
			// 页签集合随 kind 收敛：SSL 页只对 ssl 真实生效的库出现；切到无 SSL 页的库时回落「常规」
			const pages = ["general", ...(SSL_TAB_KINDS.includes(form.kind) ? ["ssl"] : []), "advanced"];
			const activePage = pages.includes(page) ? page : "general";
			// 键盘契约（对齐 DangerDialog）：Escape=取消；Tab/Shift+Tab 在弹窗内可见控件间循环锁定
			function onKeyDown(e) {
				if (e.key === "Escape") { e.preventDefault(); props.onCancel(); return; }
				if (e.key !== "Tab") return;
				const dialog = dialogRef.current;
				if (!dialog) return;
				const focusables = Array.from(dialog.querySelectorAll("button,input,select")).filter((el) => el.offsetParent !== null && !el.disabled);
				if (focusables.length === 0) return;
				const first = focusables[0];
				const last = focusables[focusables.length - 1];
				const doc = dialog.ownerDocument || document;
				if (!dialog.contains(doc.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
				if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
				else if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
			}
			/* 常规页：类型 + 连接名 + 连接方式（分字段/URL，对齐 Navicat 18 同窗的 URI 入口）+ 目标与凭据 */
			function renderGeneral() {
				return [
					// 基本属性：类型 + 连接名（id 在「高级」页、ssl 在「SSL」页 —— 对齐 Navicat 的分区习惯）
					React.createElement("div", { className: "dbt-row", key: "base" },
						React.createElement("select", { value: form.kind, "aria-label": t("fieldKind"), onChange: (e) => switchKind(e.target.value) },
							DB_KINDS.map((k) => React.createElement("option", { key: k, value: k }, kindLabel(k)))),
						React.createElement("input", { placeholder: t("connName"), "aria-label": t("connName"), value: form.name, onChange: (e) => patch({ name: e.target.value }) })),
					React.createElement("div", { className: "dbt-seg", key: "mode" },
						React.createElement("button", { className: form.mode === "url" ? "active" : "", "aria-pressed": form.mode === "url", onClick: () => patch({ mode: "url" }), ...focusRingProps() }, t("urlMode")),
						React.createElement("button", { className: form.mode === "fields" ? "active" : "", "aria-pressed": form.mode === "fields", onClick: reenterFields, ...focusRingProps() }, t("fieldsMode"))),
					form.mode === "url"
						? React.createElement(
							"div",
							{ key: "target", style: { display: "flex", flexDirection: "column", gap: 6 } },
							React.createElement("input", { placeholder: t("url"), "aria-label": t("url") + t("requiredMark"), "aria-required": "true", ref: firstInputRef, value: form.url, onChange: (e) => patch({ url: e.target.value }) }),
							React.createElement("div", { className: "dbt-row" },
								React.createElement("input", { placeholder: t("urlUser"), "aria-label": t("urlUser"), value: form.urlUser, onChange: (e) => patch({ urlUser: e.target.value }) }),
								React.createElement("input", { type: "password", placeholder: t("urlPassword"), "aria-label": t("urlPassword"), value: form.urlPassword, onChange: (e) => patch({ urlPassword: e.target.value }) })),
						)
						: React.createElement(
							"div",
							{ key: "target", style: { display: "flex", flexDirection: "column", gap: 6 } },
							React.createElement("div", { className: "dbt-row" },
								// sqlserver：官方模型 port 可选（默认 1433）且与命名实例互斥——host 直接填 主机\实例名，端口留空
								React.createElement("input", { placeholder: form.kind === "sqlserver" ? t("fieldsHostInstance") : t("fieldsHost"), "aria-label": t("fieldsHost") + t("requiredMark"), "aria-required": "true", ref: firstInputRef, value: form.host, onChange: (e) => patch({ host: e.target.value }) }),
								React.createElement("input", { placeholder: t("fieldsPort"), "aria-label": t("fieldsPort"), value: form.port, onChange: (e) => patch({ port: e.target.value }) }),
								// oracle：第三格是「服务名 / SID」选择（对齐 Navicat 的连接标识下拉），输入框占位随类型切换；
								// pg 系对齐 Navicat 叫「初始数据库」，其余库维持通用「数据库名」
								...(form.kind === "oracle"
									? [
										React.createElement("select", { key: "svcType", "aria-label": t("fieldsServiceType"), value: form.serviceType, style: { flex: "none" }, onChange: (e) => patch({ serviceType: e.target.value }) },
											React.createElement("option", { value: "service" }, t("fieldsService")),
											React.createElement("option", { value: "sid" }, t("fieldsSid"))),
										React.createElement("input", { key: "svcIdent", placeholder: form.serviceType === "sid" ? t("fieldsSid") : t("fieldsService"), "aria-label": (form.serviceType === "sid" ? t("fieldsSid") : t("fieldsService")) + t("requiredMark"), "aria-required": "true", value: form.database, onChange: (e) => patch({ database: e.target.value }) }),
									]
									: [React.createElement("input", { key: "db", placeholder: form.kind === "postgresql" || form.kind === "gaussdb" ? t("fieldsInitialDatabase") : t("fieldsDatabase"), "aria-label": form.kind === "postgresql" || form.kind === "gaussdb" ? t("fieldsInitialDatabase") : t("fieldsDatabase"), value: form.database, onChange: (e) => patch({ database: e.target.value }) })])),
							React.createElement("div", { className: "dbt-row" },
								React.createElement("input", { placeholder: t("fieldsUser"), "aria-label": t("fieldsUser") + t("requiredMark"), "aria-required": "true", value: form.user, onChange: (e) => patch({ user: e.target.value }) }),
								React.createElement("input", { type: "password", placeholder: pwLabel, "aria-label": pwLabel, value: form.password, onChange: (e) => patch({ password: e.target.value }) })),
						),
				];
			}
			/* SSL 页（仅 mysql/pg 系/mongo/redis 这些 ssl 真实生效的库）：加密开关 + 边界说明 */
			function renderSsl() {
				return [
					React.createElement("label", { className: "dbt-row", style: { flex: "none" }, key: "sslon" },
						React.createElement("input", { type: "checkbox", checked: !!form.ssl, "aria-label": t("ssl"), onChange: (e) => patch({ ssl: e.target.checked }) }), t("ssl")),
					React.createElement("span", { className: "dbt-muted", key: "hint" }, t("sslHintGeneric")),
				];
			}
			/* sqlserver 分字段模式的 TLS 族（「高级」页）。设计原则：默认留空 = 沿用适配器默认
			 * （encrypt='auto' 交适配器协商 + 校验证书 + Node 默认 TLS 下限），即「默认安全」；
			 * 只有连老实例/自签证书失败时才需要动这些开关。常见误配：报 self signed certificate
			 * 是「证书族」，改 TLS 版本无效；报 UNSUPPORTED_PROTOCOL 是「协议族」，开关闭证书
			 * 校验无效——两族解法正交。对齐 Navicat：Use encryption / Trust Server Certificate
			 * 就在「高级」页，页签本身就是分层，不再二次折叠；隐藏不影响回填与提交。 */
			function renderTlsAdvanced() {
				return React.createElement(
					"div",
					{ key: "tlsadv", style: { display: "flex", flexDirection: "column", gap: 6 } },
					React.createElement("div", { className: "dbt-row" },
						// 加密模式：auto=交适配器协商（推荐，对齐 Navicat）/
						// true=强制加密（握手失败即报错）/ false=不主动要求加密（登录包仍加密）/
						// strict=TDS 8.0 严格加密（仅 SQL Server 2022+ 开启 Force Strict Encryption 的实例）
						React.createElement("label", { className: "dbt-row", style: { flex: "none" } }, t("fieldsEncrypt"),
							React.createElement("select", { "aria-label": t("fieldsEncrypt"), value: form.encrypt, onChange: (e) => patch({ encrypt: e.target.value }) },
								React.createElement("option", { value: "auto" }, t("encryptAuto")),
								React.createElement("option", { value: "true" }, t("encryptDefault")),
								React.createElement("option", { value: "false" }, t("encryptOff")),
								React.createElement("option", { value: "strict" }, t("encryptStrict")))),
						// 最低 TLS 版本：仅老实例（2005/2008/未打补丁的 2012·2014）报协议族错误时才需要下探
						React.createElement("label", { className: "dbt-row", style: { flex: "none" } }, t("fieldsTlsMinVersion"),
							React.createElement("select", { "aria-label": t("fieldsTlsMinVersion"), value: form.tlsMinVersion, onChange: (e) => patch({ tlsMinVersion: e.target.value }) },
								React.createElement("option", { value: "" }, t("tlsMinDefault")),
								["TLSv1", "TLSv1.1", "TLSv1.2"].map((v) => React.createElement("option", { key: v, value: v }, v))))),
					React.createElement("label", { className: "dbt-row", style: { flex: "none" } },
						React.createElement("input", { type: "checkbox", checked: !!form.trustServerCertificate, "aria-label": t("fieldsTrustCert"), onChange: (e) => patch({ trustServerCertificate: e.target.checked }) }),
						t("fieldsTrustCert")),
					React.createElement("div", { className: "dbt-row" },
						React.createElement("input", { placeholder: t("fieldsServerName"), "aria-label": t("fieldsServerName"), value: form.serverName, onChange: (e) => patch({ serverName: e.target.value }) }),
						React.createElement("input", { placeholder: t("fieldsCaCert"), "aria-label": t("fieldsCaCert"), value: form.caCert, onChange: (e) => patch({ caCert: e.target.value }) })),
					React.createElement("span", { style: { fontSize: 12, opacity: 0.75 } }, t("tlsHint")),
				);
			}
			/* oracle 高级项：OCI 库路径（Thick 模式）——服务器报 NJS-138（Thin 不支持该服务器版本）
			 * 时的出口，对齐 Navicat 走 OCI 连老服务器的能力。放「高级」页，不再二次折叠。 */
			function renderOciAdvanced() {
				return React.createElement(
					"div",
					{ key: "ociadv", style: { display: "flex", flexDirection: "column", gap: 6 } },
					React.createElement("input", { placeholder: t("fieldsOciLibDir"), "aria-label": t("fieldsOciLibDir"), value: form.ociLibDir, onChange: (e) => patch({ ociLibDir: e.target.value }) }),
					React.createElement("span", { style: { fontSize: 12, opacity: 0.75 } }, t("ociHint")),
				);
			}
			/* 高级页：连接 ID（授权与审计的稳定键）+ 按库的加密/驱动高级项 */
			function renderAdvanced() {
				return [
					React.createElement("input", { key: "id", placeholder: idLabel, "aria-label": idLabel, value: form.id, disabled: !!props.initial, onChange: (e) => patch({ id: e.target.value }) }),
					React.createElement("span", { className: "dbt-muted", key: "idhint" }, t("advancedIdHint")),
					form.kind === "sqlserver" && form.mode === "fields" ? renderTlsAdvanced() : null,
					form.kind === "oracle" ? renderOciAdvanced() : null,
				];
			}
			return React.createElement(
				"div",
				{ className: "dbt-overlay", onClick: (e) => e.stopPropagation(), onKeyDown },
				React.createElement(
					"div",
					{
						className: "dbt-dialog dbt-conndialog",
						role: "dialog",
						"aria-modal": "true",
						"aria-label": props.initial ? t("editConn") : t("newConn"),
						ref: dialogRef,
					},
					// 标题栏：新建/编辑连接 + 关闭（对齐 Navicat 连接窗口的窗口条；不在标题里拼 kind/名称，
					// 表单里类型与名称就在首行，重复念两遍对读屏是噪音）
					React.createElement("div", { className: "dbt-connhead" },
						React.createElement("strong", null, props.initial ? t("editConn") : t("newConn")),
						React.createElement("button", { className: "dbt-connclose", type: "button", "aria-label": t("dialogClose"), onClick: props.onCancel, ...focusRingProps() }, "×")),
					// 左导航页签 + 内容区（Navicat 连接窗口形态；页签切换不丢任何页的已填值）
					React.createElement("div", { className: "dbt-connmain" },
						React.createElement("div", { className: "dbt-connnav", role: "tablist", "aria-label": t("connFormSections"), "aria-orientation": "vertical" },
							pages.map((p) => React.createElement("button", {
								key: p,
								type: "button",
								role: "tab",
								"aria-selected": activePage === p,
								className: activePage === p ? "active" : "",
								"aria-controls": "dbt-conn-panel",
								onClick: () => setPage(p),
								...focusRingProps(),
							}, t(p === "general" ? "connTabGeneral" : p === "ssl" ? "connTabSsl" : "connTabAdvanced")))),
						React.createElement(
							"div",
							{ className: "dbt-connbody", role: "tabpanel", id: "dbt-conn-panel", "aria-label": t(activePage === "general" ? "connTabGeneral" : activePage === "ssl" ? "connTabSsl" : "connTabAdvanced") },
							activePage === "general" ? renderGeneral() : activePage === "ssl" ? renderSsl() : renderAdvanced(),
						),
					),
					// 底部操作条（Navicat 布局）：测试连接靠左，反馈占中，保存/取消靠右
					React.createElement(
						"div",
						{ className: "dbt-connfoot" },
						React.createElement("button", { className: "dbt-btn", disabled: draftTest && draftTest.ok === null, onClick: testDraft, ...focusRingProps() },
							draftTest && draftTest.ok === null ? t("testing") : t("testConnection")),
						React.createElement("div", { className: "dbt-footmsg" },
							draftTest && draftTest.ok !== null
								? React.createElement("span", { className: draftTest.ok ? "dbt-msg" : "dbt-err", role: draftTest.ok ? "status" : "alert" }, draftTest.msg)
								: null),
						React.createElement(
							"div",
							{ className: "dbt-row", style: { flex: "none" } },
							React.createElement("button", { className: "dbt-btn primary", disabled: props.busy, onClick: submit, ...focusRingProps() }, props.busy ? t("saving") : t("save")),
							React.createElement("button", { className: "dbt-btn", onClick: props.onCancel, ...focusRingProps() }, t("cancel")),
						),
					),
				),
			);
		}

		function ManageView(props) {
			const { conns, busy, reload } = props;
			const [editing, setEditing] = React.useState(null); // null | "new" | ConnectionMeta
			const [auditOpen, setAuditOpen] = React.useState(false);
			const [audit, setAudit] = React.useState(null);
			// 连通测试状态：connId -> { state: "testing"|"ok"|"fail", text }（state 驱动状态圆点与配色，text 供读屏播报）
			const [testInfo, setTestInfo] = React.useState({});
			const [testAllBusy, setTestAllBusy] = React.useState(false); // 一键测试进行中（顶部按钮禁用）
			const [testAllInfo, setTestAllInfo] = React.useState(null); // null | {kind: "ok"|"err", text} 一键测试汇总
			// 导出/导入流程态：passReq 非空即弹口令窗（"export" | "import"）；fileRef 承载隐藏文件选择器
			const [passReq, setPassReq] = React.useState(null);
			const [pendingJson, setPendingJson] = React.useState(null); // 待导入的密文文本（选文件后暂存，口令确认后发送）
			const [ioInfo, setIoInfo] = React.useState(null); // null | {kind: "ok"|"err", text}
			const fileRef = React.useRef(null);
			// 审计卡展开后滚入可视区：卡片挂在连接列表末尾，连接较多时整卡落在折叠区下，
			// 不滚动的话点按钮「看不到任何变化」（无反应错觉）。block:nearest 已可见时不动、
			// 需要时最小滚动；瞬时完成（不用 smooth，与 reduced-motion 全局关动画的取向一致）。
			// 依赖带上 audit：请求返回、卡片从「暂无记录」矮卡长成表格高卡后再滚一次，
			// 否则只会按矮卡位置滚 29px，长卡仍然露不出折叠区
			const auditCardRef = React.useRef(null);
			React.useEffect(() => {
				if (!auditOpen) return;
				const el = auditCardRef.current;
				if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
			}, [auditOpen, audit]);
			// 键盘焦点态：统一走模块级 focusRingProps()（描边同 DESIGN.md focus 规范，accent 2px 内缩）

			async function saveConn(body, reset) {
				await props.run("save", async () => {
					if (editing && editing !== "new") {
						await api("connections/" + encodeURIComponent(body.id || editing.id), { method: "PUT", body });
					} else {
						await api("connections", { method: "POST", body });
					}
					reset();
					setEditing(null);
					await reload();
				});
			}
			// 单连接测试：返回是否连通；三态写入 testInfo（✓ 绿=成功 / ✗ 红=失败 / 测试中=中性）
			// 失败文案以服务端映射的准确提示为准（按各库错误码归类），本地文案仅兜底
			async function testOne(id) {
				setTestInfo((prev) => Object.assign({}, prev, { [id]: { state: "testing", text: t("testing") } }));
				try {
					const r = await api("connections/" + encodeURIComponent(id) + "/test", { method: "POST", body: {} });
					const ok = !!(r && r.ok);
					setTestInfo((prev) => Object.assign({}, prev, {
						[id]: ok
							? { state: "ok", text: "✓ " + t("testOk") + (r.serverInfo ? " · " + r.serverInfo : "") }
							: { state: "fail", text: "✗ " + (r && r.error ? r.error : t("testFail")) },
					}));
					return ok;
				} catch (e) {
					setTestInfo((prev) => Object.assign({}, prev, { [id]: { state: "fail", text: "✗ " + (e.message || t("testFail")) } }));
					return false;
				}
			}
			async function testConn(id) {
				await testOne(id);
			}
			// 一键测试：一次点击测完全部连接。并发上限 4（大量连接时不瞬时打满驱动/网络），
			// 每张卡片结果各自就位（不互相阻塞），结束后顶部给一条成功/失败计数汇总（role=status）。
			async function testAllConn() {
				if (conns.length === 0 || testAllBusy) return;
				setTestAllBusy(true);
				setTestAllInfo(null);
				setTestInfo(() => {
					const next = {};
					for (const c of conns) next[c.id] = { state: "testing", text: t("testing") };
					return next;
				});
				let ok = 0;
				let fail = 0;
				const queue = conns.map((c) => c.id); // 队列消费：worker 取完即止，worker 数 = min(4, 连接数)
				async function worker() {
					while (queue.length) {
						const id = queue.shift();
						if (await testOne(id)) ok += 1;
						else fail += 1;
					}
				}
				await Promise.all(Array.from({ length: Math.min(4, conns.length) }, worker));
				setTestAllInfo({ kind: fail === 0 ? "ok" : "err", text: t("testAllDone", { ok, fail }) });
				setTestAllBusy(false);
			}
			async function delConn(c) {
				// 删除确认走全局 DangerDialog（askConfirm 通道），与危险 SQL 确认同一对话框与键盘契约；
				// window.confirm 已移除（原生弹窗无 aria/焦点管理，且样式割裂）
				const desc = c.safeUrl || [kindLabel(c.kind), c.host ? c.host + (c.port ? ":" + c.port : "") : ""].filter(Boolean).join(" · ") || c.id;
				const yes = await props.askConfirm({
					title: t("deleteConnTitle"),
					statement: desc,
					hint: t("deleteConnConfirm", { name: c.name || c.id }),
					confirmLabel: t("delete"),
					target: { conn: c.name || c.id, kind: c.kind || "", db: "", mode: "" },
				});
				if (!yes) return;
				await props.run("del", async () => {
					await api("connections/" + encodeURIComponent(c.id), { method: "DELETE" });
					await reload();
				});
			}
			async function loadAudit() {
				const open = !auditOpen;
				setAuditOpen(open);
				if (open) {
					try { setAudit(await api("audit" + qs({ project: props.projectPath, limit: 50 }))); }
					catch (e) { props.onError(e); }
				}
			}

			// 口令弹窗确认回调：按 passReq 分流导出/导入；value 为 null 即取消
			async function onPassphrase(value) {
				const mode = passReq;
				setPassReq(null);
				if (value === null || value === undefined) { setPendingJson(null); return; } // 取消即清密文
				if (mode === "export") await doExport(value);
				else if (mode === "import") await doImport(value);
				setPendingJson(null); // 完成即清密文，避免敏感数据滞留组件状态
			}
			// 导出：POST /connections/export 拿密文 json → Blob + a[download] 落盘（文件名带日期戳）
			async function doExport(passphrase) {
				await props.run("export", async () => {
					const data = await api("connections/export", { method: "POST", body: { passphrase } });
					const json = data && data.json;
					const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, ""); // YYYYMMDD
					const blob = new Blob([typeof json === "string" ? json : JSON.stringify(json, null, 2)], { type: "application/json" });
					const url = URL.createObjectURL(blob);
					const a = document.createElement("a");
					a.href = url;
					a.download = "dsh-db-connections-" + stamp + ".enc.json";
					document.body.appendChild(a);
					a.click();
					a.remove();
					// 延迟回收：部分浏览器在 click 后才异步 fetch blob，同步 revoke 可能中断下载（与结果导出 download 同模式）
					window.setTimeout(() => URL.revokeObjectURL(url), 1000);
					// 服务端回传权威条数 count；缺失时回退本地列表（不声称精确数字）
					const n = (data && typeof data.count === "number") ? data.count : conns.length;
					setIoInfo({ kind: "ok", text: t("exportDone", { n }) });
				});
			}
			// 导入：密文已在 pendingJson；口令错（INVALID_ARGUMENT + 解密失败文案）给专用提示，其余透传后端 message
			async function doImport(passphrase) {
				const json = pendingJson;
				await props.run("import", async () => {
					const data = await api("connections/import", { method: "POST", body: { json, passphrase } });
					await reload();
					const failed = (data && data.errors ? data.errors.length : 0);
					const i = (data && data.imported) || 0;
					const s = (data && data.skipped ? data.skipped.length : 0);
					setIoInfo(failed > 0
						? { kind: "err", text: t("importPartialFail", { i, s, f: failed }) }
						: { kind: "ok", text: t("importResult", { i, s }) });
				});
			}
			// 隐藏文件选择器回调：FileReader 读文本后暂存，再弹口令窗；读失败走通用错误通道
			function onPickFile(e) {
				const file = e.target.files && e.target.files[0];
				e.target.value = ""; // 允许重复选同一文件
				if (!file) return;
				const reader = new FileReader();
				reader.onload = () => {
					setPendingJson(String(reader.result || ""));
					setPassReq("import");
				};
				reader.onerror = () => props.onError(reader.error || new Error(t("loadFailed")));
				reader.readAsText(file);
			}

			// 连接弹窗浮在列表之上（对齐 Navicat 连接窗口：主窗口保持可见，弹窗覆盖层置顶）；
			// 与 DangerDialog/PassphraseDialog 同一挂载惯用法，编辑中列表仍在弹窗背后保持状态
			const connDialog = editing
				? React.createElement(ConnDialog, {
					initial: editing === "new" ? null : buildEditForm(editing),
					busy: busy === "save",
					onSubmit: saveConn,
					onCancel: () => setEditing(null),
				})
				: null;
			return React.createElement(
				"div",
				{ style: { display: "flex", flexDirection: "column", gap: 8 } },
				// 顶部操作行：审计 + 导出/导入在左，「新建连接」主按钮置右侧
				React.createElement(
					"div",
					{ className: "dbt-row", style: { justifyContent: "space-between" } },
					React.createElement(
						"div",
						{ className: "dbt-row" },
						React.createElement("button", { className: "dbt-btn", "aria-expanded": auditOpen, ...focusRingProps(), onClick: loadAudit }, t("auditShort")),
						React.createElement("button", { className: "dbt-btn", disabled: testAllBusy || conns.length === 0, ...focusRingProps(), onClick: testAllConn }, t("testAll")),
						React.createElement("button", { className: "dbt-btn", disabled: busy === "export", ...focusRingProps(), onClick: () => setPassReq("export") }, t("exportConns")),
						React.createElement("button", { className: "dbt-btn", disabled: busy === "import", ...focusRingProps(), onClick: () => { if (fileRef.current) fileRef.current.click(); } }, t("importConns")),
					),
					React.createElement("button", { className: "dbt-btn primary", ...focusRingProps(), onClick: () => setEditing("new") }, t("newConn")),
				),
				// 隐藏文件选择器：仅导入用，accept 限定 .json
				React.createElement("input", { type: "file", accept: ".json", "aria-label": t("pickFile"), style: { display: "none" }, ref: fileRef, onChange: onPickFile }),
				// 导出/导入就地反馈（与测试反馈同语言：dbt-msg 绿 / dbt-err 红）
				ioInfo ? React.createElement("div", { role: ioInfo.kind === "ok" ? "status" : "alert", className: ioInfo.kind === "ok" ? "dbt-msg" : "dbt-err" }, ioInfo.text) : null,
				// 一键测试汇总反馈：全部成功=绿，存在失败=红（role=status 供读屏播报）
				testAllInfo ? React.createElement("div", { role: "status", className: testAllInfo.kind === "ok" ? "dbt-msg" : "dbt-err" }, testAllInfo.text) : null,
				conns.length === 0
					? // 空状态引导：一句引导 + 主按钮直达新增表单（state 切换在 ManageView 内）
						React.createElement(
							"div",
							{ className: "dbt-card", style: { alignItems: "center", textAlign: "center" } },
							React.createElement("div", { className: "dbt-muted" }, t("noConnsGuide")),
							React.createElement("button", { className: "dbt-btn primary", ...focusRingProps(), onClick: () => setEditing("new") }, t("addConn")),
						)
					: // 按数据库类型分组的小节：节头（类型简称 + 数量）+ 既有卡片网格（auto-fill + minmax 自适应不变）
					groupByKind(conns).map(([kind, list]) => React.createElement(
						"div",
						{ className: "dbt-kindgroup", key: kind },
						React.createElement(
							"div",
							{ className: "dbt-kindgroup-head" },
							React.createElement("span", { className: "dbt-kindgroup-title" }, icon(12), kindLabel(kind)),
							React.createElement("span", { className: "dbt-kindgroup-count" }, String(list.length)),
						),
						React.createElement(
						"div",
						{ className: "dbt-conncards" },
						list.map((c) => {
							const info = testInfo[c.id];
							return React.createElement(
								"div",
								{ className: "dbt-conncard", key: c.id },
								// 头行：kind 胶囊（带数据库图标，视觉标识更卡片化）+ 名称主行 + 连通状态圆点
								React.createElement(
									"div",
									{ className: "dbt-conncard-head" },
									React.createElement("span", { className: "dbt-kindchip", style: { color: "var(--dbt-text-secondary, rgba(235,235,245,.6))", fontFamily: MONO_FONT } }, icon(12), kindLabel(c.kind)),
									React.createElement("strong", { className: "dbt-conncard-name" }, c.name || c.id),
									// 连通状态圆点：灰=未测试 / 黄闪=测试中 / 绿=成功 / 红=失败；
									// 装饰性冗余编码（aria-hidden），语义由下方文字承担
									React.createElement("span", { className: "dbt-statusdot" + (info && info.state ? " " + info.state : ""), "aria-hidden": "true" }),
								),
								// 副行：safeUrl（已脱敏）或 host:port，等宽字体单行省略，title 悬停看全文
								(c.safeUrl || c.host) ? React.createElement(
									"div",
									{ className: "dbt-conncard-sub", title: c.safeUrl || (c.host + ":" + (c.port || "")) },
									c.safeUrl || (c.host + ":" + (c.port || "")),
								) : null,
								// 测试反馈三态：文字 + role=status 播报；配色与状态圆点同源（state）
								info ? React.createElement("div", { role: "status", className: info.state === "ok" ? "dbt-msg" : info.state === "fail" ? "dbt-err" : "dbt-muted" }, info.text) : null,
								// 动作行：测试（测试中禁用防重复）+ 编辑 + 删除；margin-top:auto 让窄卡动作行贴底
								React.createElement(
									"div",
									{ className: "dbt-conncard-actions" },
									React.createElement("button", { className: "dbt-btn", disabled: !!(info && info.state === "testing"), ...focusRingProps(), onClick: () => testConn(c.id) }, t("test")),
									React.createElement("button", { className: "dbt-btn", ...focusRingProps(), onClick: () => setEditing(c) }, t("edit")),
									React.createElement("button", { className: "dbt-btn danger", disabled: busy === "del", ...focusRingProps(), onClick: () => delConn(c) }, t("delete")),
								),
							);
						}),
					),
					)),
				auditOpen
					? React.createElement(
						"div",
						// 展开入场复用既有 dbt-in（仅 opacity/transform、.22s、var(--dbt-ease)；reduced-motion 全局已关），与视图切换语言一致
						{ className: "dbt-card", ref: auditCardRef, style: { animation: "dbt-in .22s var(--dbt-ease)" } },
						React.createElement("strong", null, t("auditTitle", { n: 50 })),
						!props.projectPath ? React.createElement("div", { className: "dbt-muted" }, t("projectUnbound")) :
							!audit || audit.length === 0 ? React.createElement("div", { className: "dbt-muted" }, t("auditEmpty")) :
								auditTable(audit),
					)
					: null,
				// 口令弹窗：导出/导入共用；取消（null）不动作
				passReq ? React.createElement(PassphraseDialog, {
					title: passReq === "export" ? t("exportConns") : t("importConns"),
					confirmLabel: passReq === "export" ? t("exportConns") : t("importConns"),
					onClose: onPassphrase,
				}) : null,
				connDialog,
			);
		}

		/* ---------------- 项目授权 ---------------- */
		function GrantsView(props) {
			const { conns, grants, projectPath } = props;
			const grantedCount = (grants || []).length;
			function modeOf(connId) {
				const g = (grants || []).find((x) => x.connId === connId);
				return g ? g.mode : "";
			}
			function scopeOf(connId) {
				const g = (grants || []).find((x) => x.connId === connId);
				return g ? g.dataScope : undefined;
			}
			async function setGrant(connId, mode) {
				await props.run("grant", async () => {
					if (!mode) await api("grants", { method: "DELETE", body: { projectPath, connId } });
					else await api("grants", { method: "PUT", body: { projectPath, connId, mode } });
					await props.reload();
				});
			}
			// 数据范围编辑器（锁权限）：全部数据/部分数据 seg → 范围内按 库/模式(schema)/表 三级
			// 配置读取范围（表级最优先）+ 表规则（日期筛选=仅窗口内行；随机抽取=≤50 行按天冻结）。
			// 「全部数据」表放开翻页/总数/自由 SQL 读取；「部分数据」（缺省）行级受限 ≤50 行。
			// 保存经 PUT /grants 携 dataScope（服务端归一校验，非法 400；变更即回收适配器/会话/在途传输）。
			const HAS_SCHEMAS = { postgresql: true, gaussdb: true, sqlserver: true };
			function ScopeEditor(props) {
				const { conn, mode, scope, run } = props;
				const scoped = !!scope && scope.level === "scoped";
				const hasSchemas = HAS_SCHEMAS[conn.kind] === true;
				const [open, setOpen] = React.useState(false);
				const [dbs, setDbs] = React.useState(null); // 库清单（null=未加载）
				const [draft, setDraft] = React.useState(null);
				const [schemaMap, setSchemaMap] = React.useState({}); // db → 模式清单（HAS_SCHEMAS 懒加载）
				const [tblMap, setTblMap] = React.useState({}); // 定位串（db 或 db.schema）→ TableInfo[]
				const [colMap, setColMap] = React.useState({}); // 表选择键 → ColumnInfo[]
				const [err, setErr] = React.useState("");
				if (conn.kind === "redis") {
					return React.createElement("div", { className: "dbt-muted", style: { fontSize: "var(--dbt-caption, 11px)" } }, t("scopeRedisUnsupported"));
				}
				if (mode === "") return null; // 未授权连接没有数据范围可言
				async function expand() {
					setOpen(true);
					setErr("");
					if (dbs) return;
					try {
						const list = await api("databases" + qs({ project: projectPath, connId: conn.id }));
						setDbs(list || []);
						// 表选择键：两层 kind = "db/name"；三层 kind = "db/schema/name"。
						// 读取范围模式（full=全部数据）缺省 partial，draft 里只存 "full"。
						const d = { dbs: {}, dbMode: {}, sMode: {}, sDefined: {}, defined: {}, tbls: {}, tblMode: {}, rule: {}, col: {}, days: {}, from: {}, to: {} };
						const entryName = (e) => (typeof e === "string" ? e : e && e.name);
						if (scoped && scope) {
							for (const db of scope.databases || []) {
								d.dbs[db] = true;
								if (scope.tables && scope.tables[db]) {
									d.defined[db] = true;
									for (const e of scope.tables[db]) {
										const k = db + "/" + entryName(e);
										d.tbls[k] = true;
										if (e && typeof e === "object" && e.mode) d.tblMode[k] = e.mode;
									}
								}
								if (scope.tables) {
									for (const key of Object.keys(scope.tables)) {
										const dot = key.indexOf(".");
										if (dot <= 0 || key.slice(0, dot) !== db) continue;
										const schema = key.slice(dot + 1);
										d.sDefined[db + "/" + schema] = true;
										for (const e of scope.tables[key]) {
											const k = db + "/" + schema + "/" + entryName(e);
											d.tbls[k] = true;
											if (e && typeof e === "object" && e.mode) d.tblMode[k] = e.mode;
										}
									}
								}
							}
							for (const k of Object.keys(scope.databaseModes || {})) if (scope.databaseModes[k] === "full") d.dbMode[k] = "full";
							for (const k of Object.keys(scope.schemaModes || {})) if (scope.schemaModes[k] === "full") d.sMode[k] = "full";
							// 规则键与表选择键同形；规则目标是 schema 盲裸名，落到同 (db, 裸名) 的已选表键上
							const ruleTarget = {};
							for (const k of Object.keys(d.tbls)) {
								const segs = k.split("/");
								const base = segs[0] + "/" + segs[segs.length - 1];
								(ruleTarget[base] = ruleTarget[base] || []).push(k);
							}
							const bindRule = (key, val) => {
								for (const cand of ruleTarget[key] || [key]) d.rule[cand] = val;
							};
							for (const r of scope.dateRules || []) {
								bindRule(r.database + "/" + r.table, "date");
								for (const cand of ruleTarget[r.database + "/" + r.table] || [r.database + "/" + r.table]) {
									d.col[cand] = r.column || "";
									if (r.days != null) d.days[cand] = String(r.days);
									if (r.from) d.from[cand] = r.from;
									if (r.to) d.to[cand] = r.to;
								}
							}
							for (const r of scope.sampleRules || []) bindRule(r.database + "/" + r.table, "sample");
						}
						setDraft(d);
					} catch (e) {
						setErr(e && e.message ? e.message : String(e));
					}
				}
				async function ensureSchemas(db) {
					if (schemaMap[db]) return;
					const list = await api("schemas" + qs({ project: projectPath, connId: conn.id, database: db }));
					setSchemaMap((m) => Object.assign({}, m, { [db]: list || [] }));
				}
				async function ensureTables(locator) {
					if (tblMap[locator]) return;
					const list = await api("tables" + qs({ project: projectPath, connId: conn.id, database: locator }));
					setTblMap((m) => Object.assign({}, m, { [locator]: list || [] }));
				}
				async function ensureCols(k, locator, tb) {
					if (colMap[k]) return;
					const list = await api("schema" + qs({ project: projectPath, connId: conn.id, database: locator, table: tb }));
					setColMap((m) => Object.assign({}, m, { [k]: list || [] }));
				}
				function toggle(mapKey, k, checked) {
					setDraft((d) => Object.assign({}, d, { [mapKey]: Object.assign({}, d[mapKey], { [k]: checked }) }));
				}
				// 模式键：full=写入 "full"，partial=删键（缺省）；选 full 同时清掉该表的行级规则（互斥）
				function setMode(mapKey, k, full) {
					setDraft((d) => {
						const next = Object.assign({}, d[mapKey]);
						if (full) next[k] = "full"; else delete next[k];
						const patch = { [mapKey]: next };
						if (full && mapKey === "tblMode" && d.rule[k]) {
							const rule = Object.assign({}, d.rule);
							delete rule[k];
							patch.rule = rule;
						}
						return Object.assign({}, d, patch);
					});
				}
				function setRule(k, locator, tb, kind) {
					setDraft((d) => Object.assign({}, d, {
						rule: Object.assign({}, d.rule, { [k]: kind }),
						// 规则表恒为部分数据（服务端规则优先于 full，草稿同步钉住避免保存出矛盾配置）
						tblMode: kind ? Object.assign({}, d.tblMode, { [k]: "partial" }) : d.tblMode,
					}));
					if (kind === "date") ensureCols(k, locator, tb).catch((e) => setErr(e && e.message ? e.message : String(e)));
				}
				function setField(mapKey, k, v) {
					setDraft((d) => Object.assign({}, d, { [mapKey]: Object.assign({}, d[mapKey], { [k]: v }) }));
				}
				async function save() {
					const dbsSel = Object.keys(draft.dbs).filter((k) => draft.dbs[k]);
					if (dbsSel.length === 0) { setErr(t("scopeEmptyDb")); return; }
					// 日期规则完整性：列必选，days 与 from/to 至少其一
					for (const k of Object.keys(draft.rule)) {
						if (draft.rule[k] !== "date" || !draft.tbls[k]) continue;
						if (!draft.col[k]) { setErr(t("scopeDateColumn") + ": " + k.split("/").join(".")); return; }
						const hasDays = draft.days[k] !== undefined && draft.days[k] !== "";
						if (!hasDays && !draft.from[k] && !draft.to[k]) { setErr(t("scopeDaysPlaceholder") + ": " + k.split("/").join(".")); return; }
					}
					// 表条目显式携带 mode（full/partial）；库/模式级模式只决定未单独列出表的缺省范围
					function collectEntries(prefix) {
						const out = [];
						for (const k of Object.keys(draft.tbls)) {
							if (!draft.tbls[k] || k.indexOf(prefix) !== 0) continue;
							const name = k.slice(prefix.length);
							if (name === "" || name.indexOf("/") >= 0) continue;
							out.push({ name: name, mode: draft.tblMode[k] === "full" ? "full" : "partial" });
						}
						return out;
					}
					const tables = {};
					for (const db of dbsSel) {
						if (draft.defined[db]) {
							const list = collectEntries(db + "/");
							if (list.length) tables[db] = list;
						}
						if (hasSchemas) {
							for (const s of schemaMap[db] || []) {
								const list = collectEntries(db + "/" + s + "/");
								if (list.length) tables[db + "." + s] = list;
							}
						}
					}
					const databaseModes = {};
					for (const db of dbsSel) if (draft.dbMode[db] === "full") databaseModes[db] = "full";
					const schemaModes = {};
					for (const db of dbsSel) {
						for (const s of schemaMap[db] || []) {
							if (draft.sMode[db + "/" + s] === "full") schemaModes[db + "." + s] = "full";
						}
					}
					const dateRules = [];
					const sampleRules = [];
					for (const k of Object.keys(draft.tbls)) {
						if (!draft.tbls[k] || !draft.rule[k]) continue;
						const segs = k.split("/");
						const db = segs[0];
						const tb = segs[segs.length - 1];
						if (draft.rule[k] === "sample") sampleRules.push({ database: db, table: tb });
						else if (draft.rule[k] === "date") {
							const rec = { database: db, table: tb, column: draft.col[k] };
							if (draft.days[k] !== undefined && draft.days[k] !== "") rec.days = Number(draft.days[k]);
							if (draft.from[k]) rec.from = draft.from[k];
							if (draft.to[k]) rec.to = draft.to[k];
							dateRules.push(rec);
						}
					}
					const dataScope = { level: "scoped", databases: dbsSel };
					if (Object.keys(databaseModes).length) dataScope.databaseModes = databaseModes;
					if (Object.keys(schemaModes).length) dataScope.schemaModes = schemaModes;
					if (Object.keys(tables).length) dataScope.tables = tables;
					if (dateRules.length) dataScope.dateRules = dateRules;
					if (sampleRules.length) dataScope.sampleRules = sampleRules;
					try {
						await run("grant", async () => {
							await api("grants", { method: "PUT", body: { projectPath, connId: conn.id, mode, dataScope } });
							await props.reload();
						});
						setOpen(false);
					} catch (e) {
						setErr(e && e.message ? e.message : String(e));
					}
				}
				const chipBtn = (label, active, onClick) => React.createElement("button", {
					"aria-pressed": active,
					style: {
						// 描边胶囊沿用 modeBadge 语言：active 用主题 accent（描边+文字同色），idle 用 separator；
						// 此前误用不存在的 token 名（primary/border 前缀），恒走 fallback 灰蓝、不随主题
						border: "1px solid " + (active ? "var(--dbt-accent, #4f8ef7)" : "var(--dbt-separator, rgba(128,128,128,.35))"),
						borderRadius: "999px", padding: "1px 8px", fontSize: "var(--dbt-caption, 11px)", lineHeight: 1.45,
						background: "transparent", color: active ? "var(--dbt-accent, #4f8ef7)" : "inherit", cursor: "pointer",
					},
					onClick,
				}, label);
				// 表行（库级/模式级共用）：勾选 + 全部/部分数据 chips + 日期/抽样规则 chips
				function tableRow(db, schema, tb) {
					const k = schema ? db + "/" + schema + "/" + tb.name : db + "/" + tb.name;
					const locator = schema ? db + "." + schema : db;
					const tSel = !!draft.tbls[k];
					const rule = draft.rule[k];
					const full = draft.tblMode[k] === "full";
					const cols = colMap[k] || [];
					return React.createElement(
						"div",
						{ key: k, style: { display: "flex", flexDirection: "column", gap: 3, border: "1px solid var(--dbt-separator, rgba(128,128,128,.25))", borderRadius: 8, padding: "4px 6px" } },
						React.createElement(
							"label",
							{ style: { display: "flex", alignItems: "center", gap: 5, cursor: "pointer" } },
							React.createElement("input", { type: "checkbox", checked: tSel, onChange: (e) => toggle("tbls", k, e.target.checked) }),
							React.createElement("span", { style: { fontFamily: MONO_FONT, fontSize: 12 } }, tb.name),
						),
						tSel ? React.createElement(
							"div",
							{ style: { display: "flex", flexWrap: "wrap", gap: 3, alignItems: "center" } },
							chipBtn(t("scopeModeFull"), full, () => setMode("tblMode", k, true)),
							chipBtn(t("scopeModePartial"), !full, () => setMode("tblMode", k, false)),
							chipBtn(t("scopeRuleDate"), rule === "date", () => setRule(k, locator, tb.name, rule === "date" ? "" : "date")),
							chipBtn(t("scopeRuleSample"), rule === "sample", () => setRule(k, locator, tb.name, rule === "sample" ? "" : "sample")),
							rule === "date" ? React.createElement(
								"span",
								{ style: { display: "inline-flex", gap: 3, alignItems: "center", flexWrap: "wrap" } },
								React.createElement("select", {
									value: draft.col[k] || "",
									style: { maxWidth: 130 },
									onChange: (e) => setField("col", k, e.target.value),
								},
									React.createElement("option", { value: "" }, t("scopeDateColumn")),
									cols.map((ci) => React.createElement("option", { key: ci.name, value: ci.name }, ci.name + (ci.dataType ? " · " + ci.dataType : ""))),
								),
								React.createElement("input", {
									type: "number", min: 1, placeholder: t("scopeDaysPlaceholder"),
									value: draft.days[k] || "",
									style: { width: 120 },
									onChange: (e) => setField("days", k, e.target.value),
								}),
								React.createElement("input", { type: "date", value: draft.from[k] || "", title: t("scopeFrom"), onChange: (e) => setField("from", k, e.target.value) }),
								React.createElement("input", { type: "date", value: draft.to[k] || "", title: t("scopeTo"), onChange: (e) => setField("to", k, e.target.value) }),
							) : null,
						) : null,
					);
				}
				return React.createElement(
					"div",
					{
						className: open ? "dbt-scope-open" : undefined,
						style: { display: "flex", flexDirection: "column", gap: 6, marginTop: 6 },
					},
					// 可见小节标题：区分与上方授权模式 seg 同形的范围 seg（aria-label 同文案，权威源仍是 seg）
					React.createElement("div", { className: "dbt-muted", style: { fontSize: "var(--dbt-caption, 11px)" } }, t("scopeSegLabel")),
					React.createElement(
						"div",
						{ className: "dbt-seg", role: "radiogroup", "aria-label": t("scopeSegLabel") },
						[false, true].map((wantScoped) => React.createElement("button", {
							key: wantScoped ? "scoped" : "all",
							className: scoped === wantScoped ? "active" : "",
							role: "radio",
							"aria-checked": scoped === wantScoped,
							style: { flex: "1 1 0", minWidth: 0, padding: "0 8px" },
							onClick: () => {
								if (wantScoped) { expand(); return; }
								// 全部数据：显式写 level=all（服务端落盘为无字段，与存量同构）
								run("grant", async () => {
									await api("grants", { method: "PUT", body: { projectPath, connId: conn.id, mode, dataScope: { level: "all" } } });
									await props.reload();
								}).catch((e) => setErr(e && e.message ? e.message : String(e)));
							},
						}, wantScoped ? t("scopeScoped") : t("scopeAll"))),
					),
					open && draft ? React.createElement(
						"div",
						{ style: { display: "flex", flexDirection: "column", gap: 6, background: "var(--dbt-surface-strong)", borderRadius: "var(--dbt-radius-ctrl)", padding: 8, boxSizing: "border-box" } },
						React.createElement("div", { className: "dbt-muted", style: { fontSize: "var(--dbt-caption, 11px)" } }, t("scopeEditHint")),
						err ? React.createElement("div", { className: "dbt-muted", style: { color: "var(--dbt-danger, #ff453a)", fontSize: "var(--dbt-caption, 11px)" } }, err) : null,
						dbs === null ? React.createElement("div", { className: "dbt-muted" }, t("scopeLoading")) :
							React.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 6 } },
								dbs.map((db) => {
									const checked = !!draft.dbs[db];
									return React.createElement(
										"div",
										{ key: db, style: { display: "flex", flexDirection: "column", gap: 4 } },
										React.createElement(
											"label",
											{ style: { display: "flex", alignItems: "center", gap: 6, cursor: "pointer", flexWrap: "wrap" } },
											React.createElement("input", {
												type: "checkbox",
												checked,
												onChange: (e) => {
													toggle("dbs", db, e.target.checked);
													if (e.target.checked) {
														// 三层 kind 展开模式层（db → schema → 表）；两层 kind 直接列表
														const load = hasSchemas ? ensureSchemas(db) : ensureTables(db);
														load.catch((e2) => setErr(e2 && e2.message ? e2.message : String(e2)));
													}
												},
											}),
											React.createElement("span", null, t("scopeDatabases") + ": ", React.createElement("span", { style: { fontFamily: MONO_FONT } }, db)),
											checked ? React.createElement(
												"span",
												{ style: { display: "inline-flex", gap: 3 } },
												chipBtn(t("scopeModeFull"), draft.dbMode[db] === "full", () => setMode("dbMode", db, true)),
												chipBtn(t("scopeModePartial"), draft.dbMode[db] !== "full", () => setMode("dbMode", db, false)),
											) : null,
											// 整库表清单 toggle：两层 kind 直接可用；三层 kind 仅当存量配置存在（新配置走模式层）
											checked && (!hasSchemas || draft.defined[db])
												? chipBtn(t("scopeTableToggle"), !!draft.defined[db], () => {
													toggle("defined", db, !draft.defined[db]);
													if (!draft.defined[db]) ensureTables(db).catch((e2) => setErr(e2 && e2.message ? e2.message : String(e2)));
												})
												: null,
										),
										checked && draft.defined[db] ? React.createElement(
											"div",
											{ style: { display: "flex", flexWrap: "wrap", gap: 4, paddingLeft: 22 } },
											(tblMap[db] || []).map((tb) => tableRow(db, null, tb)),
										) : null,
										// 模式（schema）层：仅三层命名 kind；每模式可配全部/部分数据 + 表级覆盖
										checked && hasSchemas ? React.createElement(
											"div",
											{ style: { display: "flex", flexDirection: "column", gap: 4, paddingLeft: 22 } },
											React.createElement("div", { className: "dbt-muted", style: { fontSize: "var(--dbt-caption, 11px)" } }, t("scopeSchemaHint")),
											(schemaMap[db] || []).map((s) => {
												const sk = db + "/" + s;
												const sFull = draft.sMode[sk] === "full";
												const locator = db + "." + s;
												return React.createElement(
													"div",
													{ key: sk, style: { display: "flex", flexDirection: "column", gap: 3, border: "1px solid var(--dbt-separator, rgba(128,128,128,.25))", borderRadius: 8, padding: "4px 6px" } },
													React.createElement(
														"div",
														{ style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" } },
														React.createElement("span", { style: { fontWeight: 600 } }, t("scopeSchemaLabel") + ": ", React.createElement("span", { style: { fontFamily: MONO_FONT } }, s)),
														chipBtn(t("scopeModeFull"), sFull, () => setMode("sMode", sk, true)),
														chipBtn(t("scopeModePartial"), !sFull, () => setMode("sMode", sk, false)),
														chipBtn(t("scopeTableToggle"), !!draft.sDefined[sk], () => {
															toggle("sDefined", sk, !draft.sDefined[sk]);
															if (!draft.sDefined[sk]) ensureTables(locator).catch((e2) => setErr(e2 && e2.message ? e2.message : String(e2)));
														}),
													),
													draft.sDefined[sk] ? React.createElement(
														"div",
														{ style: { display: "flex", flexWrap: "wrap", gap: 4 } },
														(tblMap[locator] || []).map((tb) => tableRow(db, s, tb)),
													) : null,
												);
											}),
										) : null,
									);
								}),
							),
						React.createElement(
							"div",
							{ style: { display: "flex", gap: 8, justifyContent: "flex-end" } },
							React.createElement("button", { className: "dbt-btn", disabled: propsBusy(props) || !draft, onClick: () => { save().catch((e) => setErr(e && e.message ? e.message : String(e))); } }, t("scopeSave")),
							React.createElement("button", { className: "dbt-btn", onClick: () => { setOpen(false); setErr(""); } }, t("scopeCancel")),
						),
					) : null,
				);
			}
			function propsBusy(props) { return props.busy === "grant"; }
			// 授权语义色（三态，与授权模式一一同色）：未授权=灰（中性/不可用）、只读=绿（安全）、
			// 读写=红（可写=高风险，与语句确认弹窗目标条 rw=danger 同语义）；复用既有 token，light 反转自动跟随
			const MODE_TONES = {
				"": "var(--dbt-text-secondary, rgba(235,235,245,.6))",
				ro: "var(--dbt-success, #30d158)",
				rw: "var(--dbt-danger, #ff453a)",
			};
			// 模式徽标：语义色描边胶囊（颜色+文字双编码），三态都渲染（未授权也显灰徽标，不再留空）；
			// 描边胶囊复用 NULL chip 语言（11px/600、1px 8px、999px），light 模式自动跟 token 反转
			function modeBadge(m) {
				if (!(m in MODE_TONES)) return null;
				return React.createElement("span", {
					"aria-hidden": "true",
					style: {
						flex: "none",
						border: "1px solid " + MODE_TONES[m],
						color: MODE_TONES[m],
						borderRadius: "999px",
						padding: "1px 8px",
						fontSize: "var(--dbt-caption, 11px)",
						fontWeight: 600,
						lineHeight: 1.45,
					},
				}, m === "rw" ? t("modeBadgeRw") : m === "ro" ? t("modeBadgeRo") : t("modeNone"));
			}
			// 授权卡片（对齐连接管理卡片语言）：头行 kind 胶囊（带数据库图标）+ 名称 + 模式徽标，
			// 地址副行帮助区分同名连接；整卡描边与徽标同色（三态着色，一眼可辨授权等级）；
			// seg 为权威状态源，徽标 aria-hidden 免重复播报
			function grantCard(c) {
				const m = modeOf(c.id);
				return React.createElement(
					"div",
					{ className: "dbt-conncard", key: c.id, style: { borderColor: MODE_TONES[m] } },
					React.createElement(
						"div",
						{ className: "dbt-conncard-head" },
						React.createElement("span", { className: "dbt-kindchip", style: { fontFamily: MONO_FONT } }, icon(12), kindLabel(c.kind)),
						React.createElement("strong", { className: "dbt-conncard-name" }, c.name || c.id),
						modeBadge(m),
					),
					(c.safeUrl || c.host) ? React.createElement(
						"div",
						{ className: "dbt-conncard-sub", title: c.safeUrl || (c.host + ":" + (c.port || "")) },
						c.safeUrl || (c.host + ":" + (c.port || "")),
					) : null,
					// seg 拉通整卡宽 + 三段均分（inline 覆盖 .dbt-seg button 的 flex:none）：目标更大更易选；
					// border-box 让 width:100% 含 seg 自身 2px padding，不溢出卡片内容盒；
					// min-width:0 + 单行省略让窄卡长英文文案优雅降级（中文短文案不触发）
					React.createElement(
						"div",
						{ className: "dbt-seg", role: "radiogroup", "aria-label": t("grantModeGroup", { name: c.name || c.id }), style: { marginTop: "auto", width: "100%", boxSizing: "border-box" } },
						["", "ro", "rw"].map((mode) =>
							React.createElement("button", {
								key: mode || "none",
								className: mode === m ? "active" : "",
								role: "radio",
								"aria-checked": mode === m,
								style: { flex: "1 1 0", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: "0 8px" },
								disabled: props.busy === "grant",
								onClick: () => setGrant(c.id, mode),
							}, mode === "" ? t("modeNone") : mode === "ro" ? t("modeRo") : t("modeRw")),
						),
					),
					// 数据范围（锁权限）：已授权连接的卡片内 seg + 可展开白名单编辑器
					React.createElement(ScopeEditor, { key: c.id + ":scope", conn: c, mode: m, scope: scopeOf(c.id), run: props.run, reload: props.reload, busy: props.busy }),
				);
			}
			return React.createElement(
				"div",
				{ style: { display: "flex", flexDirection: "column", gap: 8 } },
				React.createElement("div", { className: "dbt-muted" }, t("grantsHint")),
				conns.length === 0 ? React.createElement("div", { className: "dbt-muted" }, t("noConns")) :
					// 状态行：空授权引导 / 已授权计数摘要共用一槽（授权变更后 reload 触发重渲染，polite 播报）
					React.createElement(
						"div",
						{ className: "dbt-muted", "aria-live": "polite" },
						grantedCount === 0 ? t("grantsEmptyHint") : t("grantsSummary", { granted: grantedCount, total: conns.length }),
					),
					// 卡片网格（对齐连接管理）：按数据库类型分组小节 + auto-fill 自适应列数，
					// 每张连接一张授权卡（授权链路不变：seg 点击 → PUT/DELETE /grants）
					groupByKind(conns).map(([kind, list]) => React.createElement(
						"div",
						{ className: "dbt-kindgroup", key: kind },
						React.createElement(
							"div",
							{ className: "dbt-kindgroup-head" },
							React.createElement("span", { className: "dbt-kindgroup-title" }, icon(12), kindLabel(kind)),
							React.createElement("span", { className: "dbt-kindgroup-count" }, String(list.length)),
						),
						React.createElement("div", { className: "dbt-conncards" }, list.map(grantCard)),
					)),
			);
		}

		/* ---------------- 数据浏览 ---------------- */
		// Navicat 式对象树：连接 ▸ 库/[schema] ▸ 表，懒加载展开（浏览面板唯一树实例，展开状态随面板生命周期）
		function BrowseTree(props) {
			const { conns, projectPath, sel, onSelect, autoExpand, refreshTick, onMention } = props;
			// sel 由父组件持有（弹窗内 active 高亮与初始选中都依赖）；onSelect(选中记录, 触发元素) 上报
			const [open, setOpen] = React.useState({}); // "c:<id>" | "d:<id>/<db>" -> bool
			const [loading, setLoading] = React.useState({});
			const [error, setError] = React.useState({}); // 树节点加载失败信息（就地显示，可点重试）
			const [dbs, setDbs] = React.useState({}); // connId -> string[]
			const [schemasMap, setSchemasMap] = React.useState({}); // "<connId>/<db>" -> string[]（PG/GaussDB 库内 schema 层）
			const [tablesMap, setTablesMap] = React.useState({}); // "<connId>/<db|schema>" -> TableInfo[]
			// 库筛选 + 跨库表名模糊搜索（连接展开后的内嵌筛选行；搜索走 /api/search-tables）
			const [dbFilter, setDbFilter] = React.useState({}); // connId -> 选中的库名（"" = 全部库）
			const [searchKw, setSearchKw] = React.useState({}); // connId -> 输入框关键词
			const [searchRes, setSearchRes] = React.useState({}); // connId -> TableSearchHit[] | null（非空 = 结果视图替代目录树）
			const [searchBusy, setSearchBusy] = React.useState({});
			const [searchErr, setSearchErr] = React.useState({});
			// 树体折叠（默认收起，对齐 Navicat 左侧目录树习惯）：进数据浏览先看内容区，
			// 长树不挤压下方表格；树壳标题行常驻，点击一键展开/收起
			const [treeCollapsed, setTreeCollapsed] = React.useState(true);

			// 会话项目切换时清空树缓存，避免陈旧授权下的旧数据
			React.useEffect(() => {
				setOpen({}); setLoading({}); setError({}); setDbs({}); setSchemasMap({}); setTablesMap({});
				setDbFilter({}); setSearchKw({}); setSearchRes({}); setSearchBusy({}); setSearchErr({});
			}, [projectPath]);

			// 三层加载统一入口（toggle 展开与手动/自动刷新共用；key: c:<id> | d:<id>/<db> | s:<id>/<db>/<schema>）
			function loadByKey(key) {
				const cm = /^c:(.+)$/.exec(key);
				const dm = /^d:(.+?)\/(.+)$/.exec(key);
				const sm = /^s:(.+?)\/(.+?)\/(.+)$/.exec(key);
				const connOf = (id) => conns.find((x) => x.id === id);
				if (cm) {
					const c = connOf(cm[1]);
					if (!c) return Promise.resolve();
					return api("databases" + qs({ project: projectPath, connId: c.id })).then((list) => {
						setDbs((m) => Object.assign({}, m, { [c.id]: list || [] }));
					});
				}
				if (dm) {
					const c = connOf(dm[1]);
					if (!c) return Promise.resolve();
					const useSchemas = !!HAS_SCHEMAS[c.kind];
					const what = useSchemas ? "schemas" : "tables";
					return api(what + qs({ project: projectPath, connId: c.id, database: dm[2] })).then((list) => {
						const setter = useSchemas ? setSchemasMap : setTablesMap;
						setter((m) => Object.assign({}, m, { [c.id + "/" + dm[2]]: list || [] }));
					});
				}
				if (sm) {
					return api("tables" + qs({ project: projectPath, connId: sm[1], database: sm[2] + "." + sm[3] })).then((list) => {
						setTablesMap((m) => Object.assign({}, m, { [sm[1] + "/" + sm[2] + "/" + sm[3]]: list || [] }));
					});
				}
				return Promise.resolve();
			}

			// 手动刷新按钮 / 侧边栏切回可见：对所有已展开节点重新拉取（新库/新表即时可见），展开态保持
			React.useEffect(() => {
				if (!refreshTick) return;
				for (const [key, isOpen] of Object.entries(open)) {
					if (!isOpen || loading[key]) continue;
					setError((s) => Object.assign({}, s, { [key]: undefined }));
					setLoading((s) => Object.assign({}, s, { [key]: true }));
					loadByKey(key)
						.catch((e) => setError((s) => Object.assign({}, s, { [key]: e && e.message ? e.message : String(e) })))
						.finally(() => setLoading((s) => Object.assign({}, s, { [key]: false })));
				}
			}, [refreshTick]); // eslint-disable-line

			function toggle(key, load) {
				const isOpen = !!open[key];
				setOpen((o) => Object.assign({}, o, { [key]: !isOpen }));
				if (isOpen || !load || loading[key]) return;
				// 加载失败不弹全局错误：就地记 error[key]，树内显示可重试的错误行
				setError((s) => Object.assign({}, s, { [key]: undefined }));
				setLoading((s) => Object.assign({}, s, { [key]: true }));
				load()
					.catch((e) => setError((s) => Object.assign({}, s, { [key]: e && e.message ? e.message : String(e) })))
					.finally(() => setLoading((s) => Object.assign({}, s, { [key]: false })));
			}
			function retry(key, fn) {
				setError((s) => Object.assign({}, s, { [key]: undefined }));
				setOpen((o) => Object.assign({}, o, { [key]: false }));
				Promise.resolve().then(() => fn());
			}

			/* -- 库筛选 + 跨库表名搜索 -- */
			function doSearch(c) {
				const kw = (searchKw[c.id] || "").trim();
				if (!kw || searchBusy[c.id]) return;
				setSearchBusy((s) => Object.assign({}, s, { [c.id]: true }));
				setSearchErr((s) => Object.assign({}, s, { [c.id]: undefined }));
				api("search-tables" + qs({ project: projectPath, connId: c.id, keyword: kw, database: dbFilter[c.id] || undefined, limit: 100 }))
					.then((hits) => setSearchRes((s) => Object.assign({}, s, { [c.id]: hits || [] })))
					.catch((e) => setSearchErr((s) => Object.assign({}, s, { [c.id]: e && e.message ? e.message : String(e) })))
					.finally(() => setSearchBusy((s) => Object.assign({}, s, { [c.id]: false })));
			}
			function clearSearch(c) {
				setSearchRes((s) => Object.assign({}, s, { [c.id]: null }));
				setSearchErr((s) => Object.assign({}, s, { [c.id]: undefined }));
			}
			// 顶部工具条（库筛选 + 表名搜索）：原先嵌在连接展开行里，与树导航混在同一视觉流；
			// 现上提到树体上方独立成条，树只承担导航职责。绑定「活动连接」= 当前选中表所属连接，
			// 未选中时取第一个已授权连接，避免工具条跟着某一行展开状态忽隐忽现。
			function toolbar(activeConn) {
				if (!activeConn) return null;
				const cid = activeConn.id;
				const busy = !!searchBusy[cid];
				const hasRes = !!searchRes[cid];
				return React.createElement("div", { className: "dbt-row dbt-browse-toolbar" },
					React.createElement("span", { className: "dbt-muted", style: { flex: "none", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: activeConn.name || cid }, activeConn.name || cid),
					React.createElement("select", {
						value: dbFilter[cid] || "",
						onChange: (e) => setDbFilter((m) => Object.assign({}, m, { [cid]: e.target.value })),
						"aria-label": t("dbFilterLabel"),
					},
						React.createElement("option", { value: "" }, t("dbFilterAll")),
						(dbs[cid] || []).map((dn) => React.createElement("option", { key: dn, value: dn }, dn))),
					React.createElement("input", {
						value: searchKw[cid] || "",
						placeholder: t("searchPlaceholder"),
						onChange: (e) => setSearchKw((m) => Object.assign({}, m, { [cid]: e.target.value })),
						onKeyDown: (e) => { if (e.key === "Enter") doSearch(activeConn); },
						"aria-label": t("searchPlaceholder"),
					}),
					React.createElement("button", { className: "dbt-btn", disabled: busy, onClick: () => doSearch(activeConn) }, busy ? "…" : t("searchGo")),
					hasRes ? React.createElement("button", { className: "dbt-btn", onClick: () => clearSearch(activeConn), "aria-label": t("searchBack"), title: t("searchBack") }, "×") : null,
				);
			}
			function toggleConn(c) {
				if (!projectPath) return;
				toggle("c:" + c.id, () => loadByKey("c:" + c.id));
			}
			// autoExpand：挂载后自动展开第一层级（连接节点），复用 toggleConn 的展开+懒加载；
			// 加载失败仍走既有就地错误行机制。声明在清缓存 effect 之后：项目切换时先清 open 再重新展开。
			// autoExpand 受控于父级（BrowsePane 首次激活才置 true）：常驻挂载下隐藏视图不自动发请求
			React.useEffect(() => {
				if (!autoExpand) return;
				for (const c of conns) {
					if (!open["c:" + c.id]) toggleConn(c);
				}
			}, [conns, projectPath, autoExpand]); // eslint-disable-line
			// PG/GaussDB/SQL Server 官方层级为 数据库 → 模式(schema) → 表：库节点下先列 schema 再列表
			const HAS_SCHEMAS = { postgresql: true, gaussdb: true, sqlserver: true };
			function toggleDb(c, d) {
				if (!projectPath) return;
				toggle("d:" + c.id + "/" + d, () => loadByKey("d:" + c.id + "/" + d));
			}
			function toggleSchema(c, d, s) {
				if (!projectPath) return;
				// PG 系跨库浏览：tables 的 database 传 "库名.schema"（Navicat 官方行为，服务端按库开连接）
				toggle("s:" + c.id + "/" + d + "/" + s, () => loadByKey("s:" + c.id + "/" + d + "/" + s));
			}
			// 树键盘导航（WAI-ARIA treeview / roving tabindex）：Tab 仅进停靠行，方向键在可见行间移动；
			// 右箭头展开、左箭头收起或回到父级（父级 = DOM 序向上第一个更浅层级行），Home/End 跳首尾
			const treeRef = React.useRef(null);
			const [rovingKey, setRovingKey] = React.useState(null); // roving 停靠行 key；null 时兜底首行
			const liveKeysRef = React.useRef(null); // 上一轮渲染的交互行 key 集：停靠行被折叠/清缓存后失效时回退首行
			const roving = rovingKey && liveKeysRef.current && liveKeysRef.current.has(rovingKey) ? rovingKey : null;
			const firstKey = conns.length ? "c:" + conns[0].id : null; // 树首行恒为第一个连接行
			const liveKeys = new Set(); // 本轮渲染收集，循环结束后写回 liveKeysRef
			function moveFocus(rows, i) {
				const row = rows[i];
				if (!row) return;
				row.focus();
				setRovingKey(row.getAttribute("data-treekey"));
			}
			function onTreeKeyDown(e) {
				const row = e.target && e.target.closest ? e.target.closest('[role="treeitem"]') : null;
				if (!row || !treeRef.current) return;
				const rows = Array.prototype.slice.call(treeRef.current.querySelectorAll('[role="treeitem"]'));
				const i = rows.indexOf(row);
				const exp = row.getAttribute("aria-expanded");
				if (e.key === "ArrowDown" || e.key === "ArrowUp") {
					e.preventDefault();
					const j = e.key === "ArrowDown" ? i + 1 : i - 1;
					if (j >= 0 && j < rows.length) moveFocus(rows, j);
				} else if (e.key === "Home" || e.key === "End") {
					e.preventDefault();
					moveFocus(rows, e.key === "Home" ? 0 : rows.length - 1);
				} else if (e.key === "ArrowRight") {
					if (exp === "false") { e.preventDefault(); row.click(); } // 展开当前节点（复用点击行为）
				} else if (e.key === "ArrowLeft") {
					if (exp === "true") { e.preventDefault(); row.click(); return; } // 收起当前节点
					const lv = Number(row.getAttribute("data-level")) || 1;
					for (let j = i - 1; j >= 0; j--) {
						if ((Number(rows[j].getAttribute("data-level")) || 1) < lv) { e.preventDefault(); moveFocus(rows, j); break; }
					}
				}
			}
			// 树行：chevron（▸ 展开旋转 90°）+ 可选名前缀（如表行 @ 引用入口）+ 名称 + 可选右侧标注；
			// 交互行为 treeitem（roving tabindex 见上）
			function treerow(key, level, isOpen, leaf, label, onClick, active, extra, lead) {
				if (onClick) liveKeys.add(key);
				return React.createElement(
					"div",
					{
						className: "dbt-treerow" + (active ? " active" : ""), key,
						role: onClick ? "treeitem" : undefined,
						"aria-expanded": onClick && !leaf ? isOpen : undefined, // 可展开节点披露展开态（叶/占位行不适用）
						"aria-level": onClick ? level + 1 : undefined, // 平铺树以 level 标注层级（WAI-ARIA treeview）
						"aria-selected": onClick && active ? true : undefined, // 选中表行的可访问标注（对应 .active 视觉态）
						"data-level": onClick ? level + 1 : undefined, // 左箭头父级查找依赖
						"data-treekey": key,
						tabIndex: onClick ? ((roving || firstKey) === key ? 0 : -1) : undefined,
						onClick: onClick ? (e) => { setRovingKey(key); onClick(e); } : undefined,
						...(onClick ? focusRingProps() : null), // 焦点描边统一走模块级 helper
						onKeyDown: onClick ? (e) => {
							if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setRovingKey(key); onClick({ currentTarget: e.currentTarget }); }
						} : undefined,
						style: { paddingLeft: 12 + level * 16 },
					},
					React.createElement("span", { className: "dbt-chev" + (isOpen ? " open" : "") + (leaf ? " leaf" : "") }, "▶"),
					lead || null,
					React.createElement("span", { className: "dbt-treename" }, label),
					extra || null,
				);
			}
			// 表行注释块（Apple 设置列表式）：右对齐置灰小字，超宽省略并以 title 保留全文；
			// 与表名之间靠左右分区留白分隔（行间另有横向分隔线），不再用竖线
			const tableCommentExtra = (comment) => [
				React.createElement("span", { className: "dbt-treecomment", key: "text", title: comment }, comment),
			];
			// 表行 @ 入口（置于表名之前，与对话内 @表名 引用 chip 同序——用户指定：@ 在名前，
			// 不再缀在注释之后）：点击把该表以 @db: 记号送入会话输入框。
			// stopPropagation 防触发树行自身的展开/选中；键盘 Enter 同理（treeitem 行级处理会先吃掉）
			const tableMentionLead = (connId, database, schemaName, table) => React.createElement("span", { className: "dbt-rowactions", key: "m" },
				React.createElement("button", {
					className: "dbt-mention-btn", type: "button",
					title: t("mentionHint"), "aria-label": t("mentionHint") + "：" + table,
					onClick: (e) => { e.stopPropagation(); if (onMention) onMention(buildDbMention(connId, database, schemaName, table)); },
					onKeyDown: (e) => e.stopPropagation(),
				}, "@"));
			// 表行名前 @ 入口组合（onMention 可用且项目已解析时才挂）
			const tableRowLead = (connId, database, schemaName, table) =>
				onMention && projectPath ? tableMentionLead(connId, database, schemaName, table) : null;
			// 库行 @ 入口（与表行同款名前常显钮）：点击把该库以 @database: 记号送入会话输入框，
			// stopPropagation 防触发库行自身的展开
			const dbMentionLead = (connId, database) => React.createElement("span", { className: "dbt-rowactions", key: "m" },
				React.createElement("button", {
					className: "dbt-mention-btn", type: "button",
					title: t("mentionDbHint"), "aria-label": t("mentionDbHint") + "：" + database,
					onClick: (e) => { e.stopPropagation(); if (onMention) onMention(buildDatabaseMention(connId, database)); },
					onKeyDown: (e) => e.stopPropagation(),
				}, "@"));
			const dbRowLead = (connId, database) =>
				onMention && projectPath ? dbMentionLead(connId, database) : null;
			// 表行右侧标注：注释（可选；Apple 设置列表式右对齐置灰小字）
			const tableRowExtra = (comment) => (comment ? tableCommentExtra(comment) : null);

			// 组装树：连接 → 库/schema → 表（懒加载缓存，未加载完成显示 …）；表节点点击上报选中记录与触发元素
			const treeRows = [];
			for (const c of conns) {
				const ck = "c:" + c.id;
				const isOpen = !!open[ck];
				treeRows.push(treerow(ck, 0, isOpen, false, c.name || c.id, () => toggleConn(c), false,
					React.createElement("span", { className: "dbt-muted", style: { flex: "none", fontSize: 11 } }, kindLabel(c.kind))));
				if (!isOpen) continue;
				const list = dbs[c.id];
				if (loading[ck]) { treeRows.push(treerow(ck + ":l", 1, false, true, "…")); continue; }
				if (error[ck]) { treeRows.push(treerow(ck + ":x", 1, false, true, t("loadFailed") + "：" + error[ck], () => retry(ck, () => toggleConn(c)), false)); continue; }
				if (!list) continue;
				// 搜索错误行优先于结果视图渲染（与 hits 解耦：首次失败也要有反馈，点击重试）
				if (searchErr[c.id]) { treeRows.push(treerow(ck + ":sx", 1, false, true, t("loadFailed") + "：" + searchErr[c.id], () => doSearch(c), false)); continue; }
				// 搜索结果视图：替代目录树，点结果行打开对应表；「×」返回目录树
				const hits = searchRes[c.id];
				if (hits) {
					if (hits.length === 0) { treeRows.push(treerow(ck + ":s0", 1, false, true, t("searchEmpty"))); }
					else {
						for (const h of hits) {
							const active = !!sel && sel.connId === c.id && sel.db === h.database && (!h.schema || sel.schemaName === h.schema) && !!sel.table && sel.table.name === h.name;
							treeRows.push(treerow("sr:" + c.id + "/" + h.database + "/" + (h.schema ? h.schema + "." : "") + h.name, 1, false, true,
								h.database + "." + h.name,
								(e) => onSelect({ connId: c.id, db: h.database, schemaName: h.schema, table: { name: h.name, type: h.type } }, e.currentTarget), active,
								tableRowExtra(h.comment), tableRowLead(c.id, h.database, h.schema || null, h.name)));
						}
					}
					continue;
				}
				if (list.length === 0) { treeRows.push(treerow(ck + ":e", 1, false, true, t("noDatabases"))); continue; }
				for (const d of list) {
					if (dbFilter[c.id] && d !== dbFilter[c.id]) continue; // 库筛选：前端过滤，未选中库不渲染
					const useSchemas = !!HAS_SCHEMAS[c.kind];
					const dk = "d:" + c.id + "/" + d;
					const dOpen = !!open[dk];
					treeRows.push(treerow(dk, 1, dOpen, false, d, () => toggleDb(c, d), false, null, dbRowLead(c.id, d)));
					if (!dOpen) continue;
					if (loading[dk]) { treeRows.push(treerow(dk + ":l", 2, false, true, "…")); continue; }
					if (error[dk]) { treeRows.push(treerow(dk + ":x", 2, false, true, t("loadFailed") + "：" + error[dk], () => retry(dk, () => toggleDb(c, d)))); continue; }
					// PG/GaussDB：库 → 模式 → 表（三层，Navicat 官方层级）；schema 节点复用 open/loading/error 状态
					if (useSchemas) {
						const slist = schemasMap[c.id + "/" + d];
						if (!slist) continue;
						if (slist.length === 0) { treeRows.push(treerow(dk + ":e", 2, false, true, t("noSchemas"))); continue; }
						for (const s of slist) {
							const sk = "s:" + c.id + "/" + d + "/" + s;
							const sOpen = !!open[sk];
							treeRows.push(treerow(sk, 2, sOpen, false, s, () => toggleSchema(c, d, s)));
							if (!sOpen) continue;
							const tlist = tablesMap[c.id + "/" + d + "/" + s];
							if (loading[sk]) { treeRows.push(treerow(sk + ":l", 3, false, true, "…")); continue; }
							if (error[sk]) { treeRows.push(treerow(sk + ":x", 3, false, true, t("loadFailed") + "：" + error[sk], () => retry(sk, () => toggleSchema(c, d, s)))); continue; }
							if (!tlist) continue;
							if (tlist.length === 0) { treeRows.push(treerow(sk + ":e", 3, false, true, t("noTables"))); continue; }
							for (const tb of tlist) {
								const active = !!sel && sel.connId === c.id && sel.db === d && sel.schemaName === s && sel.table.name === tb.name;
								treeRows.push(treerow("t:" + sk + "/" + tb.name, 3, false, true,
									tb.name + (tb.type && tb.type.toLowerCase() !== "table" ? " · " + tb.type : ""),
									(e) => onSelect({ connId: c.id, db: d, schemaName: s, table: tb }, e.currentTarget), active,
									tableRowExtra(tb.comment), tableRowLead(c.id, d, s, tb.name)));
							}
						}
						continue;
					}
					const tlist = tablesMap[c.id + "/" + d];
					if (!tlist) continue;
					if (tlist.length === 0) { treeRows.push(treerow(dk + ":e", 2, false, true, t("noTables"))); continue; }
					for (const tb of tlist) {
						const active = !!sel && sel.connId === c.id && sel.db === d && sel.table.name === tb.name;
						treeRows.push(treerow("t:" + c.id + "/" + d + "/" + tb.name, 2, false, true,
							tb.name + (tb.type && tb.type.toLowerCase() !== "table" ? " · " + tb.type : ""),
							(e) => onSelect({ connId: c.id, db: d, table: tb }, e.currentTarget), active,
							tableRowExtra(tb.comment), tableRowLead(c.id, d, null, tb.name)));
					}
				}
			}

			// 停靠行失效检测以下一轮渲染的可见集合为准（commit 后写回，不污染渲染期）
			React.useLayoutEffect(() => { liveKeysRef.current = liveKeys; });
			// 活动连接：选中表所属连接优先，否则第一个已授权连接（工具条与树共用同一目标，避免错位）
			const activeConn = (sel && conns.find((c) => c.id === sel.connId)) || conns[0] || null;
			return React.createElement(
				"div",
				{ style: { display: "flex", flexDirection: "column", gap: 8, minHeight: 0 } },
				// projectPath 为空时所有展开动作静默 no-op（toggleConn 等防御），必须就地说明原因，
				// 否则用户点击连接无任何反馈（role=alert 使读屏播报，样式复用 dbt-err 醒目红字）
				!projectPath ? React.createElement("div", { className: "dbt-err", role: "alert" }, t("needProjectPath")) : null,
				// 1) 工具条（库筛选 + 表名搜索）固定在树上方：筛选/搜索是导航入口，不该藏在展开行里
				toolbar(activeConn),
				// 2) 对象树壳：标题行可折叠（树体限高 240px，长树不挤压下方内容区）
				conns.length === 0
					? React.createElement("div", { className: "dbt-browse-empty" }, t("noConns"))
					: React.createElement("div", { className: "dbt-browse-treeshell" },
						React.createElement("button", {
							className: "dbt-browse-treehead", type: "button",
							"aria-expanded": !treeCollapsed,
							onClick: () => setTreeCollapsed((x) => !x),
						},
							React.createElement("span", { className: "dbt-chev" + (treeCollapsed ? "" : " open") }, "▶"),
							React.createElement("span", null, t("objects")),
							React.createElement("span", { style: { flex: 1 } }),
							React.createElement("span", { className: "dbt-muted", style: { fontWeight: 400 } }, String(conns.length))),
						treeCollapsed ? null : React.createElement("div", { className: "dbt-browse-tree" },
							React.createElement("div", { className: "dbt-tree", role: "tree", ref: treeRef, onKeyDown: onTreeKeyDown }, treeRows))),
			);
		}

		// Navicat 式浏览弹窗：左树选库-表，右看字段+数据（非模态可拖动浮动窗，由 Panel 层持有跨 tab 常驻）

		/* ---------------- PreviewGrid：数据预览网格（Navicat 式单元格查看/编辑） ---------------- */
		// props 契约：{ preview:{columns,rows,rowCount,truncated?}, schema:ColumnInfo[]（SQL/mongo；redis 为
		// type/encoding/ttl/length，无 PRI）, kind, editable:rw 授权布尔, tableType:sel.table.type（redis 键类型）,
		// tableName, dbRef, schemaName, connId, connName, grantMode, projectPath, onSaved:保存成功回调,
		// askConfirm:runGuarded 确认回调（确认信息附带 target:{conn,kind,db,mode} 与 params） }
		// redis 各键类型可就地编辑的数据列（与 buildRedisOp 分支保持一致；键名/字段名等定位列只读）
		const REDIS_EDITABLE_COLS = {
			string: ["value"],
			hash: ["value"],
			zset: ["score", "member"],
			set: ["member"],
		};
		function PreviewGrid(props) {
			const { preview, schema, kind, editable, tableType, tableName, dbRef, schemaName, connId, connName, grantMode, projectPath, onSaved, askConfirm } = props;
			const [sel, setSel] = React.useState(null); // {rowIdx, colName, cell} 底部详情栏当前单元格（null=收起底栏）
			const [text, setText] = React.useState(""); // 详情栏 textarea 值（选中即就位）
			const [editNull, setEditNull] = React.useState(false); // 「设为 NULL」勾选（null 单元格默认勾选）
			const [cellErr, setCellErr] = React.useState("");
			const [busy, setBusy] = React.useState(false);
			const [copied, setCopied] = React.useState(""); // "" | "ok" | "fail"（复制结果反馈，1.5s 后还原 ""）
			const isMongo = kind === "mongodb";
			// SQL 系主键列名（schema 中 key==="PRI"）；mongo 由 _id 单列承担，redis 无主键概念
			const pkCols = (!isMongo && kind !== "redis" && Array.isArray(schema))
				? schema.filter((c) => c && c.key === "PRI").map((c) => c.name)
				: [];

			// 点单元格开合底栏：同格再点收起；新格选中即把 textarea 初值就位——textarea 空 ↔ 勾选设为 NULL
			function toggleCell(rowIdx, colName, cell) {
				setCellErr("");
				if (sel && sel.rowIdx === rowIdx && sel.colName === colName) { setSel(null); return; }
				setSel({ rowIdx, colName, cell });
				setEditNull(cell === null);
				setText(cell === null ? "" : String(cell));
			}
			function copyCell() {
				if (!sel) return;
				navigator.clipboard.writeText(String(sel.cell)).then(() => {
					setCopied("ok");
					window.setTimeout(() => setCopied(""), 1500);
				}, () => {
					// 剪贴板不可用（无权限等）：短暂显示失败文案后还原，不再静默
					setCopied("fail");
					window.setTimeout(() => setCopied(""), 1500);
				});
			}

			// 单元格编辑资格：返回 null=可编辑，否则为原因 i18n key（底栏 .dbt-readhint 展示）
			function cellReason(colName, shown) {
				if (!editable || !dialectOf(kind)) return "readOnlyRo";
				if (isMongo) return colName === "_id" ? "readOnlyRo" : null;
				if (kind === "redis") {
					if ((tableType === "string" && colName === "key") || (tableType === "hash" && colName === "field")) return "readOnlyRo";
					return (REDIS_EDITABLE_COLS[tableType] || []).includes(colName) ? null : "redisTypeRo";
				}
				// SQL 系：整表无主键 → 只读；截断/BLOB 单元格 → 防旧值覆盖
				if (pkCols.length === 0) return "noPkHint";
				if (isTruncatedCell(shown)) return "truncatedNoEdit";
				if (isBlobCell(shown)) return "blobNoEdit";
				return null;
			}

			// 行引用条件（点开数据后的行级 @ 入口）：SQL 系取主键列值，mongo 取 _id，redis 无行级标识
			// → null。列缺失/值为 NULL（主键不该为空，防御性兜底）/截断/BLOB 时记号会指向错行或带
			// 占位文本 → 同样不提供入口（截断/BLOB 守卫与写回的防覆盖判定同源）
			function rowMentionConds(rowIdx) {
				if (kind === "redis") return null;
				const row = (preview.rows || [])[rowIdx] || [];
				if (isMongo) {
					const idx = (preview.columns || []).indexOf("_id");
					if (idx < 0 || row[idx] == null) return null;
					return [{ col: "_id", value: row[idx] }];
				}
				if (!pkCols.length) return null;
				const conds = [];
				for (const c of pkCols) {
					const idx = (preview.columns || []).indexOf(c);
					if (idx < 0 || row[idx] == null) return null;
					const shown = String(row[idx]);
					if (isTruncatedCell(shown) || isBlobCell(shown)) return null;
					conds.push({ col: c, value: row[idx] });
				}
				return conds;
			}

			// 保存：构造写回命令（按 kind 分派）→ 顺序执行（redis 两步）→ 全部成功收起底栏并回调 onSaved
			async function saveCell() {
				if (!sel) return;
				setCellErr("");
				const { rowIdx, colName } = sel;
				const row = (preview.rows || [])[rowIdx] || [];
				let r;
				if (kind === "redis") {
					r = buildRedisOp(tableName, tableType, preview.columns, row, colName, text, editNull);
				} else if (isMongo) {
					const idIdx = preview.columns.indexOf("_id");
					const idCol = (schema || []).find((c) => c && c.name === "_id");
					const colInfo = (schema || []).find((c) => c && c.name === colName);
					r = buildMongoOp(tableName, idIdx >= 0 ? row[idIdx] : undefined,
						!!(idCol && typeof idCol.dataType === "string" && idCol.dataType.startsWith("ObjectId")),
						colName, text, editNull, colInfo ? colInfo.dataType : undefined);
				} else {
					r = buildUpdate(kind, tableName, dbRef, schemaName, colName, text, editNull, pkCols,
						pkCols.map((c) => row[preview.columns.indexOf(c)]));
				}
				if (!r.ok) { setCellErr(r.error ? t(r.error) : t("error")); return; }
				setBusy(true);
				try {
					for (const op of r.ops) {
						// 确认信息附带目标数据（连接名/kind/库/授权模式）与实际参数（statement 中 ? 占位符的值）
						await runGuarded(
							(challengeId) => api("execute", { method: "POST", body: { projectPath, connId, statement: op.statement, params: op.params, database: op.database, challengeId } }),
							(info) => askConfirm(Object.assign({}, info, {
								target: { conn: connName || connId, kind: kind || "", db: dbRef || "", mode: grantMode || "" },
								params: op.params,
							})),
						);
					}
					setSel(null);
					if (onSaved) onSaved();
				} catch (e) {
					// 取消确认（e.cancelled）不算失败：底栏保持打开供重试
					if (!e.cancelled) setCellErr(t("error") + ": " + String(e && e.message ? e.message : e));
				} finally {
					setBusy(false);
				}
			}

			// 切表/翻页联动：预览数据引用变化即收起底栏，避免行号错位指向旧行
			React.useEffect(() => { setSel(null); }, [preview]);

			const shown = sel ? (sel.cell === null ? "NULL" : String(sel.cell)) : null;
			const selReason = sel ? cellReason(sel.colName, shown) : null;
			// 截断/BLOB 独立提示：命中即补显，若已作为只读原因展示过则不再重复
			const truncHint = !sel ? null : isTruncatedCell(shown) ? "truncatedNoEdit" : isBlobCell(shown) ? "blobNoEdit" : null;
			// 行引用入口（@ 在名前，与树行/面包屑/列头 @ 同序）：点开任一单元格后的详情栏挂当前行 @
			const rowConds = sel && props.onMentionRow ? rowMentionConds(sel.rowIdx) : null;
			return React.createElement(
				"div",
				{ className: "dbt-browse-root", style: { display: "flex", flexDirection: "column", flex: 1, minHeight: 0 } },
				// 顶层只读提示：授权为 ro 时整格只读，单元格仍可点开底栏查看完整值；10px 分区 gap
				!editable ? React.createElement("div", { className: "dbt-readhint", style: { marginBottom: 10 } }, t("readOnlyRo")) : null,
				// 预览表格区（flex:1 撑满剩余空间；底部详情栏在表格之后、面板流内）
				React.createElement(
					"div",
					{ style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } },
					React.createElement(
						"div",
						{ className: "dbt-browse-tablewrap" },
						React.createElement(
							"table",
							{ className: "dbt-table" },
							React.createElement(
								"thead",
								null,
								React.createElement("tr", null, (preview.columns || []).map((c, i) => React.createElement("th", { key: i,
									// 字段引用（数据浏览主手势）：双击列头把该字段以 @col: 记号插入会话输入框
									onDoubleClick: props.onMentionColumn ? () => props.onMentionColumn(c) : undefined,
									title: props.onMentionColumn ? t("mentionColDblHint") + "：" + c : undefined,
								},
									// 列头 @ 按钮（辅手势，常显）：与双击等效，均为插入该字段引用；@ 在列名前（与对话内 chip 同序）
									props.onMentionColumn ? React.createElement("span", { className: "dbt-rowactions" },
										React.createElement("button", {
											className: "dbt-mention-btn", type: "button",
											title: t("mentionColHint"), "aria-label": t("mentionColHint") + "：" + c,
											onClick: (e) => { e.stopPropagation(); props.onMentionColumn(c); },
											onKeyDown: (e) => e.stopPropagation(),
										}, "@")) : null,
									c,
									// 列头漏斗（Navicat 式快速按列筛选）：点按追加该字段条件行并展开筛选窗格；已生效条件列高亮
									props.onValuesMenu ? React.createElement("button", {
										className: "dbt-colfilter" + ((props.filterCols || []).indexOf(c) >= 0 ? " active" : ""),
										type: "button",
										title: t("filterValuesOpen") + " · " + c,
										"aria-label": t("filterValuesOpen") + " · " + c,
										onClick: () => props.onValuesMenu(c),
									}, "▽") : null,
									props.onFilterColumn ? React.createElement("button", {
										className: "dbt-colfilter",
										type: "button",
										title: t("cellFilterAdd") + " · " + c,
										"aria-label": t("cellFilterAdd") + " · " + c,
										onClick: () => props.onFilterColumn(c),
									}, "≡") : null,
								))),
							),
							React.createElement(
								"tbody",
								null,
								(preview.rows || []).map((row, i) =>
									// 行级键盘可达：Tab 聚焦行、Enter 打开该行首格详情（与单击同走 toggleCell，同格再按收起）；
									// 焦点在行内 button 上时 Enter 已由 button 处理，target!==currentTarget 直接放行防双重触发
									React.createElement("tr", {
										key: i, tabIndex: 0,
										onKeyDown: (e) => {
											if (e.key !== "Enter" || e.target !== e.currentTarget || !(preview.columns || []).length) return;
											toggleCell(i, preview.columns[0], row[0]);
										},
										...focusRingProps(true), // 行容器：忽略子元素聚焦冒泡，仅行自身键盘聚焦描边
									},
										(preview.columns || []).map((colName, j) =>
											React.createElement("td", { key: j, title: row[j] === null ? "NULL" : String(row[j]) },
												React.createElement("button", {
													className: "dbt-cellbtn", type: "button",
													onClick: () => toggleCell(i, colName, row[j]),
												}, row[j] === null ? React.createElement("span", { className: "dbt-nullchip" }, "NULL") : String(row[j])))))),
							),
						),
					),
				),
				// 分页条（BrowsePane 传入）在详情栏之上，详情栏钉在面板最底部；
				// 包裹层 flex:none 承接钉底语义并补 10px 分区 gap（footer 自身无 margin，与底栏 10px 节奏对齐）
				props.children ? React.createElement("div", { style: { flex: "none", marginTop: 10 } }, props.children) : null,
				// 底部详情栏（Navicat/检查器式）：预览表格下方一栏，textarea 直接可编辑，点保存写回
				sel ? React.createElement(
					"div",
					{ className: "dbt-celldetail" },
					// 标题行：完整值 · 列名；行 @ 入口在名前（引用该行）；null 单元格带 NULL 芯片；只读原因随之展示
					React.createElement(
						// 标题行 flex + 8px 控件 gap：值/列名、NULL 芯片、只读原因不再挤作一团；长列名 wrap 兜底
						"div",
						{ style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } },
						rowConds ? React.createElement("span", { className: "dbt-rowactions" },
							React.createElement("button", {
								className: "dbt-mention-btn", type: "button",
								title: t("mentionRowHint"), "aria-label": t("mentionRowHint") + "：" + tableName,
								onClick: () => props.onMentionRow(rowConds),
							}, "@")) : null,
						React.createElement("strong", null, t("cellValue") + " · " + sel.colName),
						sel.cell === null ? React.createElement("span", { className: "dbt-nullchip" }, "NULL") : null,
						selReason ? React.createElement("span", { className: "dbt-readhint" }, t(selReason)) : null,
					),
					// 完整值编辑区：textarea 恒为编辑形态，不可编辑时只读
					React.createElement("textarea", {
						className: "dbt-celldetail-input",
						value: text,
						readOnly: selReason !== null,
						onChange: (e) => setText(e.target.value),
					}),
					sel.cell === null ? React.createElement(
						"label",
						// 不用 .dbt-row：全局 input flex:1 会把 checkbox 拉伸占满、标签被推到远端（视觉审查命中）
						{ style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "nowrap", width: "fit-content" } },
						React.createElement("input", { type: "checkbox", checked: editNull, onChange: (e) => setEditNull(e.target.checked) }),
						t("setNull"),
					) : null,
					truncHint && truncHint !== selReason ? React.createElement("span", { className: "dbt-readhint" }, t(truncHint)) : null,
					cellErr ? React.createElement("span", { className: "dbt-err" }, cellErr) : null,
					React.createElement(
						"div",
						{ className: "dbt-row" },
						// 复制反馈三态附语义色（DESIGN.md：绿=成功、红=错误），静态内联色值走 --dbt-* token + 回退
						React.createElement("button", {
							className: "dbt-btn", onClick: copyCell,
							style: copied === "ok" ? { color: "var(--dbt-success,#30d158)" } : copied === "fail" ? { color: "var(--dbt-danger,#ff453a)" } : undefined,
						}, copied === "ok" ? t("copied") : copied === "fail" ? t("copyFailed") : t("copyBtn")),
						selReason === null ? React.createElement("button", { className: "dbt-btn primary", disabled: busy, onClick: saveCell }, busy ? t("cellSaving") : t("save")) : null,
						React.createElement("button", { className: "dbt-btn", onClick: () => setSel(null) }, t("close")),
					),
				) : null,
			);
		}

		// Navicat 式浏览面板（内嵌侧边栏）：上半对象树选库-表，下半结构/数据预览，点表即看，不再弹窗
		function BrowsePane(props) {
			const { conns, projectPath, grants, askConfirm, active, sessionId, ctx } = props;
			// active：所属 tab 是否激活（Panel 常驻挂载后传入）；首次激活才展开树并拉取，隐藏不发请求
			// grants（editable 判定）与 askConfirm（单元格写回确认）下传 PreviewGrid
			const [sel, setSel] = React.useState(null); // 面板内当前选中（null=未选表，内容区显示引导空态）
			const [view, setView] = React.useState("structure"); // structure | preview（纯视图切换，不影响数据加载）
			const [schema, setSchema] = React.useState([]);
			const [preview, setPreview] = React.useState(null); // QueryResult
			const [page, setPage] = React.useState(1);
			const [total, setTotal] = React.useState(null); // 全量行数（表格总行数或筛选匹配行数；null=未知 → 无总页数模式）
			const [jumpInput, setJumpInput] = React.useState(""); // 页码跳转输入值（提交前，""=跟随当前页）
			const [busy, setBusy] = React.useState("");
			const [loadErr, setLoadErr] = React.useState(""); // 内容区加载失败（就地显示 + 重试）
			// 字段筛选（Navicat「Filter & Sort」对齐）：draft=窗格编辑中；applied=已提交生效。
			// 内容查找统一走逐字段筛选（列头漏斗 / 筛选窗格），不再提供跨列搜索框。
			const [filters, setFilters] = React.useState([]); // 草稿条件行 [{column, op, value, value2?}]
			const [appliedFilters, setAppliedFilters] = React.useState([]); // 已提交条件
			const [filterLogic, setFilterLogic] = React.useState("and"); // 草稿条件间逻辑 and|or
			const [appliedLogic, setAppliedLogic] = React.useState("and"); // 已提交逻辑（logics 缺省回退）
			const [appliedLogics, setAppliedLogics] = React.useState([]); // 已提交逐行连接符
			const [filtersOpen, setFiltersOpen] = React.useState(false); // 筛选窗格展开
			// 列头值清单弹层（Navicat 列头漏斗同款）：col=列名，vals=null 时拉取中，非 null 为去重值数组；picked=勾选值集合
			const [valuesMenu, setValuesMenu] = React.useState(null); // { col, vals, picked, busy, err } | null
			// 多表页签（Navicat 式：打开的每个表各留自己的筛选与分页）：openTabs 只存身份，
			// 各页签的筛选/页码/已拉数据快照放 snapRef（切走暂存、切回原样恢复，不重拉不丢筛选）
			const [openTabs, setOpenTabs] = React.useState([]); // [{key, sel}]
			// 请求守卫与落地路由（筛选按表独立生效的关键）：seqByTab 按页签记各自请求序号（同表乱序/被
			// 更新请求取代的旧响应丢弃，互不影响别的表）；selKeyRef 记内容区当前归属页签——响应落地时
			// 仍归属当前页签 → 进内容区；已切到别的表 → 并入该表快照（切回原样恢复，不重拉不丢筛选结果）。
			// 旧实现是全局序号：切表/重点行即作废在途响应，慢查询（如达梦 LOB 表）下切走再切回，
			// 恢复的是筛选生效前的旧数据——「筛选 · N」亮着而数据未筛，看起来就是筛选没按表生效
			const seqByTab = React.useRef({}); // 页签 key → 该表最近一次请求序号
			const selKeyRef = React.useRef(""); // 内容区当前归属页签 key（每轮渲染后同步，见下）
			const snapRef = React.useRef({}); // key → {page,total,schema,preview,filters,appliedFilters,filterLogic,appliedLogic,appliedLogics,filtersOpen,err}
			const loadedKeyRef = React.useRef(""); // 当前内容区数据归属的页签 key（仅归属一致时才写快照，防止串页）
			React.useLayoutEffect(() => { selKeyRef.current = sel ? tabKeyOf(sel) : ""; });
			// @引用反馈（降级路径专用）：成功插入时输入框立即可见，无需额外提示
			const [mentionNote, setMentionNote] = React.useState("");
			const mentionTimer = React.useRef(null);
			function showMentionNote(text) {
				setMentionNote(text);
				if (mentionTimer.current) window.clearTimeout(mentionTimer.current);
				mentionTimer.current = window.setTimeout(() => setMentionNote(""), 4000);
			}
			// 把 @database: / @db: / @col: 记号送入会话输入框；宿主链路缺失或输入框提交中拒插时退化为
			// 剪贴板复制，复制也失败（如非安全上下文）就地展示记号原文
			function mentionToChat(token) {
				if (!ctx) return;
				if (insertDbMention(ctx, sessionId, token) === "inserted") return;
				if (navigator.clipboard && navigator.clipboard.writeText) {
					navigator.clipboard.writeText(token).then(
						() => showMentionNote(t("mentionCopied")),
						() => showMentionNote(token),
					);
				} else showMentionNote(token);
			}
			// 面包屑「@添加到对话」：当前表以 @db: 记号插入
			function mentionSelToChat() {
				if (!sel) return;
				mentionToChat(buildDbMention(sel.connId, sel.db, sel.schemaName, sel.table.name));
			}
			// 面包屑库段「@」：当前库以 @database: 记号插入（模式不进库记号——库引用只到库粒度）
			function mentionDbSelToChat() {
				if (!sel) return;
				mentionToChat(buildDatabaseMention(sel.connId, sel.db));
			}
			// 结构页字段行「@」：该列以 @col: 记号插入
			function mentionColumnToChat(column) {
				if (!sel) return;
				mentionToChat(buildDbColMention(sel.connId, sel.db, sel.schemaName, sel.table.name, column));
			}

			// 权限过滤（单一事实源）：数据浏览只呈现本项目已授权的连接。
			// 服务端对未授权连接一律拒绝（manager.authorize），若仍在树里展示，用户点开每个库/表都只会
			// 拿到一串拒绝错误 —— 属于「看得见但点不动」的死链，故在入口处直接隐藏，并给出隐藏计数与授权入口。
			const grantedConns = React.useMemo(() => {
				const ids = new Set((grants || []).map((g) => g && g.connId));
				return (conns || []).filter((c) => c && ids.has(c.id));
			}, [conns, grants]);
			const hiddenGranted = (conns || []).length - grantedConns.length;
			// 筛选开关并入面包屑行右侧（零新增高度）：不设独立工具条，任何状态下都不新增横条遮挡数据
			const crumbConn = sel ? (grantedConns.find((c) => c.id === sel.connId) || conns.find((c) => c.id === sel.connId)) : null;
			const filterToggle = crumbConn && crumbConn.kind !== "redis" && view === "preview" && !loadErr ? React.createElement("button", {
				className: "dbt-btn" + (appliedFilters.length > 0 ? " primary" : ""),
				style: { marginLeft: hiddenGranted > 0 ? "8px" : "auto", flex: "none" },
				title: t("filterTitle") + (appliedFilters.length > 0 ? " · " + appliedFilters.length : ""),
				disabled: busy === "open",
				onClick: () => {
					const opening = !filtersOpen;
					setFiltersOpen(opening);
					if (opening && filters.length === 0) {
						// 展开时带回当前条件：优先已提交条件（Navicat 语义：窗格展示生效条件），否则补一空行便于直接输入
						if (appliedFilters.length > 0) {
							setFilters(appliedFilters.map((f) => ({ ...f, logic: filterLogic, enabled: true }))); setFilterLogic(appliedLogic);
						} else setFilters([{ column: (schema[0] || {}).name || "", op: "contains", value: "", logic: filterLogic, enabled: true }]);
					}
				},
			}, "▽ " + t("filterTitle") + (appliedFilters.length > 0 ? " · " + appliedFilters.length : "")) : null;
			// 面包屑用的连接显示名（拿不到就回落 id，不编造）
			const connNameOf = (connId) => {
				const c = (conns || []).find((x) => x.id === connId);
				return c ? (c.name || c.id) : connId;
			};
			// 项目切换/授权变更后：不在已授权集合内的页签整页关闭并丢弃快照（重开无越权残留），
			// 当前选中若在被关之列则回到引导空态。顺带清 loadedKeyRef：本提交随后的快照写入不得复活已删快照
			React.useEffect(() => {
				const alive = openTabs.filter((t) => grantedConns.some((c) => c.id === t.sel.connId));
				if (alive.length === openTabs.length) return;
				const aliveKeys = new Set(alive.map((t) => t.key));
				for (const t of openTabs) if (!aliveKeys.has(t.key)) delete snapRef.current[t.key];
				if (sel && !aliveKeys.has(tabKeyOf(sel))) { loadedKeyRef.current = ""; setSel(null); }
				setOpenTabs(alive);
			}, [grantedConns, openTabs, sel]); // eslint-disable-line

			// 请求序号守卫（按页签各自记序，见 seqByTab 注释）：快速翻页/重开/改筛选时同表旧响应晚到被丢弃；
			// 别的表的响应互不影响。opts.filters = { list, logic, logics } 已提交字段筛选（Navicat 式逐字段条件）；
			// opts.withTotal 仅在明确给值时生效（翻页沿用已存 total 省一次 COUNT；缺省且未给
			// filters = 新表加载 → 拉计数）。
			const openTable = React.useCallback((s, pg, opts) => {
				if (!s || !projectPath) return;
				const key = tabKeyOf(s);
				const o = opts || {};
				const fl = o.filters && Array.isArray(o.filters.list) && o.filters.list.length > 0 ? o.filters : null;
				const withTotal = o.withTotal !== undefined ? !!o.withTotal : !fl;
				// PG 系跨库：database 传 "库名.schema"；其它库传库名
				const dbRef = s.schemaName ? s.db + "." + s.schemaName : s.db;
				const seq = (seqByTab.current[key] || 0) + 1;
				seqByTab.current[key] = seq;
				setBusy("open"); setLoadErr("");
				Promise.all([
					api("schema" + qs({ project: projectPath, connId: s.connId, database: dbRef, table: s.table.name })),
					api("preview" + qs({ project: projectPath, connId: s.connId, database: dbRef, table: s.table.name, limit: PAGE_SIZE, offset: ((pg || 1) - 1) * PAGE_SIZE, filters: fl ? JSON.stringify(fl.list) : undefined, logic: fl ? fl.logic : undefined, logics: fl && fl.logics && fl.logics.length ? JSON.stringify(fl.logics) : undefined, total: withTotal ? 1 : undefined })),
				])
					.then(([sch, prev]) => {
						if (seq !== seqByTab.current[key]) return; // 该表旧请求晚到，丢弃
						const totalOut = withTotal ? (prev && prev.total != null ? prev.total : null) : undefined; // undefined=不动计数（翻页沿用已存 total）
						if (selKeyRef.current !== key) {
							// 已切到别的表：结果并入该表快照（切回原样恢复），不抢当前内容区
							const snap = snapRef.current[key];
							if (snap) snapRef.current[key] = Object.assign({}, snap, { page: pg || 1, schema: sch || [], preview: prev, err: null }, totalOut !== undefined ? { total: totalOut } : null);
							return;
						}
						loadedKeyRef.current = key; // 数据归属就位：此后渲染才允许写快照
						setSchema(sch || []); setPreview(prev); setPage(pg || 1);
						if (totalOut !== undefined) setTotal(totalOut); // 适配器无 countRows（如 redis）保持 null
					})
					// 面板内错误就地显示（不走面板顶部错误区）；已切走的表失败记入其快照（切回可见可重试）
					.catch((e) => {
						if (seq !== seqByTab.current[key]) return;
						const msg = String(e && e.message ? e.message : e);
						if (selKeyRef.current !== key) { const snap = snapRef.current[key]; if (snap) snapRef.current[key] = Object.assign({}, snap, { err: msg }); return; }
						setLoadErr(msg);
					})
					// busy 只在归属页签未变且请求未被取代时复位：不吹灭后继请求的加载态
					.finally(() => { if (selKeyRef.current === key && seq === seqByTab.current[key]) setBusy(""); });
			}, [projectPath]);
			// 页签身份键：连接/库[.模式]/表（同键复用同一页签，不重复开）
			function tabKeyOf(s) {
				return s ? s.connId + "/" + s.db + (s.schemaName ? "." + s.schemaName : "") + "/" + s.table.name : "";
			}
			// 树内点表 = 开（或激活）页签：已打开的同键表直接激活，其筛选/页码原样恢复
			const openTableTab = (s) => {
				const key = tabKeyOf(s);
				setOpenTabs((ts) => (ts.some((t) => t.key === key) ? ts : ts.concat([{ key, sel: s }])));
				setSel(s);
			};
			// 关闭页签：丢弃该表快照（重开即全新视图）；关的是当前页签则激活右邻（末位则左移）。
			// 关当前页签时一并清 loadedKeyRef：同批次渲染的快照写入不得复活已删快照
			const closeTab = (key) => {
				delete snapRef.current[key];
				const idx = openTabs.findIndex((t) => t.key === key);
				if (idx < 0) return;
				const rest = openTabs.filter((t) => t.key !== key);
				setOpenTabs(rest);
				if (sel && tabKeyOf(sel) === key) { loadedKeyRef.current = ""; setSel(rest.length ? rest[Math.min(idx, rest.length - 1)].sel : null); }
			};
			// 每次渲染把当前内容区状态暂存为当前页签快照（仅当数据确属该页签时写，见 loadedKeyRef）
			React.useEffect(() => {
				const key = tabKeyOf(sel);
				if (sel && loadedKeyRef.current === key) {
					snapRef.current[key] = { page, total, schema, preview, filters, appliedFilters, filterLogic, appliedLogic, appliedLogics, filtersOpen, err: loadErr };
				}
			});
			React.useEffect(() => {
				const snap = sel ? snapRef.current[tabKeyOf(sel)] : null;
				if (snap) {
					// 切回已打开页签：恢复快照（筛选/页码/已拉数据原样），不重拉 —— 未主动清除的筛选持续生效。
					// 该表若有在途请求（响应按页签落地，见 openTable），落地后仍会写回内容区/快照，不作废
					loadedKeyRef.current = tabKeyOf(sel);
					setBusy(""); setLoadErr(snap.err || "");
					setSchema(snap.schema || []); setPreview(snap.preview || null);
					setPage(snap.page || 1); setTotal(snap.total === undefined ? null : snap.total);
					setFilters(snap.filters || []); setAppliedFilters(snap.appliedFilters || []);
					setFilterLogic(snap.filterLogic || "and"); setAppliedLogic(snap.appliedLogic || "and");
					setAppliedLogics(snap.appliedLogics || []);
					setFiltersOpen(!!snap.filtersOpen);
					setJumpInput("");
					return;
				}
				// 新表/重开：筛选草稿与生效条件一并复位（筛选只对当前表有语义）
				setFilters([]); setAppliedFilters([]); setAppliedLogics([]); setFilterLogic("and"); setAppliedLogic("and"); setFiltersOpen(false);
				if (sel) openTable(sel, 1);
				else { setJumpInput(""); setTotal(null); setSchema([]); setPreview(null); loadedKeyRef.current = ""; } // 取消选中（切项目/授权收窄）同步清空内容区状态
			}, [sel]); // eslint-disable-line
			React.useEffect(() => { setJumpInput(""); }, [page]); // 翻页后跳转输入回到「跟随当前页」

			// 字段筛选（Navicat「Filter & Sort」式窗格）：草稿行编辑 / 应用 / 清除。
			// 应用内容查找统一走逐字段筛选（列头漏斗 / 筛选窗格），不再提供跨列搜索框。
			// 行复选框未勾选的条件不参与提交（Navicat 构建器启停语义）；全部取消勾选 = 清除筛选。
			const applyFilters = () => {
				if (!sel || !sel.connId) return;
				const rows = filters.filter((f) => f && f.enabled !== false);
				if (rows.length === 0) { clearFilters(); return; }
				const list = rows.map(({ column, op, value, value2 }) => ({ column, op, value, value2 }));
				const logics = rows.slice(0, -1).map((r) => (r.logic === "or" ? "or" : "and"));
				setAppliedFilters(list); setAppliedLogic(filterLogic); setAppliedLogics(logics);
				// 应用后收起窗格并清空草稿：数据区回到最大可视（生效条件数在「筛选 · N」按钮与列头漏斗高亮上体现；再点开自动带回已提交条件）
				setFilters([]); setFiltersOpen(false);
				openTable(sel, 1, { filters: { list, logic: filterLogic, logics }, withTotal: true });
			};
			const clearFilters = () => {
				const had = appliedFilters.length > 0;
				setFilters([]); setAppliedFilters([]); setAppliedLogics([]); setFiltersOpen(false);
				if (had) openTable(sel, 1); // 有生效条件才重拉（复位为全量视图并恢复表格总行数）
			};
			const addFilterFor = (col) => {
				setFiltersOpen(true);
				setFilters((prev) => (prev.some((f) => f && f.column === col) ? prev : prev.concat([{ column: col, op: "contains", value: "", logic: filterLogic, enabled: true }])));
			};
			const updateFilterRow = (i, patch) => setFilters((prev) => prev.map((f, k) => (k === i ? { ...f, ...patch } : f)));
			const removeFilterRow = (i) => setFilters((prev) => prev.filter((_, k) => k !== i));
			// 列头值清单（Navicat「该字段值勾选筛选」）：fetch 该列去重值（LIMIT 上限 200 防大表全扫展示）
			const openValuesMenu = (col) => {
				if (!sel || !sel.connId) return;
				setValuesMenu({ col, vals: null, picked: new Set(), busy: true, err: "" });
				const dbRef = sel.schemaName ? sel.db + "." + sel.schemaName : sel.db;
				api("query", { method: "POST", body: { projectPath, connId: sel.connId, sql: "SELECT " + col + " AS v, COUNT(*) AS n FROM " + dbRef + "." + sel.table.name + " GROUP BY " + col + " ORDER BY COUNT(*) DESC LIMIT 200", database: dbRef } })
					.then((rows) => {
						const vals = (rows.rows || []).map((r) => (r[0] === null ? null : String(r[0])));
						setValuesMenu((prev) => (prev && prev.col === col ? { ...prev, vals, busy: false } : prev));
					})
					.catch((e) => setValuesMenu((prev) => (prev && prev.col === col ? { ...prev, busy: false, err: String(e && e.message ? e.message : e) } : prev)));
			};
			// 勾选 → in 条件（对应勾选值集合）；单值也用 in（与 Navicat 多选语义一致）
			const applyPickedValues = () => {
				if (!valuesMenu || valuesMenu.picked.size === 0) return;
				const list = [...valuesMenu.picked].map((v) => (v === null ? "" : v));
				const filtersList = [{ column: valuesMenu.col, op: "in", value: list.join(",") }];
				setAppliedFilters(filtersList); setAppliedLogic("and"); setAppliedLogics([]);
				setValuesMenu(null);
				openTable(sel, 1, { filters: { list: filtersList, logic: "and", logics: [] }, withTotal: true });
			};

			// 内容区互斥状态：未选中引导 / 加载骨架 / 错误重试 / 空态 / 表格
			function rightPane() {
				if (!sel && busy !== "open" && !loadErr) {
					// 未选表：显示引导空态（内嵌面板可直接浏览，不强制先选表）；flex:1 撑满内容区使类内居中生效
					return React.createElement("div", { className: "dbt-browse-empty", style: { flex: 1 } }, t("selectTableHint"));
				}
				if (busy === "open") {
					// 表形状骨架：6 行 6 列静态色块（不引入新动画，reduced-motion 天然安全）
					return React.createElement("div", { className: "dbt-browse-skel", role: "status", "aria-busy": "true" },
						[0, 1, 2, 3, 4, 5].map((r) => React.createElement("div", { className: "dbt-browse-skelrow", key: r },
							[0, 1, 2, 3, 4, 5].map((c) => React.createElement("div", { className: "dbt-browse-skelcell", key: c })))));
				}
				if (loadErr) {
					// 错误就地显示 + 重试（内嵌面板保持就地呈现，不走 props.onError）；role=alert 使异步失败被读屏播报（对齐 Panel 顶层 aria-live）
					return React.createElement("div", { className: "dbt-browse-errorbox", role: "alert" },
						React.createElement("div", { className: "dbt-err" }, t("error") + ": " + loadErr),
						React.createElement("button", { className: "dbt-btn", onClick: () => openTable(sel, 1) }, t("retry")));
				}
				if (view === "structure") {
					if (!schema.length) return React.createElement("div", { className: "dbt-browse-empty", style: { flex: 1 } }, t("emptyStructure"));
					// 字段引用两种手势：①双击字段行（主手势，用户指定）；②字段名前的常显紧凑 @ 按钮（辅）。
					// 两者都把该字段以 @col: 记号送入会话输入框；@ 在字段名前（与对话内 @表.列 chip 同序）
					return resultTable(
						[t("column"), t("dataType"), t("nullable"), t("keyCol"), t("defaultVal"), t("comment")],
						schema.map((col) => [
							React.createElement("span", { key: "n" },
								React.createElement("span", { className: "dbt-rowactions" },
									React.createElement("button", {
										className: "dbt-mention-btn",
										title: t("mentionColHint"), "aria-label": t("mentionColHint") + "：" + col.name,
										onClick: () => mentionColumnToChat(col.name),
									}, "@")),
								col.name),
							col.dataType, col.nullable ? "YES" : "NO", col.key || "", col.default === null || col.default === undefined ? "" : String(col.default), col.comment || "",
						]),
						undefined, "dbt-browse-tablewrap",
						// 双击字段行任意处 → 插入该字段引用（结构页主手势）
						(i) => ({ onDoubleClick: () => mentionColumnToChat(schema[i].name), title: t("mentionColDblHint") }));
				}
				if (!preview || !preview.rows || preview.rows.length === 0) {
					// 筛选激活且零匹配：明示「无匹配」并就地给清除入口（否则分页条不渲染，无法退出）
					if (appliedFilters.length > 0) {
						return React.createElement("div", { className: "dbt-browse-empty", style: { flex: 1 } },
							React.createElement("div", null, t("searchNoMatch")),
							React.createElement("button", { className: "dbt-btn", onClick: () => {
								setFilters([]); setAppliedFilters([]); setFiltersOpen(false);
								openTable(sel, 1);
							} }, t("cellSearchClear")));
					}
					return React.createElement("div", { className: "dbt-browse-empty", style: { flex: 1 } }, t("emptyData"));
				}
				// Navicat 式单元格网格：kind/可编辑性由当前连接与授权决定（rw=可编辑），保存后重拉当前页
				const conn = grantedConns.find((c) => c.id === sel.connId) || conns.find((c) => c.id === sel.connId);
				const grant = (grants || []).find((g) => g.connId === sel.connId);
				// 字段筛选能力面：redis 为 KV 型（服务端无行级筛选语义），不显示筛选入口；其余库已实现 filterRows
				// 翻页沿用已提交筛选条件
				// 锁内表（数据锁：日期筛选/随机抽样/部分数据行级上限 cap）：抽样表禁用字段筛选；
				// 锁内连接所有表禁用翻页与总数（服务端拒 offset>0、不回 total）
				const locked = sel && sel.table ? sel.table.locked : undefined;
				const supportsFilters = !!conn && conn.kind !== "redis" && locked !== "sample";
				const activeFilters = appliedFilters.length > 0 ? { list: appliedFilters, logic: appliedLogic, logics: appliedLogics } : null;
				const pageOpts = () => (activeFilters ? { filters: activeFilters } : { withTotal: false });
				const hasTotal = total != null && total >= 0;
				const lastPage = hasTotal ? lastPageOf(total, PAGE_SIZE) : null;
				const jumpCommit = () => {
					const raw = jumpInput.trim();
					setJumpInput("");
					if (!raw) return;
					openTable(sel, clampJumpPage(raw, lastPage), pageOpts());
				};
				// 分页条作为 children 传入：渲染顺序 表格 → 分页 → 详情栏（详情栏钉在面板最底部）。
				// 有 total（SQL 系/mongo）：首页/末页/页码快跳/总数；无 total（redis 等 KV 型）：仅翻页。
				// 底部记录导航条（Navicat Record Bar 同构）：图标按钮 |◀ ◀ ▶ ▶| + 页码快跳 + 记录总数右对齐
				const footer = sel && view === "preview" && !loadErr ? React.createElement(
					"div",
					{ className: "dbt-browse-footer" },
					locked ? React.createElement(
						// 锁内表：无翻页（服务端拒 offset>0），徽标 + 说明占位导航条
						"span",
						{ className: "dbt-muted", "aria-live": "polite" },
						t(locked === "date" ? "lockedDateBadge" : locked === "sample" ? "lockedSampleBadge" : "lockedBadge") + " · " + t("lockedPagerHint"),
					) : React.createElement(
						React.Fragment,
						null,
						hasTotal ? React.createElement("button", { className: "dbt-btn", title: t("firstPage"), "aria-label": t("firstPage"), disabled: page <= 1 || busy === "open", onClick: () => openTable(sel, 1, pageOpts()) }, "|◀") : null,
						React.createElement("button", { className: "dbt-btn", title: t("prevPage"), "aria-label": t("prevPage"), disabled: page <= 1 || busy === "open", onClick: () => openTable(sel, page - 1, pageOpts()) }, "◀"),
					),
					hasTotal && !locked ? React.createElement(
						// 页码快跳：受控输入 + 回车提交（钳制到 [1, lastPage]）；失焦还原为跟随当前页
						"span",
						{ className: "dbt-muted", style: { display: "inline-flex", alignItems: "center", gap: 6 } },
						t("jumpPrefix"),
						React.createElement("input", {
							className: "dbt-browse-jump",
							type: "number",
							min: 1,
							max: lastPage,
							value: jumpInput !== "" ? jumpInput : String(page),
							"aria-label": t("pageJumpAria"),
							disabled: busy === "open",
							onChange: (e) => setJumpInput(e.target.value),
							onKeyDown: (e) => { if (e.key === "Enter") jumpCommit(); },
							onBlur: () => setJumpInput(""),
						}),
						t("jumpSuffix", { last: lastPage }),
					) : React.createElement("span", { className: "dbt-muted" }, locked ? null : t("pageInfo", { page })),
					locked ? null : React.createElement("button", {
						className: "dbt-btn",
						title: t("nextPage"),
						"aria-label": t("nextPage"),
						disabled: (hasTotal ? page >= lastPage : (preview && preview.truncated) === false) || busy === "open",
						onClick: () => openTable(sel, page + 1, pageOpts()),
					}, "▶"),
					hasTotal && !locked ? React.createElement("button", { className: "dbt-btn", title: t("lastPage"), "aria-label": t("lastPage"), disabled: page >= lastPage || busy === "open", onClick: () => openTable(sel, lastPage, pageOpts()) }, "▶|") : null,
					React.createElement("span", { className: "dbt-muted" }, hasTotal && !locked ? (appliedFilters.length > 0 ? t("pageMatch", { n: total }) : t("pageTotal", { n: total })) : null),
					React.createElement("span", { style: { flex: 1 } }),
					preview && preview.truncated ? React.createElement("span", { className: "dbt-muted" }, t("previewTruncated")) : null,
				) : null;
				// 字段筛选窗格（Navicat「Filter & Sort」构建器布局）：工具条（添加条件/应用/清除）
				// + 条件行「复选框 / 字段 / 操作符 / 值 / 行间 AND-OR / 删除」，行复选框启停条件，
				// 行间连接符混合时服务端按左结合括号求值
				const filterPane = supportsFilters && (filtersOpen || filters.length > 0) ? React.createElement(
					"div",
					{ className: "dbt-filter-pane", role: "group", "aria-label": t("filterTitle") },
					// 工具条：添加条件 | 应用筛选 / 清除筛选（对齐 Navicat 构建器工具条）
					React.createElement("div", { className: "dbt-filter-row" },
						React.createElement("button", {
							className: "dbt-btn", disabled: busy === "open",
							onClick: () => setFilters(filters.concat([{ column: (schema[0] || {}).name || "", op: "contains", value: "", logic: filterLogic, enabled: true }])),
						}, "＋ " + t("filterAddCondition")),
						React.createElement("span", { style: { flex: 1 } }),
						React.createElement("button", { className: "dbt-btn primary", disabled: busy === "open" || filters.length === 0, onClick: applyFilters }, t("filterApply")),
						React.createElement("button", { className: "dbt-btn", disabled: busy === "open", onClick: clearFilters }, t("filterClear")),
					),
					// 条件行区（限高内部滚动，不挤占数据区）：复选框(启停) / 字段 / 操作符 / 值（between 双值；in 提示逗号分隔）/ 行间 AND-OR / 删除
					React.createElement("div", { className: "dbt-filter-rows" },
					filters.map((f, i) => {
						const colOpts = schema.some((c) => c.name === f.column) ? schema : schema.concat([{ name: f.column }]);
						return React.createElement("div", { className: "dbt-filter-row" + (f.enabled === false ? " dbt-filter-off" : ""), key: i },
							React.createElement("input", {
								type: "checkbox", checked: f.enabled !== false, "aria-label": t("filterRowEnable"),
								onChange: (e) => updateFilterRow(i, { enabled: e.target.checked }),
							}),
							React.createElement("select", { value: f.column, "aria-label": t("column"), onChange: (e) => updateFilterRow(i, { column: e.target.value }) },
								colOpts.map((c) => React.createElement("option", { key: c.name, value: c.name }, c.name)),
							),
							React.createElement("select", { value: f.op, "aria-label": t("filterTitle"), onChange: (e) => updateFilterRow(i, { op: e.target.value }) },
								FILTER_OPS.map((o) => React.createElement("option", { key: o.v, value: o.v }, o.k ? t(o.k) : o.v)),
							),
							!FILTER_VALUELESS.has(f.op) ? React.createElement("input", {
								type: "text", value: f.value || "", placeholder: t("filterValuePlaceholder"),
								"aria-label": t("filterValuePlaceholder"), disabled: busy === "open",
								onChange: (e) => updateFilterRow(i, { value: e.target.value }),
								onKeyDown: (e) => { if (e.key === "Enter") applyFilters(); },
							}) : null,
							FILTER_TWO_VALUES.has(f.op) ? React.createElement("input", {
								type: "text", value: f.value2 || "", placeholder: t("filterValue2Placeholder"),
								"aria-label": t("filterValue2Placeholder"), disabled: busy === "open",
								onChange: (e) => updateFilterRow(i, { value2: e.target.value }),
								onKeyDown: (e) => { if (e.key === "Enter") applyFilters(); },
							}) : null,
							f.op === "in" || f.op === "not_in" ? React.createElement("span", { className: "dbt-muted" }, t("filterInHint")) : null,
							// 行间连接符：连接本行与下一行（末行无连接对象，不渲染）——Navicat 构建器行尾逻辑下拉
							i < filters.length - 1 ? React.createElement("select", {
								className: "dbt-filter-logic", value: f.logic === "or" ? "or" : "and",
								"aria-label": t("filterLogicAria"), onChange: (e) => updateFilterRow(i, { logic: e.target.value }),
							},
								React.createElement("option", { value: "and" }, t("filterLogicAnd")),
								React.createElement("option", { value: "or" }, t("filterLogicOr")),
							) : null,
							React.createElement("button", { className: "dbt-btn", onClick: () => removeFilterRow(i), "aria-label": t("close") }, "×"),
						);
					}),
					),
				) : null;
				return React.createElement(
					"div",
					{ style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 8 } },
					filterPane,
					React.createElement(PreviewGrid, {
						preview, schema,
						kind: conn ? conn.kind : undefined,
						editable: !!grant && grant.mode === "rw",
						tableType: sel.table.type,
						tableName: sel.table.name,
						dbRef: sel.schemaName ? sel.db + "." + sel.schemaName : sel.db,
						schemaName: sel.schemaName || null,
						connId: sel.connId, projectPath,
						connName: conn ? (conn.name || sel.connId) : sel.connId,
						grantMode: grant ? grant.mode : "",
						onSaved: () => openTable(sel, page, pageOpts()),
						askConfirm,
						// 表头筛选入口：列头漏斗按钮（Navicat 式快速按列筛选），已生效列高亮
						onFilterColumn: supportsFilters ? addFilterFor : undefined,
					onValuesMenu: supportsFilters ? openValuesMenu : undefined,
						filterCols: appliedFilters.map((f) => f.column),
						// 字段引用（数据浏览主手势）：双击列头 = 插入该字段 @col: 引用；列头另有悬停 @ 按钮
						onMentionColumn: (colName) => mentionToChat(buildDbColMention(sel.connId, sel.db, sel.schemaName, sel.table.name, colName)),
						// 行引用（点开数据后的行级 @ 入口）：详情栏 @ 把当前行以 @row: 记号插入会话输入框
						onMentionRow: (conds) => mentionToChat(buildRowMention(sel.connId, sel.db, sel.schemaName, sel.table.name, conds)),
					}, footer),
				);
			}

			// 列头值清单弹层（Navicat 列头漏斗同款）：去重值 + 勾选 + 应用；绝对定位盖在内容区上方
			const valuesPane = valuesMenu ? React.createElement(
				"div",
				{ className: "dbt-valuesmenu", role: "dialog", "aria-label": t("filterValuesTitle") + " · " + valuesMenu.col },
				React.createElement("div", { className: "dbt-filter-row" },
					React.createElement("strong", null, t("filterValuesTitle") + " · " + valuesMenu.col),
					React.createElement("span", { style: { flex: 1 } }),
					React.createElement("button", { className: "dbt-btn", onClick: () => setValuesMenu(null) }, t("close")),
				),
				valuesMenu.busy ? React.createElement("div", { className: "dbt-muted" }, t("filterValuesLoading")) : null,
				valuesMenu.err ? React.createElement("div", { className: "dbt-err" }, t("error") + ": " + valuesMenu.err) : null,
				!valuesMenu.busy && valuesMenu.vals ? React.createElement(
					"div",
					{ className: "dbt-valuesmenu-list" },
					valuesMenu.vals.map((v, k) => React.createElement("label", { key: k, style: { display: "flex", alignItems: "center", gap: 6, padding: "2px 0" } },
						React.createElement("input", {
							type: "checkbox",
							checked: valuesMenu.picked.has(v),
							onChange: (e) => setValuesMenu((prev) => {
								if (!prev) return prev;
								const picked = new Set(prev.picked);
								if (e.target.checked) picked.add(v); else picked.delete(v);
								return { ...prev, picked };
							}),
						}),
						v === null ? React.createElement("span", { className: "dbt-nullchip" }, "NULL") : String(v),
					)),
					valuesMenu.vals.length === 0 ? React.createElement("span", { className: "dbt-muted" }, t("emptyData")) : null,
				) : null,
				!valuesMenu.busy && valuesMenu.vals ? React.createElement("div", { className: "dbt-filter-row" },
					React.createElement("button", { className: "dbt-btn primary", disabled: valuesMenu.picked.size === 0, onClick: applyPickedValues }, t("filterApply")),
					React.createElement("span", { className: "dbt-muted" }, t("filterValuesCount", { n: valuesMenu.picked.size })),
				) : null,
			) : null;
			// 内嵌面板纵向布局：撑满面板高度（.dbt-panel 为 height:100% 的 flex column），
			// 分区顺序（自上而下）：对象树壳（含工具条）→ 面包屑 → 结构/数据分段 → 内容区 → 分页 → 单元格详情栏。
			// 树限高 / main flex:1 内滚 / 分页与详情栏依次钉底。
			// 根不再挂 .dbt-view：该类自带 dbt-in 入场动画，会与 Panel browse 容器同类叠加双播（4px+4px 位移），
			// 与 Panel 层「入场动画只在面板首次打开播一次」意图相悖；布局职责（flex column + 10px 分区 gap）内联承担
			return React.createElement(
				"div",
				{ style: { display: "flex", flexDirection: "column", gap: 10, flex: "1 1 auto", minHeight: 0 } },
				// 无任何已授权连接：整块引导替代空树（未授权连接不在此面板出现，见 grantedConns）
				grantedConns.length === 0
					? React.createElement("div", { className: "dbt-browse-empty", style: { flex: 1 } },
						React.createElement("div", null, t("browseNoGrant")),
						props.onGoGrants ? React.createElement("button", { className: "dbt-btn primary", onClick: () => props.onGoGrants() }, t("browseGoGrants")) : null)
					: null,
				// 1) 对象树壳（内部先工具条后树体）：flex:none 固定限高不被压缩（面板过矮时收缩的是主区）
				grantedConns.length === 0 ? null : React.createElement(
					"div",
					{ style: { flex: "none" } },
					React.createElement(BrowseTree, {
						conns: grantedConns, projectPath, sel,
						autoExpand: !!active, // 首次激活才自动展开连接层级（常驻挂载下隐藏不发请求）
						refreshTick: props.refreshTick, // 手动刷新按钮 / 侧边栏切回可见时重拉已展开层
						onSelect: (s) => openTableTab(s), // 树内点表 = 开/激活页签（已打开的表恢复其筛选与页码）
						onMention: mentionToChat, // 树内表行 @：不改变选中，直接把该表引用插入会话输入框
					}),
				),
				// 2) 面包屑：连接 / 库[.模式] / 表，把当前位置从「树内高亮」提升为显式文字。
				// 库与表身份完整（更完整布局）：库段与表名前各挂 @ 引用入口（与树行、对话内引用 chip 同序，
				// @ 在名前），表名旁补类型后缀（视图等，树内同款）与注释（树内同源，超宽省略 + title 全文）
				React.createElement("div", { className: "dbt-browse-crumb" },
					sel ? React.createElement("span", { className: "dbt-crumb-seg", title: connNameOf(sel.connId) }, connNameOf(sel.connId)) : null,
					sel ? React.createElement("span", { className: "dbt-crumb-sep" }, "›") : null,
					// @库引用：把当前库以 @database: 记号送入会话输入框（对话里助手按工具说明直接浏览该库）
					sel ? React.createElement("span", { className: "dbt-rowactions" },
						React.createElement("button", {
							className: "dbt-mention-btn",
							title: t("mentionDbHint"), "aria-label": t("mentionDbHint"),
							onClick: mentionDbSelToChat,
						}, "@")) : null,
					sel ? React.createElement("span", { className: "dbt-crumb-seg", title: sel.schemaName ? sel.db + "." + sel.schemaName : sel.db }, sel.schemaName ? sel.db + "." + sel.schemaName : sel.db) : null,
					sel ? React.createElement("span", { className: "dbt-crumb-sep" }, "›") : null,
					// @表引用：把当前表以 @db: 记号送入会话输入框（对话里助手按工具说明直接读表）
					sel ? React.createElement("span", { className: "dbt-rowactions" },
						React.createElement("button", {
							className: "dbt-mention-btn",
							title: t("mentionHint"), "aria-label": t("mentionHint"),
							onClick: mentionSelToChat,
						}, "@")) : null,
					sel ? React.createElement("strong", { className: "dbt-crumb-seg" }, sel.table.name) : React.createElement("span", null, t("browseCrumbEmpty")),
					sel && sel.table.type && sel.table.type.toLowerCase() !== "table" ? React.createElement("span", { className: "dbt-crumb-type" }, "· " + sel.table.type) : null,
					sel && sel.table.comment ? React.createElement("span", { className: "dbt-crumb-comment", title: sel.table.comment }, sel.table.comment) : null,
					mentionNote ? React.createElement("span", { className: "dbt-muted", style: { flex: "none", maxWidth: 260 }, role: "status" }, mentionNote) : null,
					hiddenGranted > 0 ? React.createElement("span", { className: "dbt-muted", style: { marginLeft: "auto", flex: "none" }, title: t("browseHiddenGrant", { n: hiddenGranted }) }, t("browseHiddenGrant", { n: hiddenGranted })) : null,
					filterToggle,
					valuesPane),
				// 2.5) 已打开表页签条（Navicat 式多表并看）：复用控制台页签样式（dbt-cm-tab*）。
				// 点页签 = 切回该表（筛选/页码原样恢复，不重拉）；× 关闭该页签并丢弃其快照（重开即全新视图）。
				// 页签上以 ▽N 徽标标注该表自己的已提交筛选数——筛选按表独立生效，一眼可辨（切表互不影响）。
				// 未开多表时不渲染（零新增高度）；窄面板页签条横向滚动兜底
				openTabs.length > 0 ? React.createElement(
					"div",
					{ className: "dbt-cm-tabbar", style: { flex: "none" } },
					openTabs.map((tb) => {
						const activeTab = !!sel && tb.key === tabKeyOf(sel);
						const tSel = tb.sel;
						const tabPath = connNameOf(tSel.connId) + " · " + (tSel.schemaName ? tSel.db + "." + tSel.schemaName : tSel.db) + " · " + tSel.table.name;
						const tabApplied = ((snapRef.current[tb.key] || {}).appliedFilters) || [];
						return React.createElement(
							"button",
							{
								key: tb.key, className: "dbt-cm-tab" + (activeTab ? " active" : ""),
								title: tabPath, "aria-selected": activeTab, role: "tab",
								onClick: () => setSel(tSel),
							},
							tSel.table.name,
							tabApplied.length > 0 ? React.createElement("span", {
								className: "dbt-cm-tabfilter", title: t("filterTitle") + " · " + tabApplied.length,
								"aria-label": t("filterTitle") + " · " + tabApplied.length,
							}, "▽" + tabApplied.length) : null,
							React.createElement("span", {
								className: "dbt-cm-tabclose", role: "button", "aria-label": t("closeTab"), tabIndex: 0,
								onClick: (e) => { e.stopPropagation(); closeTab(tb.key); },
							}, "×"),
						);
					}),
				) : null,
				// 3) 结构/数据分段 + 内容区（flex:1 吃满剩余高度）
				grantedConns.length === 0 ? null : React.createElement(
					"div",
					{ className: "dbt-browse-main" },
					// 结构/数据：mini segmented（复用面板同款与 i18n key）
					React.createElement(
						"div",
						{ className: "dbt-browse-tabs" },
						React.createElement(
							"div",
							// role 模式对齐 Panel 全局 tabs（tablist/tab/aria-selected），seg 交互语义一致
							{ className: "dbt-seg", role: "tablist" },
							["structure", "preview"].map((v) =>
								React.createElement("button", { key: v, className: view === v ? "active" : "", role: "tab", "aria-selected": view === v, onClick: () => setView(v) },
									v === "structure" ? t("structure") : t("preview"))),
						),
					),
					// 内容区由 flex 吃满 main 剩余高度（表格外滚），不再用固定 maxHeight 兜底
					React.createElement("div", { className: "dbt-browse-content" }, rightPane()),
				),
			);
		}

		/* ---------------- 结果网格（SQL 控制台查询结果：客户端分页/排序/复制/导出） ---------------- */
		// 单元格 → 数值：number 直接用；非空数字字符串可转；NaN/Infinity/其余 → null（走字符串比较）
		function gridNum(v) {
			if (typeof v === "number") return isFinite(v) ? v : null;
			if (typeof v === "string" && v.trim() !== "") { const n = Number(v); if (isFinite(n)) return n; }
			return null;
		}
		// 排序：dir="none" 或 colIndex<0 原样返回；null/undefined 恒最大（SQL NULL 语义：asc 尾部/desc 头部）；
		// 两值均可转有限数字时按数值比较（防 "9">"10" 字典序），否则字符串比较；相等按原序（稳定）
		function sortRows(rows, colIndex, dir) {
			if (!Array.isArray(rows) || (dir !== "asc" && dir !== "desc")) return rows;
			if (!Number.isInteger(colIndex) || colIndex < 0) return rows;
			const pairs = rows.map((row, i) => ({ row, i }));
			pairs.sort((a, b) => {
				const va = Array.isArray(a.row) ? a.row[colIndex] : undefined;
				const vb = Array.isArray(b.row) ? b.row[colIndex] : undefined;
				let c;
				const na = va === null || va === undefined, nb = vb === null || vb === undefined;
				if (na || nb) c = na && nb ? 0 : na ? 1 : -1;
				else {
					const fa = gridNum(va), fb = gridNum(vb);
					if (fa !== null && fb !== null) c = fa === fb ? 0 : fa < fb ? -1 : 1;
					else { const sa = String(va), sb = String(vb); c = sa < sb ? -1 : sa > sb ? 1 : 0; }
				}
				return c !== 0 ? (dir === "desc" ? -c : c) : a.i - b.i;
			});
			return pairs.map((p) => p.row);
		}
		// 分页切片：page 从 1 起；page≤0/NaN 返回空页（不触发 slice 负索引从尾部计数）
		function slicePage(rows, page, pageSize) {
			if (!Array.isArray(rows) || !(page >= 1)) return [];
			const size = pageSize || PAGE_SIZE;
			const start = (page - 1) * size;
			return rows.slice(start, start + size);
		}
		// 结果网格组件：exportHandlers { toCsv, toJson, download } 由集成层注入，缺省隐藏导出按钮
		function ResultSetGrid(props) {
			const { columns, rows, truncated, elapsedMs, exportHandlers } = props;
			const [sortCol, setSortCol] = React.useState(-1);
			const [dir, setDir] = React.useState("none");
			const [page, setPage] = React.useState(1);
			const [copyState, setCopyState] = React.useState(""); // ""|"ok"|"fail"（复制反馈 1.5s 还原，对齐 PreviewGrid）
			const allRows = rows || [];
			const sorted = sortRows(allRows, sortCol, dir);
			const pageCount = Math.max(1, Math.ceil(allRows.length / PAGE_SIZE));
			const curPage = Math.min(page, pageCount); // 数据重查变短时钳制显示页
			const pageRows = slicePage(sorted, curPage);
			// 表头三态轮换：none→asc→desc→none；换列直接 asc；重排后回第一页
			function toggleSort(i) {
				setPage(1);
				if (sortCol !== i) { setSortCol(i); setDir("asc"); return; }
				setDir(dir === "asc" ? "desc" : dir === "desc" ? "none" : "asc");
			}
			// 单元格点击复制：null 复制空串；反馈样式对齐 PreviewGrid（成功/失败各 1.5s 后还原）
			function copyCell(cell) {
				navigator.clipboard.writeText(cell === null ? "" : String(cell)).then(() => {
					setCopyState("ok");
					window.setTimeout(() => setCopyState(""), 1500);
				}, () => {
					setCopyState("fail");
					window.setTimeout(() => setCopyState(""), 1500);
				});
			}
			function exportAs(ext, pack) {
				if (!exportHandlers) return;
				exportHandlers.download("result." + ext, pack(columns, sorted));
			}
			const arrow = dir === "asc" ? " ↑" : dir === "desc" ? " ↓" : "";
			return React.createElement(
				"div",
				{ className: "dbt-col" },
				allRows.length === 0 ? React.createElement("div", { className: "dbt-browse-empty" }, t("emptyData")) : React.createElement(
					"div",
					{ className: "dbt-tablewrap" },
					React.createElement(
						"table",
						{ className: "dbt-table" },
						React.createElement("thead", null,
							React.createElement("tr", null, (columns || []).map((c, i) =>
								React.createElement("th", { key: i },
									React.createElement("button", { className: "dbt-grid-sort", onClick: () => toggleSort(i), title: String(c) },
										String(c) + (sortCol === i ? arrow : "")))))),
						React.createElement("tbody", null, pageRows.map((row, ri) =>
							React.createElement("tr", { key: ri }, (row || []).map((cell, ci) =>
								React.createElement("td", { key: ci },
									React.createElement("button", {
										className: "dbt-cellbtn",
										title: cell === null ? "NULL" : String(cell),
										onClick: () => copyCell(cell),
									}, cell === null ? React.createElement("span", { className: "dbt-muted" }, "NULL") : String(cell))))))),
					),
				),
				// 状态条 + 导出 + 分页条（复用 BrowsePane footer 模式）
				React.createElement(
					"div",
					{ className: "dbt-browse-footer" },
					React.createElement("span", { className: "dbt-muted" },
						t("rowsResult", { n: allRows.length })
						+ (truncated ? " · " + t("previewTruncated") : "")
						+ (typeof elapsedMs === "number" && isFinite(elapsedMs) ? " · " + fmtMs(elapsedMs) : "")),
					copyState ? React.createElement("span", {
						className: "dbt-muted",
						style: { color: copyState === "ok" ? "var(--dbt-success,#30d158)" : "var(--dbt-danger,#ff453a)" },
					}, copyState === "ok" ? t("copied") : t("copyFailed")) : null,
					React.createElement("span", { style: { flex: 1 } }),
					exportHandlers ? React.createElement("button", { className: "dbt-btn", onClick: () => exportAs("csv", exportHandlers.toCsv) }, "CSV") : null,
					exportHandlers ? React.createElement("button", { className: "dbt-btn", onClick: () => exportAs("json", exportHandlers.toJson) }, "JSON") : null,
					React.createElement("button", { className: "dbt-btn", disabled: curPage <= 1, onClick: () => setPage(curPage - 1) }, "‹ " + t("prevPage")),
					React.createElement("span", { className: "dbt-muted" }, t("pageInfo", { page: curPage })),
					React.createElement("button", { className: "dbt-btn", disabled: curPage >= pageCount, onClick: () => setPage(curPage + 1) }, t("nextPage") + " ›"),
				),
			);
		}

		/* ---------------- SQL 控制台（多标签 + CodeMirror + 逐条预分类 + 事务会话） ---------------- */
		// Apple 等宽字体栈（规范 §1）：优先样式层 --dbt-mono token，fallback 内联栈
		const MONO_FONT = "var(--dbt-mono, ui-monospace, \"SF Mono\", Menlo, Consolas, monospace)";

		// 逐条预分类（纯函数，挂 __testables）：SQL 读首词为契约清单（SELECT/WITH/SHOW/
		// EXPLAIN/DESC/DESCRIBE → /api/query，其余 → /api/execute）；redis/mongo 语句为 JSON
		// 命令形态（数组首元素 / 对象唯一键），比对客户端读命令表——完全镜像服务端
		// READ_COMMANDS（lib/adapters/redis/index.ts:34）与 READ_OPS（lib/adapters/mongodb/
		// index.ts:76）单一事实来源，避免客户端放行服务端拒绝（或反之）的读命令。
		const CONSOLE_SQL_READ_HEADS = new Set(["SELECT", "WITH", "SHOW", "EXPLAIN", "DESC", "DESCRIBE"]);
		const CONSOLE_REDIS_READ = new Set([
			"GET", "MGET", "EXISTS", "TYPE", "HGET", "HGETALL", "HKEYS", "HVALS", "HLEN", "LRANGE",
			"LLEN", "SMEMBERS", "SCARD", "SISMEMBER", "ZRANGE", "ZSCORE", "ZCARD", "ZRANK", "XLEN",
			"XRANGE", "SCAN", "DBSIZE", "INFO", "SELECT", "TTL", "PTTL", "GETRANGE", "STRLEN", "OBJECT", "MEMORY",
		]);
		const CONSOLE_MONGO_READ = new Set([
			"find", "aggregate", "count", "countDocuments", "estimatedDocumentCount",
			"distinct", "listCollections", "dbStats", "collStats", "indexes",
		]);
		function classifyHead(kind, statement) {
			const s = String(statement == null ? "" : statement).trim();
			if (kind === "redis" || kind === "mongodb") {
				let head = null;
				try {
					const v = JSON.parse(s);
					if (Array.isArray(v)) head = v[0];
					else if (v && typeof v === "object") head = Object.keys(v)[0];
				} catch (e) { /* 非 JSON 命令落回首词分类 */ }
				if (typeof head === "string") {
					return (kind === "redis" ? CONSOLE_REDIS_READ : CONSOLE_MONGO_READ).has(head) ? "query" : "execute";
				}
			}
			const head = (s.match(/^[A-Za-z]+/) || [""])[0].toUpperCase();
			return CONSOLE_SQL_READ_HEADS.has(head) ? "query" : "execute";
		}

		// vendor bundle 加载（单例 promise）：宿主 require 相对文件路径（Node/e2e 语境，与
		// vendor/mongodb-driver.cjs 同款通道）。require 失败（web 宿主 require 无文件模块）即
		// reject，调用方降级 textarea（失败后置空单例允许重试，如宿主后续就绪）。
		// 不做同源 fetch bundle + Function 动态执行：生产无 /vendor 静态路由（lib/http 仅 JSON
		// API），该分支必死；且 Function 构造器等价 eval，fetched 文本响应投毒即代码注入。
		let cmModulePromise = null;
		function loadConsoleEditorModule() {
			if (cmModulePromise) return cmModulePromise;
			cmModulePromise = (async () => {
				const m = require("../vendor/codemirror-sql.cjs");
				if (!(m && typeof m.createConsoleEditor === "function")) throw new Error("bundle 缺 createConsoleEditor");
				return m;
			})();
			cmModulePromise.catch(() => { cmModulePromise = null; });
			return cmModulePromise;
		}

		// 结果导出 download：Blob + a.download（点击后延时 revoke，防过早回收）；渲染期只建闭包不触 DOM
		function makeExportHandlers() {
			return {
				toCsv, toJson,
				download(name, text) {
					const blob = new Blob([String(text == null ? "" : text)], { type: "text/plain;charset=utf-8" });
					const url = URL.createObjectURL(blob);
					const a = document.createElement("a");
					a.href = url;
					a.download = name || "result.txt";
					document.body.appendChild(a);
					a.click();
					a.remove();
					window.setTimeout(() => URL.revokeObjectURL(url), 1000);
				},
			};
		}

		const CONSOLE_SQL_KINDS = { mysql: true, postgresql: true, gaussdb: true, sqlite: true, oracle: true, dmdb: true, sqlserver: true };

		function ConsoleView(props) {
			const { conns, grants, projectPath, askConfirm, onError } = props;
			const [connId, setConnId] = React.useState("");
			const [mode, setMode] = React.useState("sql"); // sql（逐条预分类）| script（整段 /api/script）
			const [params, setParams] = React.useState("");
			const [busy, setBusy] = React.useState(false);
			// Navicat 式跨库操控：当前库下拉（""=连接默认库），查询/执行路由到所选库
			const [dbList, setDbList] = React.useState([]);
			const [db, setDb] = React.useState("");
			// 列库失败/加载中必须就地可见（对齐 BrowseTree 错误行；此前静默吞错，下拉在失败时无声消失）
			const [dbsErr, setDbsErr] = React.useState("");
			const [dbsLoading, setDbsLoading] = React.useState(false);
			// 多标签（内存态，不落盘）：tabs[{id,title,sql,result,history}]
			const tabSeq = React.useRef(1);
			const [tabs, setTabs] = React.useState(() => [{ id: "t1", title: t("queryTab", { n: 1 }), sql: "", result: null, history: [] }]);
			const [activeIdx, setActiveIdx] = React.useState(0);
			// CodeMirror 模块与事务会话状态
			const [cm, setCm] = React.useState(null); // null（加载中）| module | "failed"（降级 textarea）
			const [txToken, setTxToken] = React.useState(null);
			const [txBusy, setTxBusy] = React.useState(false);
			const [historyOpen, setHistoryOpen] = React.useState(false);

			const editorHostRef = React.useRef(null);
			const editorRef = React.useRef(null); // { ed, kind }
			const schemaRef = React.useRef({}); // 最近一次拉取的 SQLNamespace（表 → 列名数组）
			const activeIdxRef = React.useRef(0);
			React.useLayoutEffect(() => { activeIdxRef.current = activeIdx; }); // commit 后写回，不污染渲染期
			const exportRef = React.useRef(null);
			if (!exportRef.current) exportRef.current = makeExportHandlers();

			const conn = conns.find((c) => c.id === connId);
			const kind = conn ? conn.kind : "";
			const grant = (grants || []).find((g) => g.connId === connId);
			const rw = !!grant && grant.mode === "rw";
			const activeTab = tabs[activeIdx] || tabs[0];
			const activeTabId = activeTab ? activeTab.id : "";

			// 跨库下拉（保留既有行为：换连接重置）；列库失败可见+可重试（词条与 TransferView 复用）
			function loadDbs() {
				setDbsErr(""); // 发起即清：换连接/重试成功/重试失败三路径由此闭合
				if (!connId || !projectPath) return;
				setDbsLoading(true);
				api("databases" + qs({ project: projectPath, connId })).then(
					(l) => { setDbList(l || []); setDbsLoading(false); },
					(e) => { setDbsErr(String(e && e.message ? e.message : e)); setDbsLoading(false); },
				);
			}
			React.useEffect(() => {
				setDbList([]); setDb("");
				loadDbs();
			}, [connId, projectPath]);

			// 换项目时作废事务：事务按创建时的 projectKey 授权与审计，
			// 残留的 sessionToken 会让后续语句写进旧项目的库、审计记旧项目，
			// 而顶栏显示的是新项目路径。不主动回滚，交服务端 TTL 清扫。
			React.useEffect(() => {
				setTxToken(null);
			}, [projectPath]);

			// vendor bundle 异步加载（失败降级 textarea，静默）
			React.useEffect(() => {
				let dead = false;
				loadConsoleEditorModule().then(
					(m) => { if (!dead) setCm(m); },
					() => { if (!dead) setCm("failed"); },
				);
				return () => { dead = true; };
			}, []);

			// 编辑器挂载（CM6 生命周期：cleanup 调 destroy）；kind 变化（换连接）整体重建以切方言
			React.useEffect(() => {
				if (!cm || cm === "failed" || !editorHostRef.current) return undefined;
				let ed = null;
				try {
					ed = cm.createConsoleEditor(editorHostRef.current, {
						kind,
						onRunAll: () => runRef.current("all"),
						onRunSelection: () => runRef.current("selection"),
						onChange: (text) => patchActive({ sql: text }),
					});
				} catch (e) {
					setCm("failed");
					return undefined;
				}
				editorRef.current = { ed, kind };
				ed.setDoc((tabs[activeIdxRef.current] && tabs[activeIdxRef.current].sql) || "");
				if (Object.keys(schemaRef.current).length) ed.setSchema(schemaRef.current);
				return () => {
					ed.destroy();
					editorRef.current = null;
				};
			}, [cm, kind]);

			// 切换标签：编辑器文档同步到目标标签（不重建，保 undo 历史）
			React.useEffect(() => {
				const rec = editorRef.current;
				if (rec && rec.ed) rec.ed.setDoc((tabs[activeIdx] && tabs[activeIdx].sql) || "");
			}, [activeTabId]);

			// 表/列元数据异步拉取（tables + 逐表 schema → SQLNamespace）供编辑器 setSchema；
			// 失败静默降级（无补全但不影响编辑），单表失败跳过该表
			React.useEffect(() => {
				let dead = false;
				schemaRef.current = {};
				const rec = editorRef.current;
				if (rec && rec.ed) rec.ed.setSchema({});
				if (!connId || !projectPath || !CONSOLE_SQL_KINDS[kind]) return undefined;
				const dbRef = db || undefined;
				api("tables" + qs({ project: projectPath, connId, database: dbRef }))
					.then(async (list) => {
						const names = (Array.isArray(list) ? list : []).map((x) => x && x.name).filter(Boolean).slice(0, 50);
						const entries = await Promise.all(names.map((name) =>
							api("schema" + qs({ project: projectPath, connId, table: name, database: dbRef }))
								.then((cols) => [name, (Array.isArray(cols) ? cols : []).map((c) => c && c.name).filter(Boolean)])
								.catch(() => [name, []])));
						if (dead) return undefined;
						const ns = {};
						for (const [name, cols] of entries) ns[name] = cols;
						schemaRef.current = ns;
						const rec2 = editorRef.current;
						if (rec2 && rec2.ed) rec2.ed.setSchema(ns);
						return undefined;
					})
					.catch(() => { /* 静默降级 */ });
				return () => { dead = true; };
			}, [connId, db, projectPath, kind]);

			function patchActive(patch) {
				setTabs((prev) => prev.map((tb, i) => (i === activeIdxRef.current ? Object.assign({}, tb, patch) : tb)));
			}

			// 确认对话框目标信息：连接名 / kind / 当前库（空=默认库）/ 该连接的授权模式（无授权留空）
			function confirmTarget() {
				return { conn: conn ? (conn.name || connId) : connId, kind, db: db || "", mode: grant ? grant.mode : "" };
			}

			// 执行入口（scope："all" 全量 | "selection" 选中，无选区回退全量）。逐条分割后按
			// classifyHead 预分类路由；事务会话存在时全部语句走 /api/console/exec（粘性连接，
			// 能看到未提交数据）；ro 授权下写类语句跳过并标注。结果逐条就地渲染，错误带
			// start 偏移可定位光标。
			async function runBatch(scope) {
				if (busy || !connId) return;
				const rec = editorRef.current;
				let text = rec && rec.ed ? rec.ed.getDoc() : (activeTab ? activeTab.sql : "");
				if (scope === "selection") {
					const sel = rec && rec.ed ? rec.ed.getSelection() : textareaSelection();
					if (String(sel || "").trim()) text = sel;
				}
				if (!String(text || "").trim()) return;
				const tIdx = activeIdxRef.current; // 执行期间切标签不串写结果：锁定目标标签
				const targetTab = tabs[tIdx];
				let parsedParams;
				if (params.trim()) {
					try { parsedParams = JSON.parse(params); } catch (e) { onError(new Error(t("paramsJson") + ": " + e.message)); return; }
				}
				setBusy(true);
				const started = Date.now();
				const items = [];
				try {
					if (mode === "script") {
						const st = Date.now();
						try {
							const data = await runGuarded(
								(challengeId) => api("script", { method: "POST", body: { projectPath, connId, code: text, challengeId } }),
								(info) => askConfirm(Object.assign({}, info, { target: confirmTarget() })),
							);
							items.push({ text, start: 0, route: "script", status: "ok", elapsedMs: Date.now() - st, message: (data && data.message) || "", affectedRows: data && data.affectedRows });
						} catch (e) {
							if (!e.cancelled) onError(e);
							items.push({ text, start: 0, route: "script", status: e.cancelled ? "cancelled" : "error", error: String(e && e.message ? e.message : e), elapsedMs: Date.now() - st });
						}
					} else {
						const stmts = CONSOLE_SQL_KINDS[kind] ? splitSqlStatements(text, kind) : [{ text: String(text).trim(), start: 0 }];
						for (const s of stmts) {
							if (!String(s.text).trim()) continue;
							const route = classifyHead(kind, s.text);
							// ro 授权：写类语句（execute 路由）跳过并标注；事务会话仅 rw 可开，无需复查
							if (!rw && !txToken && route === "execute") {
								items.push({ text: s.text, start: s.start, route, status: "skipped" });
								continue;
							}
							const st = Date.now();
							try {
								let data;
								if (txToken) {
									data = await runGuarded(
										(challengeId) => api("console/exec", { method: "POST", body: { sessionToken: txToken, statement: s.text, params: parsedParams, challengeId } }),
										(info) => askConfirm(Object.assign({}, info, { target: confirmTarget(), params: parsedParams })),
									);
								} else if (route === "query") {
									data = await runGuarded(
										(challengeId) => api("query", { method: "POST", body: { projectPath, connId, sql: s.text, params: parsedParams, database: db || undefined, challengeId } }),
										(info) => askConfirm(Object.assign({}, info, { target: confirmTarget(), params: parsedParams })),
									);
								} else {
									data = await runGuarded(
										(challengeId) => api("execute", { method: "POST", body: { projectPath, connId, statement: s.text, params: parsedParams, database: db || undefined, challengeId } }),
										(info) => askConfirm(Object.assign({}, info, { target: confirmTarget(), params: parsedParams })),
									);
								}
								const item = { text: s.text, start: s.start, route, status: "ok", elapsedMs: Date.now() - st, inTx: !!txToken };
								if (data && Array.isArray(data.columns)) item.data = data; // QueryResult（结果集）
								else { item.message = (data && data.message) || ""; item.affectedRows = data && data.affectedRows; }
								items.push(item);
							} catch (e) {
								if (e.cancelled) items.push({ text: s.text, start: s.start, route, status: "cancelled" });
								else items.push({ text: s.text, start: s.start, route, status: "error", error: String(e && e.message ? e.message : e), elapsedMs: Date.now() - st });
							}
						}
					}
				} finally {
					setBusy(false);
				}
				const elapsedMs = Date.now() - started;
				const ok = items.length > 0 && items.every((it) => it.status === "ok");
				setTabs((prev) => prev.map((tb, i) => (i === tIdx ? Object.assign({}, tb, {
					result: { items, elapsedMs },
					history: [{ sql: text, ts: started, elapsedMs, ok }].concat(targetTab ? targetTab.history : []).slice(0, 50),
				}) : tb)));
			}
			const runRef = React.useRef(() => {});
			// 每轮 commit 后刷新闭包，按钮/编辑器回调恒拿最新 state（回调仅在 commit 后触发，时序不变）
			React.useLayoutEffect(() => { runRef.current = runBatch; });

			function textareaSelection() {
				const ta = editorHostRef.current && editorHostRef.current.querySelector("textarea");
				if (!ta || ta.selectionStart === ta.selectionEnd) return "";
				return ta.value.slice(ta.selectionStart, ta.selectionEnd);
			}

			// 错误定位：按语句 start 偏移移动编辑器光标（CM dispatch / textarea setSelectionRange）
			function locateOffset(start) {
				const rec = editorRef.current;
				if (rec && rec.ed && rec.ed.view && rec.ed.view.state) {
					try {
						rec.ed.view.dispatch({ selection: { anchor: Math.max(0, Math.min(start || 0, rec.ed.view.state.doc.length)) }, scrollIntoView: true });
						rec.ed.view.focus();
						return;
					} catch (e) { /* 落 textarea 降级 */ }
				}
				const ta = editorHostRef.current && editorHostRef.current.querySelector("textarea");
				if (ta) { ta.focus(); ta.setSelectionRange(start || 0, start || 0); }
			}

			function formatSql() {
				const rec = editorRef.current;
				if (rec && rec.ed && typeof rec.ed.format === "function") rec.ed.format();
			}

			async function txBegin() {
				// 服务端对非默认库 begin 显式拒绝（粘性事务无法跨库），客户端同等守卫避免无效请求
				if (!rw || txBusy || txToken || !connId || db) return;
				setTxBusy(true);
				try {
					const r = await api("console/begin", { method: "POST", body: { projectPath, connId, database: db || undefined } });
					setTxToken((r && r.sessionToken) || "");
				} catch (e) { onError(e); } finally { setTxBusy(false); }
			}
			async function txEnd(commit) {
				if (!txToken || txBusy) return;
				setTxBusy(true);
				try {
					const r = await api(commit ? "console/commit" : "console/rollback", { method: "POST", body: { sessionToken: txToken } });
					setTxToken(null);
					patchActive({
						result: { items: [{ text: commit ? "COMMIT" : "ROLLBACK", start: 0, route: "script", status: "ok", message: (r && r.message) || t("ok") }], elapsedMs: 0 },
					});
				} catch (e) { onError(e); } finally { setTxBusy(false); }
			}

			function addTab() {
				tabSeq.current += 1;
				const n = tabSeq.current;
				setTabs((prev) => prev.concat([{ id: "t" + n, title: t("queryTab", { n }), sql: "", result: null, history: [] }]));
				setActiveIdx(tabs.length);
			}
			function closeTab(i) {
				if (tabs.length <= 1) return;
				setTabs((prev) => prev.filter((_, k) => k !== i));
				setActiveIdx((cur) => (i < cur ? cur - 1 : Math.min(cur, tabs.length - 2)));
			}
			function restoreHistory(h) {
				const rec = editorRef.current;
				if (rec && rec.ed) rec.ed.setDoc(h.sql);
				patchActive({ sql: h.sql });
			}

			// 单条结果行：路由徽标 + 语句摘要 + 耗时 + 行数/状态；查询结果接 ResultSetGrid
			//（exportHandlers 由组件注入：toCsv/toJson 纯函数 + Blob download）
			function renderResultItem(it, i) {
				const routeLabel = it.route === "query" ? t("routeQuery") : it.route === "script" ? t("routeScript") : t("routeExec");
				const head = React.createElement(
					"div",
					{ className: "dbt-listrow", key: "h" + i },
					React.createElement("span", { className: "dbt-routechip" }, routeLabel),
					// 事务内执行的查询语句加「事务内」徽标；写语句维持路由徽标不变
					it.inTx && it.route === "query" ? React.createElement("span", { className: "dbt-routechip" }, t("txInline")) : null,
					React.createElement("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontFamily: MONO_FONT, fontSize: 12 }, title: it.text }, String(it.text || "").replace(/\s+/g, " ").trim().slice(0, 120)),
					it.elapsedMs != null ? React.createElement("span", { className: "dbt-muted", style: { flex: "none" } }, fmtMs(it.elapsedMs)) : null,
					it.status === "ok" && it.data ? React.createElement("span", { className: "dbt-muted", style: { flex: "none" } }, t("rowsResult", { n: it.data.rowCount })) : null,
					it.status === "ok" && !it.data ? React.createElement("span", { className: "dbt-msg", style: { flex: "none" } }, it.message + (it.affectedRows !== undefined ? " · " + t("execResult", { n: it.affectedRows }) : "")) : null,
					it.status === "skipped" ? React.createElement("span", { className: "dbt-readhint", style: { flex: "none" } }, t("skippedRo")) : null,
					it.status === "cancelled" ? React.createElement("span", { className: "dbt-muted", style: { flex: "none" } }, t("cancelled")) : null,
					it.status === "error" ? React.createElement("span", { className: "dbt-err", style: { flex: "none", maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis" } }, t("error") + ": " + it.error) : null,
					it.status === "error" ? React.createElement("button", { className: "dbt-btn", style: { flex: "none" }, "aria-label": t("locate"), onClick: () => locateOffset(it.start) }, t("locate")) : null,
				);
				const grid = it.status === "ok" && it.data ? React.createElement(ResultSetGrid, {
					key: "g" + i,
					columns: it.data.columns || [],
					rows: it.data.rows || [],
					truncated: it.data.truncated,
					elapsedMs: it.elapsedMs,
					exportHandlers: exportRef.current,
				}) : null;
				return grid ? [head, grid] : head;
			}

			const segBtn = (m, label) => React.createElement("button", { key: m, className: mode === m ? "active" : "", onClick: () => setMode(m) }, label);
			return React.createElement(
				"div",
				{ className: "dbt-card" },
				// 选择器：连接（事务进行中锁定，防语句写到另一连接）+ 跨库下拉
				React.createElement(
					"div",
					{ className: "dbt-group" },
					React.createElement(
						"div",
						{ className: "dbt-listrow" },
						React.createElement("select", { value: connId, disabled: !!txToken, onChange: (e) => setConnId(e.target.value) },
							React.createElement("option", { value: "" }, t("selectConn")),
							conns.map((c) => {
								const g = (grants || []).find((x) => x.connId === c.id);
								const suffix = g && g.mode ? " · " + g.mode : "";
								return React.createElement("option", { key: c.id, value: c.id }, (c.name || c.id) + " (" + kindLabel(c.kind) + suffix + ")");
							})),
						dbsErr && connId ? React.createElement("span", { className: "dbt-err", role: "alert" },
							t("trxLoadDbsFail") + "：" + dbsErr + " ",
							React.createElement("button", { className: "dbt-btn", onClick: loadDbs }, t("retry"))) : null,
						dbList.length > 1 ? React.createElement("select", { value: db, disabled: !!txToken, onChange: (e) => setDb(e.target.value) },
							React.createElement("option", { value: "" }, t("defaultDb")),
							dbList.map((d) => React.createElement("option", { key: d, value: d }, d))) : null,
						dbsLoading ? React.createElement("span", { className: "dbt-muted" }, "…") : null,
					),
				),
				// 多标签条（内存态）：标签 + 关闭 + 新建
				React.createElement(
					"div",
					{ className: "dbt-cm-tabbar" },
					tabs.map((tb, i) => React.createElement(
						"button",
						{
							key: tb.id, className: "dbt-cm-tab" + (i === activeIdx ? " active" : ""),
							onClick: () => setActiveIdx(i),
						},
						tb.title,
						tabs.length > 1 ? React.createElement("span", {
							className: "dbt-cm-tabclose", role: "button", "aria-label": t("closeTab"), tabIndex: 0,
							onClick: (e) => { e.stopPropagation(); closeTab(i); },
						}, "×") : null,
					)),
					React.createElement("button", { className: "dbt-cm-tab", "aria-label": t("newTab"), title: t("newTab"), onClick: addTab }, "+"),
				),
				// 工具行 1：SQL/脚本 seg + 格式化 + 事务按钮组（仅 rw 授权显示）
				React.createElement(
					"div",
					{ className: "dbt-row" },
					React.createElement("div", { className: "dbt-seg" }, [segBtn("sql", t("modeSql")), segBtn("script", t("modeScript"))]),
					mode === "sql" ? React.createElement("button", { className: "dbt-btn", disabled: !connId, onClick: formatSql }, t("formatSql")) : null,
					React.createElement("span", { style: { flex: 1 } }),
					rw ? React.createElement(
						"div",
						{ className: "dbt-row", style: { flex: "none" } },
						txToken
							? [
								React.createElement("span", { className: "dbt-muted", key: "txs" }, t("txActive")),
								React.createElement("button", { className: "dbt-btn primary", key: "c", disabled: txBusy, onClick: () => txEnd(true) }, t("txCommit")),
								React.createElement("button", { className: "dbt-btn danger", key: "r", disabled: txBusy, onClick: () => txEnd(false) }, t("txRollback")),
							]
							: React.createElement("button", { className: "dbt-btn", disabled: txBusy || !connId || !!db, title: db ? t("txDefaultDbOnly") : undefined, onClick: txBegin }, t("txBegin")),
					) : null,
				),
				// 工具行 2：执行（全量）/ 执行选中 + params（script 模式无绑定参数）
				React.createElement(
					"div",
					{ className: "dbt-row" },
					React.createElement("button", { className: "dbt-btn primary", disabled: busy || !connId, onClick: () => runRef.current("all") }, busy ? t("running") : t("run")),
					mode === "sql" ? React.createElement("button", { className: "dbt-btn", disabled: busy || !connId, onClick: () => runRef.current("selection") }, t("runSelection")) : null,
					mode !== "script" ? React.createElement("input", { placeholder: t("paramsJson"), value: params, onChange: (e) => setParams(e.target.value), style: { fontFamily: MONO_FONT } }) : null,
				),
				// 编辑器：CM 挂载（div ref）或降级 textarea（bundle 加载中/失败）；脚本模式提示 JS 占位
				React.createElement(
					"div",
					{ className: "dbt-editor-host", ref: editorHostRef },
					cm && cm !== "failed"
						? null // CM 自建 .cm-editor 填充宿主（bundle 主题 height:100%）
						: React.createElement("textarea", {
							placeholder: mode === "script" ? t("scriptPlaceholder") : t("sqlPlaceholder"),
							value: (activeTab && activeTab.sql) || "",
							onChange: (e) => patchActive({ sql: e.target.value }),
							style: Object.assign({ fontFamily: MONO_FONT },
								mode !== "sql" ? { outline: "1px solid var(--dbt-danger, #ff453a)" } : null),
						}),
				),
				// 结果区：逐条结果行 + 查询结果网格
				activeTab && activeTab.result && Array.isArray(activeTab.result.items)
					? React.createElement("div", { className: "dbt-col" }, activeTab.result.items.map(renderResultItem))
					: null,
				// 历史卡（每 tab 内存态）：可展开、点击回填，不落盘
				React.createElement(
					"div",
					{ className: "dbt-row" },
					React.createElement("button", { className: "dbt-btn", "aria-expanded": !!historyOpen, onClick: () => setHistoryOpen(!historyOpen) }, t("historyTitle")),
				),
				historyOpen ? (
					!activeTab || activeTab.history.length === 0
						? React.createElement("div", { className: "dbt-muted" }, t("historyEmpty"))
						: React.createElement(
							"div",
							{ className: "dbt-group" },
							activeTab.history.map((h, i) => React.createElement(
								"div",
								{ className: "dbt-listrow", key: i },
								React.createElement("span", { className: h.ok ? "dbt-msg" : "dbt-err", style: { flex: "none" } }, h.ok ? "✓" : "✗"),
								React.createElement("button", { className: "dbt-cellbtn", style: { flex: 1, fontFamily: MONO_FONT, fontSize: 12 }, title: h.sql, onClick: () => restoreHistory(h) }, String(h.sql).replace(/\s+/g, " ").trim().slice(0, 120)),
								React.createElement("span", { className: "dbt-muted", style: { flex: "none" } },
									new Date(h.ts).toLocaleTimeString() + (typeof h.elapsedMs === "number" ? " · " + fmtMs(h.elapsedMs) : "")),
							)),
						)
				) : null,
			);
		}

		/* ---------------- 数据传输（Navicat 式双栏：摘要条 + 源/目标层级联动 + 信息区 + 表清单 + 进度轮询） ---------------- */
		// 双向箭头（摘要条与栏间分隔共用；stroke currentColor 随容器变色）
		function transferArrow() {
			return React.createElement("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "aria-hidden": true },
				React.createElement("path", { d: "M4 8.5h15M15.5 4.5L19 8.5l-3.5 4" }),
				React.createElement("path", { d: "M20 15.5H5M8.5 11.5L5 15.5l3.5 4" }));
		}
		// 信息区服务器版本探测：300ms 防抖 + 按 connId 缓存（组件卸载丢弃）+ 失败静默为空串 + 切走后只写缓存不改显示
		function useServerVer(connId, cacheRef) {
			const [ver, setVer] = React.useState("");
			const liveRef = React.useRef(connId); // 乱序护栏：慢响应回来时只服务当前选中连接
			React.useEffect(() => {
				liveRef.current = connId;
				if (!connId) { setVer(""); return undefined; }
				const cached = cacheRef.current[connId];
				if (cached !== undefined) { setVer(cached); return undefined; }
				const asked = connId;
				const timer = window.setTimeout(() => {
					api("connections/" + encodeURIComponent(asked) + "/test", { method: "POST", body: {} })
						.then((r) => {
							const info = r && r.ok && r.serverInfo ? String(r.serverInfo) : "";
							cacheRef.current[asked] = info; // 失败也缓存空串，会话内不反复探测
							if (liveRef.current === asked) setVer(info);
						})
						.catch(() => { cacheRef.current[asked] = ""; });
				}, 300);
				return () => window.clearTimeout(timer);
			}, [connId]);
			return ver;
		}
		function TransferView(props) {
			const conns = props.conns || [];
			const projectPath = props.projectPath;
			const askConfirm = props.askConfirm;
			const visible = props.visible; // Panel 传入：视图隐藏时停轮询
			const [srcId, setSrcId] = React.useState("");
			const [dstId, setDstId] = React.useState("");
			// 层级状态（BrowsePane 同语义：database=对象树第一层，schema=第二层仅 pg 系；""=连接默认上下文）
			const [srcDb, setSrcDb] = React.useState("");
			const [srcSchema, setSrcSchema] = React.useState("");
			const [dstDb, setDstDb] = React.useState("");
			const [dstSchema, setDstSchema] = React.useState("");
			const [srcDbs, setSrcDbs] = React.useState(null); // null=未加载
			const [srcSchemas, setSrcSchemas] = React.useState(null);
			const [dstDbs, setDstDbs] = React.useState(null);
			const [dstSchemas, setDstSchemas] = React.useState(null);
			const [dbsErr, setDbsErr] = React.useState({ src: "", dst: "" }); // 库清单加载失败就地显示（不弹全局）
			const [srcTables, setSrcTables] = React.useState([]); // {name,type}[] 可传输对象（表/集合）
			const [loadingTables, setLoadingTables] = React.useState(false);
			const [tablesErr, setTablesErr] = React.useState("");
			const [tablesTick, setTablesTick] = React.useState(0); // 表清单就地重试
			const [selected, setSelected] = React.useState([]); // 已勾选表名
			const [writeMode, setWriteMode] = React.useState("insert");
			const [batchSize, setBatchSize] = React.useState(1000);
			const [tableConcurrency, setTableConcurrency] = React.useState(4);
			const [shardConcurrency, setShardConcurrency] = React.useState(4);
			const [overwriteStructure, setOverwriteStructure] = React.useState(false);
			const [subTab, setSubTab] = React.useState("history"); // history=传输历史 | tlog=传输日志（同级子标签）
			const [liveTasks, setLiveTasks] = React.useState(null); // 运行中任务快照（2s 轮询）
			// 实时进度轮询：标签可见即轮（不依赖本视图发起的任务，重启/外部发起的传输也可见）
			React.useEffect(() => {
				const loadLive = () => {
					api("transfer/live" + qs({ project: projectPath }))
						.then((list) => setLiveTasks(Array.isArray(list) ? list : []))
						.catch(() => setLiveTasks([]));
				};
				loadLive();
				if (!visible) return undefined;
				const timer = setInterval(loadLive, 2000);
				return () => clearInterval(timer);
			}, [visible, projectPath]);
			const pct = (rows, total) => (total != null && total > 0 ? Math.min(100, Math.round((rows / total) * 100)) + "%" : "—");
			const [task, setTask] = React.useState(null); // {id, snap}
			const [busy, setBusy] = React.useState(false);
			const [error, setError] = React.useState("");
			const pollRef = React.useRef(null);
			const mountedRef = React.useRef(true);
			const dbsCacheRef = React.useRef({}); // connId -> string[]
			const schemasCacheRef = React.useRef({}); // connId + "/" + db -> string[]
			const verCacheRef = React.useRef({}); // connId -> serverInfo（含失败空串）
			// 配置持久化的 ref 无条件固定在 state/refs 块末尾：两处 React stub 按 hookIdx 分配 slot，
			// 中间插入会打乱既有 state 与 useEffect 的槽位。
			const loadedProjectRef = React.useRef("");
			const saveTimerRef = React.useRef(null);
			React.useEffect(() => () => { mountedRef.current = false; }, []);
			const srcVer = useServerVer(srcId, verCacheRef);
			const dstVer = useServerVer(dstId, verCacheRef);

			// 按项目加载 7 项用户配置；GET 失败时回默认值并置 ref，
			// 既防沿用上一项目的连接 id，也保证后续修改仍能自动保存。
			React.useEffect(() => {
				loadedProjectRef.current = "";
				if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
				if (!projectPath) return undefined;
				let stopped = false;
				api("transfer-config" + qs({ project: projectPath }))
					.then((cfg) => {
						if (stopped) return;
						const c = cfg && typeof cfg === "object" ? cfg : {};
						setSrcId(typeof c.sourceConnId === "string" ? c.sourceConnId : "");
						setDstId(typeof c.targetConnId === "string" ? c.targetConnId : "");
						setWriteMode(["insert", "ignore", "replace", "truncate"].indexOf(c.writeMode) >= 0 ? c.writeMode : "insert");
						setBatchSize(Number.isFinite(Number(c.batchSize)) ? Number(c.batchSize) : 1000);
						setTableConcurrency(Number.isFinite(Number(c.tableConcurrency)) ? Number(c.tableConcurrency) : 4);
						setShardConcurrency(Number.isFinite(Number(c.shardConcurrency)) ? Number(c.shardConcurrency) : 4);
						setOverwriteStructure(c.overwriteStructure === true);
						loadedProjectRef.current = projectPath;
					})
					.catch((e) => {
						if (stopped) return;
						setSrcId(""); setDstId(""); setWriteMode("insert");
						setBatchSize(1000); setTableConcurrency(4); setShardConcurrency(4); setOverwriteStructure(false);
						// 不置 loadedProjectRef：置了会让 debounce 把这批默认值回写服务端，覆盖用户已存配置
						setError(String(e && e.message ? e.message : e));
					});
				return () => { stopped = true; };
			}, [projectPath]);
			// 配置变更 400ms debounce 自动保存；门控确保加载完成前与项目切换瞬间不写盘。
			React.useEffect(() => {
				if (!projectPath || loadedProjectRef.current !== projectPath) return undefined;
				const body = {
					projectPath, sourceConnId: srcId, targetConnId: dstId, writeMode,
					batchSize, tableConcurrency, shardConcurrency, overwriteStructure,
				};
				const timer = setTimeout(() => {
					saveTimerRef.current = null;
					api("transfer-config", { method: "PUT", body })
						.catch((e) => setError(String(e && e.message ? e.message : e)));
				}, 400);
				saveTimerRef.current = timer;
				return () => { clearTimeout(timer); if (saveTimerRef.current === timer) saveTimerRef.current = null; };
			}, [projectPath, srcId, dstId, writeMode, batchSize, tableConcurrency, shardConcurrency, overwriteStructure]);

			const srcConn = conns.find((c) => c.id === srcId);
			const dstConn = conns.find((c) => c.id === dstId);
			const dstGrant = (props.grants || []).find((x) => x.connId === dstId);
			// PG/GaussDB/SQL Server 三层（库→模式→表），与 BrowsePane 同一张表；sqlite/redis 无库层（连接默认上下文）
			const HAS_SCHEMAS = { postgresql: true, gaussdb: true, sqlserver: true };
			const NO_DB_LEVEL = { sqlite: true, redis: true };

			// 项目切换清层级缓存（对齐 BrowsePane：避免陈旧授权下的旧数据）
			React.useEffect(() => {
				dbsCacheRef.current = {}; schemasCacheRef.current = {};
				setSrcDb(""); setSrcSchema(""); setDstDb(""); setDstSchema(""); setSrcDbs(null); setSrcSchemas(null); setDstDbs(null); setDstSchemas(null);
				setDbsErr({ src: "", dst: "" });
			}, [projectPath]);

			// 库清单加载（BrowsePane 同端点；缓存防重复拉取，失败就地记 dbsErr 可重试）
			function loadDbs(slot, connId) {
				const conn = conns.find((c) => c.id === connId);
				if (!connId || !projectPath || !conn || NO_DB_LEVEL[conn.kind]) return;
				const cached = dbsCacheRef.current[connId];
				if (cached) {
					if (slot === "src") setSrcDbs(cached); else setDstDbs(cached);
					return;
				}
				api("databases" + qs({ project: projectPath, connId }))
					.then((list) => {
						const v = Array.isArray(list) ? list : [];
						dbsCacheRef.current[connId] = v;
						if (slot === "src") setSrcDbs(v); else setDstDbs(v);
					})
					.catch((e) => setDbsErr((s) => Object.assign({}, s, { [slot]: String(e && e.message ? e.message : e) })));
			}
			// 源连接变化 → 清层级与表选中，拉库清单（目标侧连接变化只联动自身）
			React.useEffect(() => {
				setSrcDb(""); setSrcSchema(""); setSrcSchemas(null); setTablesErr("");
				setDbsErr((s) => Object.assign({}, s, { src: "" }));
				loadDbs("src", srcId);
			}, [srcId, projectPath]); // eslint-disable-line
			React.useEffect(() => {
				setDstDb(""); setDstSchema(""); setDstSchemas(null);
				setDbsErr((s) => Object.assign({}, s, { dst: "" }));
				loadDbs("dst", dstId);
			}, [dstId, projectPath]); // eslint-disable-line
			// 库变化（pg 系）→ 清模式并拉库内 schema 清单，完成后自动补选第一项（Navicat 式：进库即见表）；源/目标共用
			function loadSchemas(slot, connId, db) {
				const conn = conns.find((c) => c.id === connId);
				if (!connId || !db || !HAS_SCHEMAS[conn && conn.kind]) return;
				const setList = slot === "src" ? setSrcSchemas : setDstSchemas;
				const setPick = slot === "src" ? setSrcSchema : setDstSchema;
				setPick(""); setList(null);
				const ck = connId + "/" + db;
				const cached = schemasCacheRef.current[ck];
				if (cached) { setList(cached); setPick(cached[0] || ""); return; }
				api("schemas" + qs({ project: projectPath, connId, database: db }))
					.then((list) => {
						const v = Array.isArray(list) ? list : [];
						schemasCacheRef.current[ck] = v;
						setList(v);
						setPick(v[0] || "");
					})
					.catch(() => { setList([]); }); // 失败置空清单：模式/表区按「无模式」呈现，不弹全局错误
			}
			React.useEffect(() => { loadSchemas("src", srcId, srcDb); }, [srcId, srcDb, projectPath]); // eslint-disable-line
			React.useEffect(() => { loadSchemas("dst", dstId, dstDb); }, [dstId, dstDb, projectPath]); // eslint-disable-line
			// 表清单按源层级加载：pg 系需库+模式齐备（服务端 tables.database="库名.模式" 复合形态，与 BrowsePane 一致）；
			// 其余库层直传库名（""=默认库），sqlite/mongo 按连接默认上下文。只列 BASE TABLE/COLLECTION。乱序护栏 stopped。
			React.useEffect(() => {
				setSrcTables([]); setSelected([]); setTablesErr("");
				if (!srcId || !projectPath) return undefined;
				const kind = srcConn && srcConn.kind;
				// redis 的 listTables 忽略 database：不走 /api/tables，前端固定一个虚拟表供后端读写端识别
				if (kind === "redis") {
					setSrcTables([{ name: "__redis_keys", type: "TABLE", comment: "" }]);
					return undefined;
				}
				let database;
				if (NO_DB_LEVEL[kind]) database = undefined;
				else if (HAS_SCHEMAS[kind]) {
					if (!srcDb || !srcSchema) return undefined; // 等模式下拉就位（schema effect 自动补选）
					database = srcDb + "." + srcSchema;
				} else database = srcDb || undefined;
				let stopped = false;
				setLoadingTables(true);
				api("tables" + qs({ project: projectPath, connId: srcId, database }))
					.then((list) => {
						if (stopped) return;
					const rows = (Array.isArray(list) ? list : [])
						.filter((x) => !x || !x.type || String(x.type).toUpperCase() === "TABLE" || String(x.type).toUpperCase() === "COLLECTION" || String(x.type).toUpperCase() === "BASE TABLE")
						.map((x) => ({ name: String(x.name), type: String((x && x.type) || "").toUpperCase(), comment: x && x.comment ? String(x.comment) : "" }))
						.filter((x) => x.name);
					setSrcTables(rows);
					})
					.catch((e) => { if (!stopped) { setSrcTables([]); setTablesErr(String(e && e.message ? e.message : e)); } })
					.finally(() => { if (!stopped) setLoadingTables(false); });
				return () => { stopped = true; };
			}, [srcId, srcDb, srcSchema, projectPath, tablesTick]); // eslint-disable-line

			// 轮询：running → 每 800ms；终态/NOT_FOUND 停止（NOT_FOUND = 终态即清除）
			const stopPoll = React.useCallback(() => {
				if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
			}, []);
			React.useEffect(() => stopPoll, [stopPoll]);
			function poll(id) {
				stopPoll();
				// 乱序护栏：慢响应（>800ms）晚到时本轮已被置失效，不得覆盖已到达的终态快照
				let stopped = false;
				pollRef.current = setInterval(async () => {
					if (stopped) return;
					try {
						const snap = await api("transfer/" + encodeURIComponent(id) + qs({ project: projectPath }));
						if (stopped) return; // 终态已先行（另一轮已 stopPoll）：丢弃本轮旧快照
						setTask({ id, snap });
						if (!snap || snap.status !== "running") { stopped = true; stopPoll(); }
					} catch (e) {
						stopped = true;
						stopPoll();
						// 任务条目已被清理（终态保留窗口过后/被新任务 sweep）：拉一次失败不报错，保持既有快照
						setTask((prev) => (prev && prev.snap && prev.snap.status !== "running" ? prev : null));
					}
				}, 800);
			}

			// 同连接且库/模式都相同才视为同上下文：允许同连接跨库（或同库跨模式）传输
			// （后端同目标互斥仍按 targetConnId，statement 携带定位入审计）
			const sameCtx = !!srcId && srcId === dstId && (srcDb || "") === (dstDb || "") && (srcSchema || "") === (dstSchema || "");
			const canStart = !!srcId && !!dstId && selected.length > 0 && !sameCtx;
			// 禁用提示按实际缺失条件给出（sameCtx 优先：结构性约束先于勾表提醒），不得与禁因不符
			const startHint = sameCtx ? t("trSameConn") : (!srcId || !dstId) ? t("selectConn") : t("trxPickTable");

			async function start() {
				if (busy || !canStart) return;
				setBusy(true); setError("");
				try {
					const data = await runGuarded(
						(challengeId) => api("transfer/start", {
							method: "POST",
							body: {
								projectPath, sourceConnId: srcId, targetConnId: dstId, tables: selected, writeMode, batchSize, tableConcurrency, shardConcurrency, overwriteStructure, challengeId,
								// 定位字段（undefined 序列化即省略 = 连接默认上下文，后端 optStr 语义）
								sourceDatabase: srcDb || undefined, sourceSchema: srcSchema || undefined,
								targetDatabase: dstDb || undefined, targetSchema: dstSchema || undefined,
							},
						}),
						(info) => askConfirm(Object.assign({}, info, {
							target: { conn: dstConn ? (dstConn.name || dstId) : dstId, kind: dstConn ? dstConn.kind : "", db: dstDb ? (dstDb + (dstSchema ? "." + dstSchema : "")) : t("defaultDb"), mode: dstGrant ? dstGrant.mode : "" },
						})),
					);
				const id = data && data.taskId;
				// 确认往返期间组件可能已卸载（locale 切换重建 Panel）：此时不再建立轮询
				if (id && mountedRef.current) {
					setTask({ id, snap: { status: "running", tables: [], failures: [] } });
					poll(id);
				}
				} catch (e) {
					if (!e.cancelled) setError(String(e && e.message ? e.message : e));
				} finally {
					setBusy(false);
				}
			}

			function cancel() {
				if (!task) return;
				api("transfer/" + encodeURIComponent(task.id) + "/cancel", { method: "POST", body: { projectPath } })
					.catch((e) => setError(String(e && e.message ? e.message : e)));
			}

			const toggle = (name) => setSelected((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : prev.concat(name)));
			const [collapsed, setCollapsed] = React.useState({}); // 分组树折叠状态（{ [type]: true }）
			const [history, setHistory] = React.useState(null); // 终态历史条目数组（子标签激活时懒加载）
			const loadHistory = React.useCallback(() => {
				if (!projectPath) return;
				api("transfer-history" + qs({ limit: 30 }))
					.then((list) => setHistory(Array.isArray(list) ? list : []))
					.catch((e) => setError(String(e && e.message ? e.message : e)));
			}, [projectPath]);
			// 传输历史懒加载：子标签激活且顶级可见时拉取（默认激活子标签首次进入即加载，onClick 保持纯切换）
			React.useEffect(() => {
				if (visible && subTab === "history" && history === null) loadHistory();
			}, [visible, subTab, history, loadHistory]);
			// 清除确认走 askConfirm 通道（原生 confirm 已在库内移除：无 aria/焦点管理）
			async function clearHistory() {
				const yes = await props.askConfirm({
					title: t("trHistoryClear"),
					statement: t("trHistory"),
					hint: t("trHistoryClearConfirm"),
					confirmLabel: t("trHistoryClear"),
					target: { conn: "", kind: "", db: "", mode: "" },
				});
				if (!yes) return;
				api("transfer-history/clear", { method: "POST", body: { projectPath } })
					.then(() => { setHistory([]); })
					.catch((e) => setError(String(e && e.message ? e.message : e)));
			}
			const historyStatus = (s2) => s2 === "done" ? t("trStatusDone") : s2 === "failed" ? t("trStatusFailed") : s2 === "cancelled" ? t("trStatusCancelled") : s2;
			// 状态着色：failed 红 / done 绿 / 其余默认
			const statusColor = (s) => s === "failed" ? { color: "var(--dbt-danger,#ff453a)", fontWeight: 600 } : s === "done" ? { color: "var(--dbt-success,#30d158)" } : undefined;
			const statusLabel = (s) => s === "pending" ? t("trStatusPending") : s === "running" ? t("trStatusRunning") : s === "done" ? t("trStatusDone") : s === "failed" ? t("trStatusFailed") : s === "cancelled" ? t("trStatusCancelled") : s;
			const connOptions = (value, onPick, disabled, label) => React.createElement("select", { value, disabled: !!disabled || busy, "aria-label": label, onChange: (e) => onPick(e.target.value) },
				React.createElement("option", { value: "" }, t("selectConn")),
				conns.map((c) => {
					const g = (props.grants || []).find((x) => x.connId === c.id);
					const suffix = g && g.mode ? " · " + g.mode : "";
					return React.createElement("option", { key: c.id, value: c.id }, (c.name || c.id) + " (" + kindLabel(c.kind) + suffix + ")");
				}));
			// 摘要条层级描述：pg 系「库名.模式名」，其余库层显库名，无层级/未选库显示默认库
			const scopeText = (conn, db, schema) => {
				if (!conn) return "—";
				const k = conn.kind;
				if (NO_DB_LEVEL[k] || !db) return t("defaultDb");
				return HAS_SCHEMAS[k] && schema ? db + "." + schema : db;
			};
			// 信息区键值：kind/name/host/port 直读连接元数据（URL 方式可能无 host/port，显示「—」不编造）
			function infoKv(conn, ver) {
				return React.createElement("dl", { className: "dbt-transfer-kv" },
					React.createElement("dt", null, t("trxConnType")), React.createElement("dd", null, conn.kind || "—"),
					React.createElement("dt", null, t("trxConnName")), React.createElement("dd", null, conn.name || conn.id),
					React.createElement("dt", null, t("trxHost")), React.createElement("dd", null, conn.host || "—"),
					React.createElement("dt", null, t("trxPort")), React.createElement("dd", null, conn.port != null ? String(conn.port) : "—"),
					React.createElement("dt", null, t("trxServerVer")), React.createElement("dd", null, ver || "—"));
			}
			// 单栏：栏标题（蓝）+ 连接/库(/模式)纵向下拉 + 底部信息区
			function transferCol(side) {
				const isSrc = side === "src";
				const connId = isSrc ? srcId : dstId;
				const conn = isSrc ? srcConn : dstConn;
				const kind = conn && conn.kind;
				const db = isSrc ? srcDb : dstDb;
				const onDb = isSrc ? setSrcDb : setDstDb;
				const dbs = isSrc ? srcDbs : dstDbs;
				const schemas = isSrc ? srcSchemas : dstSchemas;
				const schema = isSrc ? srcSchema : dstSchema;
				const onSchema = isSrc ? setSrcSchema : setDstSchema;
				const errText = isSrc ? dbsErr.src : dbsErr.dst;
				const titleId = "dbt-transfer-" + side + "-title";
				// mongo 源/目标栏均可选库：服务端 tables/preview 按 database 定位（mongodb/index.ts dbOf），
				// 表清单与 sourceDatabase/targetDatabase 同库对齐，无错位
				const noDbLevel = NO_DB_LEVEL[kind];
				return React.createElement("section", { className: "dbt-transfer-col", "aria-labelledby": titleId },
					React.createElement("header", { id: titleId, className: "dbt-transfer-coltitle" }, t(isSrc ? "trxSource" : "trxTarget")),
					React.createElement("label", { className: "dbt-transfer-field" },
						React.createElement("span", { className: "dbt-transfer-fieldlabel" }, t("trxConn")),
						connOptions(connId, isSrc ? setSrcId : setDstId, false, t("trxConn"))),
					noDbLevel
						? React.createElement("label", { className: "dbt-transfer-field" },
							React.createElement("span", { className: "dbt-transfer-fieldlabel" }, t("trxDatabase")),
							React.createElement("span", { className: "dbt-muted" }, t("trxNoDbLevel")))
						: React.createElement("label", { className: "dbt-transfer-field" },
							React.createElement("span", { className: "dbt-transfer-fieldlabel" }, t("trxDatabase")),
							React.createElement("select", { value: db, disabled: busy || !connId, "aria-label": t("trxDatabase"), onChange: (e) => onDb(e.target.value) },
								React.createElement("option", { value: "" }, t("defaultDb")),
								(dbs || []).map((d) => React.createElement("option", { key: d, value: d }, d)))),
					errText ? React.createElement("span", { className: "dbt-err" },
						t("trxLoadDbsFail") + "：" + errText + " ",
						React.createElement("button", { className: "dbt-btn", onClick: () => { setDbsErr((s) => Object.assign({}, s, { [side]: "" })); loadDbs(side, connId); } }, t("retry"))) : null,
					HAS_SCHEMAS[kind] ? React.createElement("label", { className: "dbt-transfer-field" },
						React.createElement("span", { className: "dbt-transfer-fieldlabel" }, t("trxSchema")),
						React.createElement("select", { value: schema, disabled: busy || !db || !schemas, "aria-label": t("trxSchema"), onChange: (e) => onSchema(e.target.value) },
							(schemas || []).map((s) => React.createElement("option", { key: s, value: s }, s)))) : null,
					conn ? React.createElement("footer", { className: "dbt-transfer-info" },
						React.createElement("div", { className: "dbt-transfer-infotitle" }, t("trxInfo")),
						infoKv(conn, isSrc ? srcVer : dstVer)) : null,
					!isSrc && sameCtx ? React.createElement("span", { className: "dbt-err", role: "alert" }, t("trSameConn")) : null,
				);
			}
			// 表清单三态：加载中 / 失败+就地重试 / 空态（未选连接或 pg 系未选库、库内无模式、无表）/ 分组树
			function tablesBody() {
				if (loadingTables) return React.createElement("div", { className: "dbt-muted" }, t("trLoadingTables"));
				if (tablesErr) return React.createElement("div", { className: "dbt-browse-errorbox" },
					React.createElement("span", { className: "dbt-err", role: "alert" }, tablesErr),
					React.createElement("button", { className: "dbt-btn", onClick: () => setTablesTick((x) => x + 1) }, t("retry")));
				const kind = srcConn && srcConn.kind;
				if (!srcId || (HAS_SCHEMAS[kind] && !srcDb)) return React.createElement("div", { className: "dbt-muted" }, t("trxPickSource"));
				if (HAS_SCHEMAS[kind] && srcDb && srcSchemas && srcSchemas.length === 0) return React.createElement("div", { className: "dbt-muted" }, t("noSchemas"));
				if (HAS_SCHEMAS[kind] && srcDb && !srcSchema) return React.createElement("div", { className: "dbt-muted" }, t("trLoadingTables"));
				if (srcTables.length === 0) return React.createElement("div", { className: "dbt-muted" }, t("noTables"));
				// 按类型分组（TABLE/BASE TABLE→表、COLLECTION→集合、其余→其他），对齐 Navicat 数据库对象树
				const byType = new Map();
				for (const row of srcTables) {
					const key = row.type === "COLLECTION" ? "COLLECTION" : row.type === "VIEW" ? "VIEW" : row.type === "" ? "OTHER" : "TABLE";
					if (!byType.has(key)) byType.set(key, []);
					byType.get(key).push(row);
				}
				const groupLabel = (key) => key === "COLLECTION" ? t("trGroupCollection") : key === "VIEW" ? t("trGroupView") : key === "OTHER" ? t("trGroupOther") : t("trGroupTable");
				const toggleGroup = (rows, allSelected) =>
					setSelected((prev) => allSelected
						? prev.filter((n) => !rows.some((r) => r.name === n))
						: prev.concat(rows.map((r) => r.name).filter((n) => !prev.includes(n))));
				const triRef = (all, some) => (el) => { if (el) el.indeterminate = some && !all; };
				return React.createElement("div", { className: "dbt-transfer-tablelist", role: "group", "aria-label": t("trTables") },
					[...byType.entries()].map(([key, rows]) => {
						const selCount = rows.filter((r) => selected.includes(r.name)).length;
						const all = selCount === rows.length;
						const some = selCount > 0;
						const open = !collapsed[key];
						const flip = () => setCollapsed((prev) => Object.assign({}, prev, { [key]: open }));
						return React.createElement("div", { key },
							React.createElement("div", { className: "dbt-tr-group-head", role: "button", tabIndex: 0, "aria-expanded": open,
								onClick: flip, onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } } },
								React.createElement("span", { className: "dbt-tr-caret" + (open ? " open" : ""), "aria-hidden": "true" }),
								React.createElement("input", { type: "checkbox", ref: triRef(all, some), checked: all, onChange: () => toggleGroup(rows, all), onClick: (e) => e.stopPropagation(), "aria-label": groupLabel(key) }),
								React.createElement("span", null, groupLabel(key) + " (" + selCount + "/" + rows.length + ")")),
							open ? rows.map((row) => React.createElement("div", { key: row.name, className: "dbt-tr-item", title: row.comment || undefined },
								React.createElement("label", { className: "dbt-tr-pair" },
									React.createElement("input", { type: "checkbox", checked: selected.includes(row.name), onChange: () => toggle(row.name) }),
									React.createElement("span", null, row.name),
									row.comment ? React.createElement("span", { className: "dbt-tr-comment" }, row.comment) : null))) : null);
					}));
			}

			return React.createElement(
				"div",
				{ className: "dbt-card" },
				// 顶部摘要条：源连接/层级 ⇄ 目标连接/层级（源=目标同上下文时箭头转 danger 色）
				React.createElement("div", { className: "dbt-transfer-summary", "aria-label": t("trxArrowLabel") },
					React.createElement("span", { className: "dbt-transfer-endpoint" },
						React.createElement("strong", null, srcConn ? (srcConn.name || srcId) : t("selectConn")),
						React.createElement("span", { className: "dbt-muted" }, scopeText(srcConn, srcDb, srcSchema))),
					React.createElement("span", { className: "dbt-transfer-divider", style: sameCtx ? { color: "var(--dbt-danger)" } : undefined }, transferArrow()),
					React.createElement("span", { className: "dbt-transfer-endpoint" },
						React.createElement("strong", null, dstConn ? (dstConn.name || dstId) : t("selectConn")),
						React.createElement("span", { className: "dbt-muted" }, scopeText(dstConn, dstDb, dstSchema)))),
				// 双栏：源（连接/数据库/模式）⇄ 目标（连接/数据库）
				React.createElement("div", { className: "dbt-transfer-cols" },
					transferCol("src"),
					React.createElement("div", { className: "dbt-transfer-divider" }, transferArrow()),
					transferCol("dst")),
				// 传输对象：表清单按源层级联动加载
				React.createElement("div", { className: "dbt-group" },
					React.createElement("div", { className: "dbt-listrow" },
						React.createElement("span", { className: "dbt-muted" }, t("trTables")),
						React.createElement("span", { className: "dbt-muted" }, t("trxSelectedCount", { n: selected.length })),
						React.createElement("span", { style: { flex: 1 } }),
						srcTables.length > 0 ? React.createElement("button", { className: "dbt-btn", onClick: () => setSelected(srcTables.map((x) => x.name)) }, t("trSelectAll")) : null,
						selected.length > 0 ? React.createElement("button", { className: "dbt-btn", onClick: () => setSelected([]) }, t("trClear")) : null),
					tablesBody()),
				// 传输选项（原生 details 渐进披露；四控件沿用原逻辑）
				React.createElement("details", { className: "dbt-transfer-options" },
					React.createElement("summary", null, t("trxOptions")),
					React.createElement("div", { className: "dbt-group" },
						React.createElement("div", { className: "dbt-listrow" },
							React.createElement("span", { className: "dbt-muted" }, t("trWriteMode")),
							React.createElement("select", { value: writeMode, disabled: busy, "aria-label": t("trWriteMode"), onChange: (e) => setWriteMode(e.target.value) },
								React.createElement("option", { value: "insert" }, t("trModeInsert")),
								React.createElement("option", { value: "ignore" }, t("trModeIgnore")),
								React.createElement("option", { value: "replace" }, t("trModeReplace")),
								React.createElement("option", { value: "truncate" }, t("trModeTruncate")))),
						React.createElement("div", { className: "dbt-listrow" },
							React.createElement("span", { className: "dbt-muted" }, t("trBatchSize")),
							React.createElement("input", { type: "number", min: 1, max: 5000, "aria-label": t("trBatchSize"), value: batchSize, disabled: busy, onChange: (e) => setBatchSize(Math.min(5000, Math.max(1, Math.floor(Number(e.target.value) || 1)))) })),
						React.createElement("div", { className: "dbt-listrow" },
							React.createElement("span", { className: "dbt-muted" }, t("trTableConcurrency")),
							React.createElement("input", { type: "number", min: 1, max: 16, "aria-label": t("trTableConcurrency"), value: tableConcurrency, disabled: busy, onChange: (e) => setTableConcurrency(Math.min(16, Math.max(1, Math.floor(Number(e.target.value) || 1)))) })),
						React.createElement("div", { className: "dbt-listrow" },
							React.createElement("span", { className: "dbt-muted" }, t("trShardConcurrency")),
							React.createElement("input", { type: "number", min: 1, max: 32, "aria-label": t("trShardConcurrency"), value: shardConcurrency, disabled: busy, onChange: (e) => setShardConcurrency(Math.min(32, Math.max(1, Math.floor(Number(e.target.value) || 1)))) })),
					React.createElement("label", { className: "dbt-listrow", title: t("trxOverwriteHint") },
						React.createElement("input", { type: "checkbox", checked: overwriteStructure, disabled: busy, onChange: (e) => setOverwriteStructure(e.target.checked) }),
						React.createElement("span", { className: "dbt-muted" }, t("trxOverwrite"))))),

				// 动作行（禁用时 title 说明原因）+ 进度（仅任务存在时渲染）
				React.createElement("div", { className: "dbt-listrow" },
					React.createElement("button", { className: "dbt-btn primary", disabled: busy || !canStart, title: canStart ? undefined : startHint, onClick: () => { start(); } }, t("trStart")),
					task && task.snap && task.snap.status === "running"
						? React.createElement("button", { className: "dbt-btn", onClick: cancel }, t("trCancel"))
						: null,
					error ? React.createElement("span", { className: "dbt-err", role: "alert" }, error) : null),
				task && task.snap
					? React.createElement(
						"div",
						{ className: "dbt-group" },
						React.createElement("div", { className: "dbt-listrow" },
							React.createElement("span", { className: "dbt-muted" }, t("trProgress")),
							React.createElement("strong", null, React.createElement("span", { "aria-live": "polite", style: statusColor(task.snap.status) }, statusLabel(task.snap.status)))),
						React.createElement("table", { className: "dbt-table" },
							React.createElement("thead", null, React.createElement("tr", null,
								React.createElement("th", null, t("trTables")),
								React.createElement("th", null, t("trStatus")),
								React.createElement("th", null, t("trRows")),
								React.createElement("th", null, t("trShards")))),
							React.createElement("tbody", null, (task.snap.tables || []).map((tb) =>
								React.createElement("tr", { key: tb.name },
									React.createElement("td", null, tb.name),
									React.createElement("td", { style: statusColor(tb.status) }, statusLabel(tb.status)),
									React.createElement("td", null, String(tb.rows) + (tb.totalRows != null ? " / " + tb.totalRows + "（" + pct(tb.rows, tb.totalRows) + "）" : "")),
									React.createElement("td", null, tb.shardsDone + "/" + tb.shardsTotal + (tb.shardsFailed > 0 ? " (" + tb.shardsFailed + "×)" : "")))))),
						(task.snap.failures || []).length > 0
							? React.createElement("div", { className: "dbt-group" },
								React.createElement("div", { className: "dbt-muted" }, t("trFailures")),
								task.snap.failures.map((f, i) => React.createElement("div", { key: i, className: "dbt-err" },
									f.table + (f.shard >= 0 ? " #" + f.shard : "") + ": " + f.error)))
							: null)
					: null,
				// 传输历史/传输日志：同级子标签（分段控件复用 .dbt-tabs），内容常驻挂载 + hidden 切换（切换不丢状态）
				React.createElement("div", { className: "dbt-tabs", role: "tablist" },
					[["history", t("trHistory")], ["tlog", t("viewTransferLog")]].map(([v, label]) =>
						React.createElement("button", {
							key: v, className: subTab === v ? "active" : "",
							role: "tab", "aria-selected": subTab === v,
							onClick: () => setSubTab(v),
						}, label)),
				),
				React.createElement("div", { hidden: subTab !== "history" },
					React.createElement("div", { className: "dbt-group" },
						React.createElement("div", { className: "dbt-listrow" },
							React.createElement("span", { style: { flex: 1 } }),
							history !== null && history.length > 0
								? React.createElement("button", { className: "dbt-btn", onClick: () => { clearHistory(); } }, t("trHistoryClear"))
								: null),
						history === null
							? React.createElement("div", { className: "dbt-muted" }, "…")
							: history.length === 0
								? React.createElement("div", { className: "dbt-muted" }, t("trHistoryEmpty"))
								: history.map((h) => React.createElement("div", { key: h.taskId + h.ts, className: "dbt-tr-item", title: h.statement },
									React.createElement("span", { className: "dbt-muted", style: { flex: "none" } }, new Date(h.ts).toLocaleString()),
									React.createElement("strong", { style: statusColor(h.status) }, historyStatus(h.status)),
									React.createElement("span", { className: "dbt-tr-comment" },
										((h.statement.match(/表\[[^\]]*\]/) || [""])[0].slice(0, 80))
											+ " · " + (h.tables || []).filter((t2) => t2.status === "done").length + "✓/"
											+ (h.tables || []).filter((t2) => t2.status === "failed").length + "✗"
											+ ((h.failures || []).length > 0 ? " · " + t("trFailures") + " " + h.failures.length : ""))))),
				),
				// 传输日志：props 直取原始入参别名（2843-2846 行绑定），不经过本地遮蔽的 busy/error（那是传输任务自己的状态）；
				// visible=顶级标签激活且当前在日志子标签（切走即停 5s 轮询）
				React.createElement("div", { hidden: subTab !== "tlog" },
					React.createElement(TransferLogView, { projectPath, visible: visible && subTab === "tlog", askConfirm })),
			);
		}
		/* ---------------- 传输日志（「数据传输」内子标签：实时事件流，5s 自动刷新） ---------------- */
		function TransferLogView(props) {
			const projectPath = props.projectPath;
			const [rows, setRows] = React.useState(null); // 日志条目数组
			const [auto, setAuto] = React.useState(true);
			const [error, setError] = React.useState("");

			const load = React.useCallback(() => {
				api("transfer-log" + qs({ project: projectPath, limit: 300 }))
					.then((list) => setRows(Array.isArray(list) ? list : []))
					.catch((e) => setError(String(e && e.message ? e.message : e)));
			}, [projectPath]);

			// 子标签可见时 5s 轮询；隐藏即真正清除定时器（切走即停），重进/进入时立即拉取一次
			// （auto 关闭时这次拉取是唯一加载路径，等价替代已删除的手动刷新按钮）
			React.useEffect(() => {
				if (!props.visible) return undefined;
				load();
				if (!auto) return undefined;
				const timer = setInterval(load, 5000);
				return () => clearInterval(timer);
			}, [props.visible, auto, load]);

			async function clearLog() {
				const yes = await props.askConfirm({
					title: t("tlogClear"),
					statement: t("viewTransferLog"),
					hint: t("tlogClearConfirm"),
					confirmLabel: t("tlogClear"),
					target: { conn: "", kind: "", db: "", mode: "" },
				});
				if (!yes) return;
				api("transfer-history/clear", { method: "POST", body: {} })
					.then(() => load())
					.catch((e) => setError(String(e && e.message ? e.message : e)));
			}

			const typeLabel = (ty) => ty === "start" ? t("tlogTypeStart") : ty === "table" ? t("tlogTypeTable") : ty === "progress" ? t("tlogTypeProgress") : ty === "finish" ? t("tlogTypeFinish") : ty;

			return React.createElement(
				"div",
				{ className: "dbt-card" },
				React.createElement("div", { className: "dbt-listrow" },
					React.createElement("label", { className: "dbt-listrow", style: { flex: "none" } },
						React.createElement("input", { type: "checkbox", checked: auto, onChange: (e) => setAuto(e.target.checked) }),
						React.createElement("span", { className: "dbt-muted" }, t("tlogAuto"))),
					React.createElement("span", { style: { flex: 1 } }),
					React.createElement("button", { className: "dbt-btn", onClick: () => { clearLog(); } }, t("tlogClear"))),
				error ? React.createElement("div", { className: "dbt-err", role: "alert" }, error) : null,
				rows === null
					? React.createElement("div", { className: "dbt-muted" }, "…")
					: rows.length === 0
						? React.createElement("div", { className: "dbt-muted" }, t("tlogEmpty"))
						: React.createElement("div", { className: "dbt-transfer-tablelist", style: { maxHeight: 320 } },
							rows.map((r, i) => {
								const brief = r.type === "start"
									? (r.statement || "").replace(/表\[[^\]]*\]/, "表[" + ((r.statement.match(/表\[([^\]]*)\]/) || ["", ""])[1].split(",").length) + "张]")
									: r.type === "table" || r.type === "progress"
										? (r.table || "") + "  " + (r.rows != null ? r.rows : 0) + (r.totalRows != null ? " / " + r.totalRows : "") + " 行" + (r.status === "failed" ? "  " + (r.statusLabel || "") : "")
										: (r.statement || "").slice(0, 60) + "  " + (r.status || "");
								return React.createElement("div", { key: r.ts + i, className: "dbt-tr-item" },
									React.createElement("span", { className: "dbt-muted", style: { flex: "none", minWidth: 84 } }, new Date(r.ts).toLocaleTimeString()),
									React.createElement("span", { className: "dbt-tr-chip", style: { flex: "none" } }, typeLabel(r.type)),
									React.createElement("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, brief));
							})),
			);
		}

		/* ---------------- 根面板 ---------------- */
		function Panel(props) {
			const visible = props.visible;
			const scope = props.scope || {};
			const [view, setView] = React.useState("manage");
			// 项目路径初始值取 scope.cwd；scope 由本文件构造为 { sessionId, cwd }，cwd 缺失时留空等下方异步解析或手填
			const [projectPath, setProjectPath] = React.useState(scope.cwd || "");
			// 是否「用户手填过」：只由输入框 onChange 置位。首帧 cwd 取不到时不能预设为已编辑，
			// 否则下方 project-context 解析被永久跳过，用户卡在空路径输入框且连接全显示未授权。
			const [projectEdited, setProjectEdited] = React.useState(false);
			const [conns, setConns] = React.useState([]);
			const [grants, setGrants] = React.useState([]);
			const [busy, setBusy] = React.useState("");
			const [error, setError] = React.useState("");
			const [message, setMessage] = React.useState("");
			const [confirmReq, setConfirmReq] = React.useState(null); // {statement,danger,reason,resolve}
			const [treeRefresh, setTreeRefresh] = React.useState(0); // 浏览树刷新信号（手动按钮 / 切回可见自动）
			// 插件版本号（显示在项目行最右侧）：只拉一次并缓存，失败保持空串——版本展示属辅助信息，
			// 拿不到就不显示，绝不让它影响面板其它功能或弹错误。
			const [pluginVer, setPluginVer] = React.useState("");
			// 侧边栏切回可见时自动重拉已展开层：agents 等外部建库/建表后切回来即可见，无需手点刷新
			React.useEffect(() => {
				if (visible) setTreeRefresh((x) => x + 1);
			}, [visible]);

			const askConfirm = React.useCallback((info) => new Promise((resolve) => {
				setConfirmReq(Object.assign({}, info, { resolve }));
			}), []);

			// 项目路径权威解析（对齐 dsh-ssh-tunnel getProjectContext）：
			// host 端以会话 header.cwd 为准归一化出 projectPathKey，前端不自拼 key。
			// scope.cwd/sessionId 变化（切换会话）时自动重新解析；用户手填（projectEdited）时不覆盖。
			const sessionKey = scope.sessionId || "";
			const scopeCwd = scope.cwd || "";
			const resolvedRef = React.useRef("");
			React.useEffect(() => {
				if (!visible || projectEdited) return;
				api("project-context", { method: "POST", body: { sessionId: sessionKey, cwd: scopeCwd } })
					.then((r) => {
						if (r && r.hasProject && r.projectPathKey) {
							resolvedRef.current = r.projectPathKey;
							setProjectPath(r.projectPathKey);
						}
					})
					.catch(() => { /* 解析失败保留现值，仍可手填 */ });
			}, [visible, sessionKey, scopeCwd, projectEdited]);

			const reload = React.useCallback(async () => {
				const [c, g] = await Promise.all([
					api("connections"),
					projectPath ? api("grants" + qs({ project: projectPath })) : Promise.resolve([]),
				]);
				setConns(c || []);
				setGrants(g || []);
			}, [projectPath]);

			React.useEffect(() => {
				if (!visible) return;
				reload().catch((e) => setError(String(e && e.message ? e.message : e)));
			}, [visible, reload]);

			// 版本号在每次面板转为可见时拉取：插件在宿主里更新后，切回面板即看到新版本号，无需整页刷新。
			// 失败静默保留现值（首拉失败则不显示）：纯展示信息，不污染面板错误条，也不在后台反复重试。
			React.useEffect(() => {
				if (!visible) return;
				api("version")
					.then((r) => setPluginVer(r && typeof r.version === "string" ? r.version : ""))
					.catch(() => { /* 拿不到就不显示版本，不影响面板 */ });
			}, [visible]);

			function run(name, fn) {
				setBusy(name); setError(""); setMessage("");
				return fn()
					.then(() => setMessage(t("ok")))
					.catch((e) => setError(String(e && e.message ? e.message : e)))
					.finally(() => setBusy(""));
			}
			function onError(e) { setError(String(e && e.message ? e.message : e)); }

			const shared = { conns, grants, projectPath, busy, run, reload, onError, askConfirm };
			// 版本号胶囊：钉在项目行最右侧。抽成局部变量让「只读态」与「编辑态」两种行都能复用，
			// 否则用户点了铅笔进入编辑后版本号就消失了。拿不到版本时不渲染，避免空白胶囊。
			const versionBadge = pluginVer
				? React.createElement("span", {
						className: "dbt-ver",
						style: {
							marginLeft: "auto", flex: "none",
							display: "inline-block", padding: "0 6px", borderRadius: "9px",
							border: "1px solid currentColor", fontSize: "11px", lineHeight: "16px",
							opacity: 0.75, whiteSpace: "nowrap",
						},
						title: t("pluginVersion") + ": v" + pluginVer,
						"aria-label": t("pluginVersion") + ": v" + pluginVer,
					}, "v" + pluginVer)
				: null;
			// 四视图常驻元素：Panel 渲染期构建一次，切 tab 不重建（状态保留），ManageView/GrantsView/ConsoleView 复用 shared
			const viewEls = {
				manage: React.createElement(ManageView, shared),
				grants: React.createElement(GrantsView, shared),
				console: React.createElement(ConsoleView, shared),
				// visible 含本视图是否被选中：keepMounted 让正文在后台存活，
				// 只看顶层 visible 会让 transfer/live 在其他视图下继续 2s 轮询。
				transfer: React.createElement(TransferView, Object.assign({}, shared, { visible: visible && view === "transfer" })),
			};
			return React.createElement(
				"div",
				{ className: "dbt-panel" },
				React.createElement(
					"div",
					{ className: "dbt-tabs", role: "tablist" },
					[["manage", t("viewManage")], ["grants", t("viewGrants")], ["browse", t("viewBrowse")], ["console", t("viewConsole")], ["transfer", t("viewTransfer")]].map(([v, label]) =>
						React.createElement("button", {
							key: v, className: view === v ? "active" : "",
							role: "tab", "aria-selected": view === v,
							onClick: () => setView(v),
						}, label)),
				),
				(projectEdited || !projectPath)
					? React.createElement(
						"div",
						{ className: "dbt-row" },
						// 填充式输入：裸 input 命中样式层 .dbt-row input 契约（去掉旧 dbt-card + 内联 padding hack）
						React.createElement("input", {
							placeholder: t("projectPathPlaceholder"), value: projectPath,
							onChange: (e) => { setProjectPath(e.target.value); setProjectEdited(true); },
							// 失焦时：输入与权威解析一致才收回自动跟随；用户填了自己的路径则保持手填态（不被权威值打回）
							onBlur: (e) => {
								const v = (e.target.value || "").trim();
								if (!v || v === resolvedRef.current) setProjectEdited(false);
							},
						}),
						// 编辑态同样显示版本号：否则用户一点铅笔，版本标签就消失
						versionBadge,
					)
					: React.createElement("div", { className: "dbt-row" },
						React.createElement("span", { className: "dbt-muted" }, t("projectLabel", { path: projectPath })),
						// 编辑图标：极简铅笔 SVG（验收要求无 emoji；svg aria-hidden，按钮 aria-label 提供语义）
						React.createElement("button", {
								className: "dbt-btn", onClick: () => setProjectEdited(true), "aria-label": t("edit"),
							},
								React.createElement("svg", { width: 12, height: 12, viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
									React.createElement("path", {
										d: "M8.6 1.4 L10.6 3.4 L4.2 9.8 L1.6 10.4 L2.2 7.8 Z",
										stroke: "currentColor", strokeWidth: 1.2, strokeLinejoin: "round",
									})),
							),
							// 刷新：重拉所有已展开的库/模式/表（agents 等外部建库后点一下即可见）
							React.createElement("button", {
								className: "dbt-btn", onClick: () => setTreeRefresh((x) => x + 1), "aria-label": t("trRefresh"), title: t("trRefresh"),
							},
								React.createElement("svg", { width: 12, height: 12, viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
									React.createElement("path", {
										d: "M10.5 6a4.5 4.5 0 1 1-1.32-3.18M10.5 1v2.5H8",
										stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round", strokeLinejoin: "round",
									})),
							)),
						// 版本号胶囊（与编辑态共用同一份 versionBadge，保证两种状态位置一致）
						versionBadge,
				error ? React.createElement("div", { className: "dbt-err", "aria-live": "polite" }, t("error") + ": " + error) : null,
				message ? React.createElement("div", { className: "dbt-msg", "aria-live": "polite" }, message) : null,
				// 视图常驻挂载 + hidden 切换：切 tab 保留各视图内部状态（控制台 SQL、浏览选中不丢）；
				// dbt-in 入场动画只在面板首次打开播一次（.dbt-view 类自带，常驻后不随 tab 重播）；
				// browse 撑满面板剩余高度（BrowsePane 内详情栏才能钉在面板最底部），active 控制首次激活才拉树。
				// .dbt-view 类的 display:flex 会盖过 hidden 的 UA 样式，故内联 display 同步切换
				["manage", "grants", "browse", "console", "transfer"].map((v) =>
					React.createElement("div", {
						key: v, className: "dbt-view", hidden: view !== v,
						style: v === "browse"
							? (view === "browse" ? { flex: "1 1 auto", minHeight: 0 } : { display: "none" })
							: (view === v ? undefined : { display: "none" }),
					},
						v === "browse"
							? React.createElement(BrowsePane, {
								ctx: props.ctx, conns, projectPath, grants, askConfirm,
								sessionId: sessionKey, // @表引用插入目标会话（与 project-context 解析同一会话标识）
								active: view === "browse", refreshTick: treeRefresh,
								onGoGrants: () => setView("grants"), // 空态引导直达授权页，避免用户自己找入口
							})
							: viewEls[v])),
				React.createElement("div", { className: "dbt-muted" }, t("footerHint")),
				confirmReq ? React.createElement(DangerDialog, { challenge: confirmReq, onClose: () => setConfirmReq(null) }) : null,
			);
		}

		function DbToolRoot(props) {
			const ctx = props.ctx;
			// 订阅宿主 locale 服务只为在语言切换时触发重渲染；文案由 t() 每次现读快照，
			// 因此不再把语言拼进 key —— 那会重建整棵面板，丢掉所有本地状态。
			React.useSyncExternalStore(
				React.useCallback(function (cb) {
					if (!ctx.locale || typeof ctx.locale.subscribe !== "function") return function () {};
					return ctx.locale.subscribe(cb);
				}, [ctx]),
				React.useCallback(function () {
					try {
						return ctx.locale && ctx.locale.getSnapshot ? ctx.locale.getSnapshot().active : currentLocale();
					} catch (e) { return currentLocale(); }
				}, [ctx]),
				function () { return "zh"; },
			);
			return React.createElement(Panel, {
				visible: props.visible,
				scope: props.scope,
				ctx: ctx, // 宿主 ctx 下传，Panel 透传给 BrowsePane
			});
		}

		// 依赖官方右侧栏（@deepseek-ai/dsh-client-ui-sidebar-right）的两个服务：
		// sidebarRightTabs = 页签类型注册表，slots = 席位居中器（sidebar.right.pane.tab / .title）。
		// locale 为 DSH 客户端通用服务（dsh.client.inject 里已声明 @deepseek-ai/dsh-client-locale）。
		const inject = ["slots", "sidebarRightTabs", "locale"];

		function apply(ctx) {
			ensureStyles();
			if (ctx.locale) {
				attachLocale(ctx.locale);
				ctx.effect(function () {
					const offZh = ctx.locale.register(LOCALE_NS, "zh", zh);
					const offEn = ctx.locale.register(LOCALE_NS, "en", en);
					return function () {
						try { offZh(); } catch (e) {}
						try { offEn(); } catch (e) {}
					};
				}, "dsh-db-tool: dictionaries");
			}
			// 官方右侧栏两段式注册：先声明页签类型，再在席位里按类型 id 挂正文与标题。
			// 类型 id 同时是席位 key（宿主用 definition.id 作 entryKey），故正文/标题与 id 一致。
			if (!ctx.sidebarRightTabs || !ctx.slots) {
				console.warn("[dsh-db-tool] 宿主未提供 sidebarRightTabs / slots 服务，右侧栏面板不会挂载");
				return;
			}

			// 页签正文：宿主注入标准 props { sessionId, useTabInfo, useSessions? }。
			// useTabInfo().tab.visible 同时表达「页签激活」与「右侧栏展开/非后台会话」，可直接当 visible 用。
			function DbToolBody(props) {
				// useTabInfo 在页签记录未提交时会 throw。异常一旦冒到宿主 SlotErrorBoundary，
				// 该席位条目会被 abdicate 永久除名（宿主 entriesOfSlot 过滤后无 delete 路径），
				// 即数据库页签在本进程内彻底消失且无法自愈 —— 故就地降级，不让它冒出去。
				let info;
				try {
					info = props.useTabInfo();
				} catch (e) {
					return React.createElement("div", { className: "dbt-panel" },
						React.createElement("div", { className: "dbt-muted" }, t("tabUnavailable")));
				}
				const cwd = typeof props.useSessions === "function"
					? props.useSessions(function (snapshot) {
						const row = snapshot && snapshot.byId ? snapshot.byId[props.sessionId] : undefined;
						return row ? row.cwd : undefined;
					})
					: undefined;
				return React.createElement(DbToolRoot, {
					ctx: ctx,
					visible: info.tab.visible,
					scope: { sessionId: props.sessionId, cwd: cwd },
				});
			}

			// 页签标题（chip）：数据库图标 + 当前语言标题，随语言切换重渲染。
			// 文案走 thunk（每次渲染现读 t()），不把语言拼进 key，避免切语言重建节点。
			function DbToolTitle() {
				React.useSyncExternalStore(
					React.useCallback(function (cb) {
						if (!ctx.locale || typeof ctx.locale.subscribe !== "function") return function () {};
						return ctx.locale.subscribe(cb);
					}, []),
					React.useCallback(function () {
						try {
							return ctx.locale && ctx.locale.getSnapshot ? ctx.locale.getSnapshot().active : currentLocale();
						} catch (e) { return currentLocale(); }
					}, []),
					function () { return "zh"; },
				);
				return React.createElement("span", {
					style: { display: "inline-flex", alignItems: "center", gap: 6 },
				}, icon(16), t("tabTitle"));
			}

			ctx.effect(function () {
				const disposer = ctx.sidebarRightTabs.register({
					id: TAB_ID,
					kind: TAB_ID,
					// 页签正文在切换页签 / 切会话 / 收起右侧栏时保持挂载：
					// Panel 的 view/projectPath/conns/grants 与 ConsoleView、TransferView 的状态全在 React 本地，
					// 默认的 keepMounted=false 会卸载正文，切回来就全丢。
					keepMounted: true,
					// 页签类型优先级：本插件无 patterns（不认领资源地址、是页类型），
					// priority 不参与路由排序，省略即 extension；显式声明只为可读性。
					priority: "extension",
					title: function () { return t("tabTitle"); },
					// guide 条目：右侧栏空态（无页签）时显示成入口卡片，点一下即打开本页签；
					// order 45 沿用旧工具栏的相对位置。
					guide: [{
						id: TAB_ID,
						order: 45,
						title: function () { return t("tabTitle"); },
						description: function () { return t("tabDesc"); },
						icon: DbIcon,
					}],
				});
				// 能力探测：keepMounted 自官方右侧栏 0.1.7-rc.1 起才有，旧版本会静默忽略它，
				// 表现为切页签/切会话后面板状态全部归零且无任何报错。读回注册结果比收紧 engines 更能覆盖实情。
				try {
					const registered = ctx.sidebarRightTabs.get && ctx.sidebarRightTabs.get(TAB_ID);
					if (registered && registered.keepMounted !== true) {
						console.warn("[dsh-db-tool] 当前 DSH 版本不支持 keepMounted，切换页签/会话后面板状态会丢失，请升级 DSH");
					}
				} catch (e) { /* 探测失败不影响主流程 */ }
				return disposer;
			}, "dsh-db-tool: register tab type");

			ctx.effect(function () {
				return ctx.slots.inject("sidebar.right.pane.tab", function () {
					return ctx.slots.register({ name: "sidebar.right.pane.tab", key: TAB_ID }, DbToolBody);
				});
			}, "dsh-db-tool: register tab body");

			ctx.effect(function () {
				return ctx.slots.inject("sidebar.right.pane.tab.title", function () {
					return ctx.slots.register({ name: "sidebar.right.pane.tab.title", key: TAB_ID }, DbToolTitle);
				});
			}, "dsh-db-tool: register tab title");

			// @database: 库引用 / @db: 表引用 / @col: 字段引用 / @row: 行引用接入宿主对话文本管线：识别规则 + 四个 chip 渲染席位。
			// uiConversation 是可选服务（不在 inject 里）：官方契约（framework/service 文档「Optional: omit
			// inject and query with ctx.get() at the use site」）下，未声明 inject 的服务属性在 vendored
			// cordis 的 Context 代理上是「读取即抛」——裸写 ctx.uiConversation 会把整个 apply 打成
			// "cannot get property "uiConversation" without inject"，插件 fiber 直接 failed，右侧栏
			// 完全不显示（1.9.23 真机实测）。可选服务必须走 ctx.get() 查询：缺失返回 undefined，
			// 整体跳过（记号退化为普通文本，不影响输入框插入）。极旧宿主连 ctx.get 都没有时同样跳过。
			const uiConversation = typeof ctx.get === "function" ? ctx.get("uiConversation") : undefined;
			if (uiConversation && uiConversation.userText) {
				ctx.effect(function () {
					return uiConversation.userText.register(DB_MENTION_RULE);
				}, "dsh-db-tool: register db mention rule");
				for (const chip of [["db-database", DbDatabaseChip], ["db-table", DbTableChip], ["db-column", DbColumnChip], ["db-row", DbRowChip]]) {
					ctx.effect(function () {
						return ctx.slots.register({ name: "conversation.user.text.node", key: chip[0] }, chip[1]);
					}, "dsh-db-tool: register " + chip[0] + " mention chip");
				}
			}
			// 引用 chip 的提交序列化源（同款可选服务查询）：注册成功才启用 insertReference 的 chip
			// 插入路径（insertDbMention 以 dbMentionSourceDisposer 判定），注册失败/旧宿主缺服务时
			// 引用退化为纯文本记号插入——绝不插入没有 codec 的 chip（会挡发送）
			const inputTriggers = typeof ctx.get === "function" ? ctx.get("inputTriggers") : undefined;
			if (inputTriggers && typeof inputTriggers.registerSource === "function") {
				ctx.effect(function () {
					registerDbMentionSource(inputTriggers);
					return unregisterDbMentionSource;
				}, "dsh-db-tool: register db mention trigger source");
			}
		}
		exports.apply = apply;
		exports.inject = inject;
		// 测试面：单元格写回 + 控制台工具纯函数 + ConsoleView（集成测试浅渲染元素树）+ Panel/TransferView/TransferLogView（传输日志降级结构断言）
		exports.__testables = {
			dialectOf, quoteIdent, parseCellText, isTruncatedCell, isBlobCell,
			buildUpdate, buildRedisOp, buildMongoOp, renderStatementWithParams,
			splitSqlStatements, fmtDialectOf, toCsv, toJson, fmtMs,
			sortRows, slicePage, ResultSetGrid,
			classifyHead, ConsoleView,
			Panel, TransferView, TransferLogView,
			urlToFieldsPatch,
			lastPageOf, clampJumpPage,
			ConnDialog, buildEditForm, EMPTY_FORM, hasAdvancedTls, SSL_TAB_KINDS, ensureStyles,
			kindLabel, groupByKind,
			ManageView, GrantsView,
			BrowseTree, BrowsePane, PreviewGrid,
			FILTER_OPS, FILTER_VALUELESS, FILTER_TWO_VALUES,
			buildDatabaseMention, buildDbMention, buildDbColMention, buildRowMention,
			parseDatabaseMention, parseDbMention, parseDbColMention, parseRowMention,
			DB_MENTION_RULE, DbDatabaseChip, DbTableChip, DbColumnChip, DbRowChip, insertDbMention,
			DB_MENTION_SOURCE, DB_MENTION_SOURCE_NAME, registerDbMentionSource, unregisterDbMentionSource,
		};
		return module.exports;
	},
});
// Stryker restore all
