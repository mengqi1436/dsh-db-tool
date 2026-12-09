# 数据锁「部分数据」行级上限（cap）前后对照取证

用户反馈：勾选库/表后仍能翻页浏览全部数据。根因：1.9.43 的行级约束（50 行硬上限、禁翻页、无总数）只对配置了日期/抽样规则的表生效——仅库/表白名单（无规则）的范围内表照常整表翻页并返回总数，自由 SQL 读取与传输源同样未收口。本目录为 Before（master 基线 `57e9f1c` = 1.9.43）/ After（本分支）对照。

## 场景

| 场景 | 内容 | Before / After 差异 |
| --- | --- | --- |
| scene1 | 「项目授权」面板，「部分数据」编辑器展开（库 `main` + 表白名单 `users`/`logs`，无规则） | After 编辑提示改为「部分数据模式下所有表单次最多读取 50 行、不支持翻页，自由 SQL 读取与传输源被拒」；Before 为旧提示「锁内表不可翻页，自由 SQL 被拒，传输不可参与」（对比 `dom-checks.json` scene1） |
| scene2 | 「数据浏览」打开 `main → logs`（白名单内、无规则的 cap 表，60 行） | After 分页条替换为「数据锁 · 锁内表：单次最多 50 行，不支持翻页」，无翻页按钮、无总数；Before 为普通分页条（`\|◀ ◀ 第/2页 ▶ ▶\| 共 60 行`）且「下一页」可用 |

## 真实性（docs/ui-screenshot-guidance.md）

- 真实 `dist/`（真实插件 HTTP API + 授权/审计/数据锁闸门链路），两个变体各自真实 `client.js`（Before = `57e9f1c` 提交版 + 该提交构建的 dist、After = 本分支），真实 React 18 渲染路径（esbuild IIFE），真实 sqlite 示例库（`users` 3 行 / `logs` 60 行）。两侧配置同一份 `dataScope`：`main` 库 + `users`/`logs` 表白名单、无日期/抽样规则——差异全部来自服务端与前端对 cap 表的行为。
- 宿主主题取真实 token 解析值：底色 `--dsw-alias-bg-base`（亮 `#ffffff` / 暗 `#151517`）、字色 `--dsw-alias-label-primary`（亮 `#0f1115` / 暗 `#f9fafb`）；浏览器配色方案显式设置且与画布同侧（Playwright `colorScheme`），亮/暗各拍一组。
- Before / After 场景、viewport（500×774@2x）、主题、缩放一致；页签/席位/语言宿主服务用最小桩（与 tests/client 同语义），业务逻辑全部走真实产物（`window.__ModuleLoader__` + `exports.apply(ctx)` 真实注册链路）。

## 机器校验

- `dom-checks.json`：scene1 提示文案（Before 仅 `hintOldLockedOnly`、After `hintCapAllTables` + `hintTransferSource`）；scene2 分页条（Before `hasNextButton=true` + `totalShown=true`、After `footerHasLockBadge=true` + 翻页按钮与总数均无）。
- `pixel-checks.json`：每图文字像素占比（与画布底色亮度差 > 60）必须 > 0；实测 2.85%–3.24%。
