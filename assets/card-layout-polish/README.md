# 授权卡数据范围编辑器布局美化：改动前后对照取证

- 需求：将卡片布局进行调整，更美观（承接数据锁三级读取范围编辑器：编辑器展开后内容挤在 200px 窄卡里，chips 与表规则输入大量折行）。
- 场景：项目授权页签，2 条样本连接（生产 PG postgresql = rw + scoped 三级配置 / 本地示例 SQLite sqlite = rw + scoped），编辑器展开操作两侧完全一致。全部走真实插件 HTTP API（真实 `dist/` 构建 + 各自版本真实 `client.js` + React 18 真实渲染，渲染前按宿主 `apply()` 同款先注入完整样式表）；样本库真实：PG 为本机 Docker PostgreSQL 17（127.0.0.1:15432/app，public.orders 120 行 / public.audit / public.customers / sales.customers），SQLite 为真实文件库。
- viewport 500×774，@2x 采集（成图 1000×1548），亮/暗各一组；浏览器 `colorScheme` 由 CDP `Emulation.setEmulatedMedia` 显式设置且与画布同侧，画布底色/文字色用宿主主题 token 解析值（暗 `#151517`/`#f9fafb`、亮 `#ffffff`/`#0f1115`）。
- Before = `c9093a8`（PR #92 数据锁三级读取范围分支头：chips 用不存在的 `--dbt-primary`/`--dbt-border` token 名、编辑器展开仍挤在窄卡、裸 borderTop 分隔、无可见小节标题）。After = 本工单改动（展开卡 `:has` 提升整行、内嵌 surface-strong 面板、chips 主题 token + `aria-pressed`、可见「数据范围」小节标题、库/模式/表名 mono、操作按钮右对齐）。**两版服务端 `dist/` 完全相同**（本工单只改 `client/client.js`，不改任何服务端代码），仅 `client.js` 版本不同；场景、viewport、主题、缩放两侧一致。

## 场景

| 场景 | 内容 |
| --- | --- |
| scene1 | 授权面板总览（编辑器收起）：卡片网格 + 双 seg 堆叠；After 新增可见「数据范围」小节标题 |
| scene2 | PG 编辑器展开：库 → 模式(public/sales) → 表三级；orders 勾选并设「全部数据」、audit 勾选并设「日期筛选」（列/天数/起止输入行展开） |
| scene3 | sqlite 编辑器展开（两层 kind）：users 勾选并设「日期筛选」——表规则编辑行的排布对照 |

## DOM 机器校验（dom-checks.json）

逐场景断言展开编辑器那张卡的布局与样式（Before/After 同场景同操作）：

- **整行提升**：After scene2/scene3 展开卡 `grid-column: 1/-1`、卡宽 444px；Before 恒 `auto/auto`、218px（窄卡）。
- **内嵌面板**：After 展开体背景 = `--dbt-surface-strong` 解析值（暗 `rgba(120,120,128,0.18)` / 亮 `rgba(120,120,128,0.14)`）；Before 无面板（裸 borderTop）。
- **chips 主题色**：After 激活 chip 描边+文字 = `--dbt-accent` 解析值（暗 `rgb(10,132,255)` / 亮 `rgb(0,122,255)`，随主题反转）；Before 无 `aria-pressed`（旧写法无该属性）。
- **可见小节标题**：After 正文含「数据范围」（Before 仅 aria-label，不可见）。
- **mono 字体**：After 表名（orders/users）font-family 命中 monospace 栈；Before 未设置。
- **场景等价**：dateRuleVisible（表规则输入行）Before/After 一致=true、schemaRows（PG 模式层）一致=true——两侧展示同一业务状态，差异纯为布局。

## 像素机器校验（pixel-checks.json）

- 页面内采样：与画布底色亮度差 > 60 的前景像素占比全部 > 0（2.74%–8.59%，无「整图发黑」）。
- 画布底色为宿主 token 解析值（亮 `#ffffff` / 暗 `#151517`），浏览器配色方案显式同侧设置。
