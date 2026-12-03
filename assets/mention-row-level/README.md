# @row: 行引用（数据行 @ 引用）前后对照取证

用户需求：数据浏览里每条数据点开后也能引用（承接库/表/字段 @ 引用）。本目录为 Before（master 基线 `f722943`）/ After（本分支）对照。

## 场景

| 场景 | 内容 | Before / After 差异 |
| --- | --- | --- |
| scene1 | 打开「示例库 → main → users」数据预览，点开第 1 行 `name` 列单元格（张三）后的底部详情栏 | After 详情栏标题行名前多一个常显 @ 入口（`把当前行以 @row: 引用…`），Before 无 |
| scene2 | 对话文本 `看这行数据 @row:c1/main/users/id=1 帮我核对完整记录`（真实 uiConversation 规则 + 真实 db-row 席位渲染） | After 渲染 `@users.id=1` 引用 chip（business 蓝、title 全记号），Before 无席位 → 纯文本记号 |

## 真实性（docs/ui-screenshot-guidance.md）

- 真实 `dist/`（真实插件 HTTP API + 授权/审计链路），两个变体各自真实 `client.js`（Before = `f722943^` 版构建产物工作树、After = 本分支），真实 React 18 UMD 渲染路径，真实 sqlite 示例库（`/tmp/dbt-shot/sample.db`，users 3 行）。
- 宿主主题取真实 token 解析值：底色 `--dsw-alias-bg-base`（亮 `#ffffff` / 暗 `#151517`）、字色 `--dsw-alias-label-primary`（亮 `#0f1115` / 暗 `#f9fafb`）；浏览器配色方案显式设置且与画布同侧（Playwright `colorScheme`），亮/暗各拍一组。
- Before / After 场景、viewport（500×774@2x）、主题、缩放一致。
- 页签/席位/语言宿主服务用最小桩（与 tests/client 同语义），业务逻辑全部走真实产物；会话输入框为静默接收桩（`window.__DEMO_INSERTED__` 供接线探针）。

## 机器校验

- `dom-checks.json`：详情栏 @ presence / title 文案、@ 在「值 · 列名」前（名前顺序）、接线探针（点击行 @ 后宿主桩还原完整 `@row:c1/main/users/id=1 ` 记号）、对话 chip 计数/label/title/颜色。
- `pixel-checks.json`：每图文字像素占比（与底色亮度差 > 60）必须 > 0。
