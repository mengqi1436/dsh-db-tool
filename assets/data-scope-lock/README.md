# 数据锁（数据范围）前后对照取证

用户需求：项目级数据访问控制（锁权限）——按角色区分「部分数据 / 全部数据」，并约束 AI 读取范围；锁内表日期筛选 / 随机抽样 ≤50 行、禁用翻页。本目录为 Before（master 基线 `452eefb`）/ After（本分支）对照。

## 场景

| 场景 | 内容 | Before / After 差异 |
| --- | --- | --- |
| scene1 | 「项目授权」面板，授权卡片的「数据范围」段展开「部分数据」编辑器（库勾选 `main` + 表级白名单） | After 卡片内多出「全部数据 / 部分数据」seg 与可展开编辑器（编辑提示、库勾选 `库: main`、表规则）；Before 无该段（对比 `dom-checks.json` scene1） |
| scene2 | 「数据浏览」打开 `main → logs`（抽样锁表）数据预览 | After 分页条替换为「数据锁·抽样 · 锁内表：单次最多 50 行，不支持翻页」且无翻页按钮；Before 为普通分页条（`|◀ ◀ 第/2页 ▶ ▶| 共 60 行`）且「下一页」可用 |

## 真实性（docs/ui-screenshot-guidance.md）

- 真实 `dist/`（真实插件 HTTP API + 授权/审计/数据锁闸门链路），两个变体各自真实 `client.js`（Before = `452eefb` 提交版、After = 本分支），真实 React 18 渲染路径（esbuild 打包 react/react-dom 18.3.1 IIFE），真实 sqlite 示例库（`users` 3 行 / `logs` 60 行，After 对该连接配置 `dataScope`：`main` 库白名单 + `logs` 抽样规则）。Before 服务端为 `452eefb` 构建产物（无数据锁语义）。
- 宿主主题取真实 token 解析值：底色 `--dsw-alias-bg-base`（亮 `#ffffff` / 暗 `#151517`）、字色 `--dsw-alias-label-primary`（亮 `#0f1115` / 暗 `#f9fafb`）；浏览器配色方案显式设置且与画布同侧（Playwright `colorScheme`），亮/暗各拍一组。
- Before / After 场景、viewport（500×774@2x）、主题、缩放一致；页签/席位/语言宿主服务用最小桩（与 tests/client 同语义），业务逻辑全部走真实产物（`window.__ModuleLoader__` + `exports.apply(ctx)` 真实注册链路）。

## 机器校验

- `dom-checks.json`：scene1 范围 seg / 编辑器提示 / 库勾选 presence（Before 全 false、After 全 true）；scene2 分页条锁徽标文案与「下一页」按钮 presence（Before hasNextButton=true、After=false）。
- `pixel-checks.json`：每图文字像素占比（与画布底色亮度差 > 60）必须 > 0；实测 1.77%–3.25%。
