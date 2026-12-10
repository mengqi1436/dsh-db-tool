# 数据锁读取范围逐表/逐模式/逐库配置 前后对照取证

用户需求：某些表放开为读取全部数据、某些表限制为部分数据（逐表单独配置）；也可按模式（schema）配置，与表级组合。本目录为 Before（master 基线 `cfe9d74` = 1.9.44）/ After（PR 分支 `agent/per-table-data-scope-bfefcd67990f`）对照。

## 场景

| 场景 | 内容 | Before / After 差异 |
| --- | --- | --- |
| scene1 | 「项目授权」面板，PG 连接（分字段、默认库 `app`）展开「部分数据」编辑器，勾选库 `app`，同一份 legacy 配置（库键表清单 `orders`/`audit`/`customers`） | After：库行带「全部数据/部分数据」chips，下方渲染模式（schema）层（`模式: public` / `模式: sales`，各带范围 chips + 表级白名单），编辑提示为三级范围文案（`编辑提示逐级可配`）；Before：无模式层、无范围 chips、旧版编辑提示（`dom-checks.json` scene1 `editorHintThreeLevel`/`schemaRows`） |
| scene2 | 同一面板，After 侧写入三级新配置（`schemaModes: app.sales=full` + `app.public: orders=full`/`audit` + `app.sales: customers`）；Before 侧为其唯一能表达的 legacy 等价态（新配置键在 Before 归一校验 400，无法保存） | After：schema 行就位 + `orders` 表条目带「全部数据」chip（`ordersFullChip`）；Before：与 scene1 同态——两图像素一致属预期（Before 无法表达该配置，非取证缺陷） |
| scene3 | 「数据浏览」打开 `app → public → orders`（120 行），滚动到分页页脚居中 | After（orders 配置为全部数据）：分页条 + `共 120 行` 总数、无锁徽标；Before（同表在 legacy 配置下为部分数据）：`单次最多 50 行，不支持翻页` 锁提示、无翻页无总数 |

## 真实性（docs/ui-screenshot-guidance.md）

- 真实 `dist/`（真实 store/manager/HTTP 闸门链路）：Before = `cfe9d74` 检出独立构建，After = 本分支构建；各自真实 `client.js`（Before 版无 `databaseModes` 字样，After 版含，构树时已核对）。
- 真实示例数据：Docker PostgreSQL 17（`app` 库，`public.orders` 120 行 / `public.audit` 40 行 / `sales.customers` 25 行）+ 真实 sqlite（`users` 3 行 / `logs` 60 行）；连接为分字段形态（数据锁默认库定位依赖，与生产一致）。
- 真实 React 18 渲染路径（esbuild IIFE）；宿主 services（slots/sidebarRightTabs/locale）用与 tests/client 同语义的最小桩，`window.__ModuleLoader__.load + exports.apply(ctx)` 真实注册链路挂载面板；数据全部经真实插件 HTTP API（含数据锁服务端闸门）。
- 宿主主题取真实 token 解析值：底色 `--dsw-alias-bg-base`（亮 `#ffffff` / 暗 `#151517`）、字色 `--dsw-alias-label-primary`（亮 `#0f1115` / 暗 `#f9fafb`）；浏览器配色方案显式设置且与画布同侧（CDP `Emulation.setEmulatedMedia`），亮/暗各一组。
- Before / After 场景、viewport（500×774 @2x，PNG 1000×1548）、主题、缩放一致；截图前把对照页脚 `scrollIntoView` 居中（两侧同条件）。

## 机器校验

- `dom-checks.json`：scene1 三级提示/模式层/范围 chips/表清单；scene2 schema 行 + orders 全部数据 chip；scene3 总数 vs 锁提示。逐项断言，12 组全部按契约成立（`scene3.after` 仅 `totalShown`、`scene3.before` 仅 `lockedHint`）。
- `pixel-checks.json`：每图与画布底色亮度差 > 60 的文字像素占比必须 > 0；实测 3.7%–4.4%。
- 哈希唯一性：12 图中 10 张 md5 互异；唯一重复为 `before-scene1 == before-scene2`（同主题）——Before 无法表达三级新配置，两场景下其面板状态本就相同，属预期而非取证缺陷；After 侧 6 张全部互异。

## 边界说明

- schema 级取证场景基于真实 PG（Docker）；MySQL/MongoDB/SQLite/Oracle/DM 无 schema 层，此类连接配置 `db.schema` 键会被服务端 400（tests/http/api.spec.ts 契约）。
- 传输源禁用、规则表恒部分数据等行为不在本组场景内，由 `tests/tool/data-scope-manager.spec.ts` 契约覆盖。
