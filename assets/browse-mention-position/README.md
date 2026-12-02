# @ 引用入口名前常显 + 面包屑表身份补全 + 筛选按表独立：改动前后对照取证

- 场景（Before / After 完全同脚本交互，各场景仅悬停一处）：
  1. **树与面包屑**：展开 演示库（PG）→ `capdemo` → `public`，点 `users` 行（开页签 + 预览），悬停 `users` 树行
  2. **数据预览 + 筛选**：点 `orders` 开第二页签 → 切回 `users` 页签 → 「数据预览」视图 → `▽ 筛选` → `city 包含 北京`（匹配 90 行）→ 悬停 `id` 列头
  3. **视图与结构页**：点 `beijing_users`（视图，面包屑出类型 + 注释）→ 「结构」→ 悬停首条字段行
- viewport 500×774，@2x 采集（成图 1000×1548），亮/暗各一组；浏览器 colorScheme 由 Playwright 上下文
  显式设为同侧（`colorScheme: 'light' | 'dark'`），画布底色用宿主主题 token 解析值（亮 `#ffffff` / 暗 `#151517`）
- **Before = `c9bc704`**（当前 master，含 #77 值清单筛选的 ▽/≡ 双钮列头）：@ 悬停才浮现且缀在表注释/名称之后
  （树行 `users 注释 @`、列头 `id ▽ ≡ @`、结构行尾列 @）；面包屑无注释无类型；页签无筛选徽标
- **After = 本分支工作区**（已合并 master，保留 #77 双钮）：@ 常显在名称之前（树行 `@ users 注释`、
  列头 `@ id ▽ ≡`、结构行 `@ 字段名`）；面包屑 `@ users · 用户主表（含北京 90 人）`（视图带 `· VIEW`）；
  有筛选的页签带 ▽1 徽标
- 两版均为各自提交/工作区真实构建 `dist/` + 各自真实 `client.js` + 真实插件 HTTP API（`DbToolHttpServer`
  loopback + 临时 home：真实 PG 17 示例库 `capdemo`（users 130 行其中 city='北京' 恰 90 行、orders 123 行、
  invoices 40 行、products 20 行、视图 beijing_users，全带中文 COMMENT），授权/审计链路全真实，
  React 18.3 UMD 走真实渲染路径
- DOM 机器校验（dom-checks.json，亮暗 × 前后共 12 组）：Before 树行 `treeRowAtBeforeName=false`、
  `crumbAtBeforeName=false`、列头 `thText=id▽≡@`、无徽标、结构行 7 列；After 全部反转（`@` 在名前、
  `thText=@id▽≡`、`tabBadge=▽1`、面包屑出 `用户主表（含北京 90 人）` 与 `· VIEW`、结构行 6 列首格 `@id`）；
  两版 `footerText` 均含「匹配 90 行」（筛选行为无回归）
- 像素机器校验（pixel-checks.json）：12 图与底色亮度差 > 60 的文字像素占比 1.14%–3.27%（> 0 判有效），
  全部 1000×1548
- 注：分支已合并 master（#77 值清单筛选，冲突裁决保留 #77 的 ▽/≡ 双钮 + 本 PR 的 @ 常显名前，
  移除旧悬停钮），对照图在合并后的工作区重摄——Before/After 的列头均含 ▽/≡ 双钮，差异即本 PR 改动
