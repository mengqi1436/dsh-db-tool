# 对话引用 chip 官方形态对照取证

本轮 UI 变更 = **对话中的 @ 表/字段引用 chip 换官方引用 chip 形态**：Before 为灰底描边胶囊（`@db:` / `@col:` 前缀 + 名称），After 为官方引用 chip 同款（`@` 标记 + 表名 / 表.列，business 蓝文字、无边框）。一张场景亮 / 暗各一组；机制与 `docs/ui-screenshot-guidance.md` 一致：

- Before = `a5ee57b`（master 合并 #65 后；chip 渲染 `dbt-mention-ns` + 灰边框）
- After = 本变更（`dbt-mention-marker` + business 蓝，`color` 取 `--dsw-alias-state-business-primary`）

两组都跑真实产物：各自提交的真实 `client.js`（`__testables.DbTableChip` / `DbColumnChip` + 真实 `ensureStyles()` 样式注入）、真实 React 18（/umd 构建真实渲染路径）、`parseDbMention` / `parseDbColMention` 真实解析数据。画布底色 `--dsw-alias-bg-base`（亮 `#ffffff` / 暗 `#151517`）、正文 `--dsw-alias-label-primary`（亮 `#0f1115` / 暗 `#f9fafb`）、引用蓝 `--dsw-alias-state-business-primary`（亮 `rgb(65,118,230)` / 暗 `rgb(122,170,255)`）均为宿主 `dsh-client-ui-theme` 真实 token 解析值；浏览器 colorScheme 由 Playwright 上下文显式设为同侧；viewport 500×774、@2x 采集。

- 场景：用户消息行内两个引用 chip——表 `@db:c1/mydb/orders`、字段 `@col:c1/mydb/orders/user_id`，句子「看下 ⦙chip⦙ 这张表和 ⦙chip⦙ 字段的分布」

| 主题 | Before（a5ee57b） | After（本变更） |
|---|---|---|
| 亮色 | [light/before-chip.png](light/before-chip.png) | [light/after-chip.png](light/after-chip.png) |
| 暗色 | [dark/before-chip.png](dark/before-chip.png) | [dark/after-chip.png](dark/after-chip.png) |

## DOM 机器校验（截图页内 getComputedStyle）

| 检查项 | Before | After |
|---|---|---|
| chip 数 | 2 | 2 |
| 前缀节点 | `.dbt-mention-ns` ×2（`@db:` / `@col:`） | `.dbt-mention-marker` ×2（`@`），无 `.dbt-mention-ns` |
| label | `orders`、`orders.user_id` | `orders`、`orders.user_id`（不变） |
| color | 继承正文（亮 `rgb(15,17,21)` / 暗 `rgb(249,250,251)`） | business 蓝（亮 `rgb(65,118,230)` / 暗 `rgb(122,170,255)`） |
| border | `rgba(127,127,127,.45)` solid | none |

## 像素机器校验

与画布底色亮度差 > 60 的文字像素占比（判废线 0）：亮 Before 3.04% / After 3.04%，暗 Before 3.25% / After 3.20%。

## 边界：输入框内的引用 chip 未成像

侧边栏 @ 入口在**对话输入框**里插入的是宿主 `conversation.input` 的正式引用 chip（`insertReference` → 宿主 Lexical 编辑器的 `ReferenceChipNode`），渲染与配色完全由宿主组件承担（官方 ReferenceChip：`@` 标记 + label、business 蓝、悬停淡色底）——离线取证环境没有宿主对话可成像（与 `assets/table-mention/` 操作演示同一边界），该路径由 `tests/client/table-mention.spec.ts` 契约覆盖：chip 四字段（source/ref/label/clipboardText）、捕获 span、触发源注册（codec 提交序列化还原记号原文）、未注册/旧宿主回退纯文本。
