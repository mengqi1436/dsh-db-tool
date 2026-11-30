# 数据浏览 @表/字段引用：改动前后对照取证

本轮 UI 变更 = **对象树表行 @ 入口** 与 **数据预览列头 @ 入口**（字段引用双击手势无静态视觉差，由操作演示覆盖）。两张场景各亮/暗一组；机制一致：viewport 500×774、@2x 采集，浏览器 colorScheme 由 Playwright 上下文显式设为同侧，画布底色用宿主主题 token 解析值（亮 `#ffffff` / 暗 `#151517`）、文字取 `--dsw-alias-label-primary` 解析值；两版均为各自提交干净构建 `dist/` + 各自真实 `client.js` + 真实插件 HTTP API（连接/授权/审计链路全真实，sqlite 示例库 orders 五列含数据），React 18 走真实渲染路径；页签/席位/语言三个宿主服务以最小桩替代（与 tests/client 同语义）。

- Before = `4de5fbb`（1.9.28：表引用在面包屑行、字段引用在结构页字段行，树行/列头无 @ 入口）
- After = 本变更（树表行 + 数据预览列头新增 @ 入口；悬停浮现形态不变）

## 场景 1：对象树表行 @ 入口（悬停浮现）

- 场景：数据浏览页签 → 展开树壳 → 连接「示例库」→ main → 选中 `orders` 表；鼠标悬浮对象树 orders 行
- DOM 机器校验：Before 树内 `.dbt-mention-btn` 为 0；After 每个表行各 1 个（示例树 3 行表 → 3 个），点击插入 `@db:<连接>/<库>/<表>` 且 stopPropagation 不触发行选中/展开
- 像素机器校验：四图与底色亮度差 > 60 的文字像素占比 2.62%–2.78%（> 0 判有效）

| 主题 | Before（4de5fbb） | After（本变更） |
|---|---|---|
| 亮色 | [light/before-1-tree-row-hover.png](light/before-1-tree-row-hover.png) | [light/after-1-tree-row-hover.png](light/after-1-tree-row-hover.png) |
| 暗色 | [dark/before-1-tree-row-hover.png](dark/before-1-tree-row-hover.png) | [dark/after-1-tree-row-hover.png](dark/after-1-tree-row-hover.png) |

## 场景 2：数据预览列头 @ 入口（悬停浮现；双击列头 = 同义主手势）

- 场景：同一选中态切「数据」预览，鼠标悬浮 `user_id` 列头
- DOM 机器校验：Before 列头无 @ 按钮、无双击手势；After 五个列头各有 @ 按钮（悬停浮现）并挂双击手势（插入该字段 `@col:` 记号）
- 像素机器校验：四图文字像素占比 2.55%–2.79%（> 0 判有效）

| 主题 | Before（4de5fbb） | After（本变更） |
|---|---|---|
| 亮色 | [light/before-2-header-hover.png](light/before-2-header-hover.png) | [light/after-2-header-hover.png](light/after-2-header-hover.png) |
| 暗色 | [dark/before-2-header-hover.png](dark/before-2-header-hover.png) | [dark/after-2-header-hover.png](dark/after-2-header-hover.png) |

## 操作演示（本轮手势，亮色，面板本体）

@ 入口全部悬停浮现；demo-1 为静止态（入口全部隐藏、不显眼）。字段引用的主手势是**双击**（结构页字段行 / 数据预览列头），双击动作本身无静态视觉差，插入结果落在宿主对话输入框（离线取证环境无宿主对话，无法成像，由测试契约覆盖）：

| 步骤 | 截图 |
|---|---|
| 1 静止态（入口隐藏） | [demo/demo-1-rest.png](demo/demo-1-rest.png) |
| 2 悬停对象树表行 → @ 浮现（点击 = 插入表引用） | [demo/demo-2-tree-row-hover.png](demo/demo-2-tree-row-hover.png) |
| 3 悬停数据预览列头 → @ 浮现（双击 = 插入字段引用） | [demo/demo-3-header-hover.png](demo/demo-3-header-hover.png) |
| 4 悬停结构页字段行 → @ 浮现（双击 = 插入字段引用） | [demo/demo-4-structure-row-hover.png](demo/demo-4-structure-row-hover.png) |

## 限制

插入结果（`@db:` / `@col:` 记号进入会话输入框、对话内渲染为引用 chip）需要运行中的 DSH 宿主对话才能成像，离线取证环境无法真实呈现；插入链路与渲染由 `tests/client/table-mention.spec.ts` 的 38 条契约覆盖。
