# 数据浏览多表页签 + 筛选持久：改动前后对照取证

- 场景（Before / After 完全同脚本交互）：数据浏览 → 对象树展开 `示例库 → main` → 点 `users` → 数据预览 →
  筛选 `city 包含 北京`（匹配 90 行）→ 下一页（第 2/2 页）→ **场景 1 截图** → 点树内 `orders` → **场景 2 截图** →
  切回 `users`（Before 走树行 = 旧手势；After 走页签 = 新手势，同一意图「切回该表」）→ **场景 3 截图**
- viewport 500×774，@2x 采集（成图 1000×1548），亮/暗各一组；浏览器 colorScheme 由 Playwright 上下文
  显式设为同侧（`colorScheme: 'light' | 'dark'`），画布底色用宿主主题 token 解析值（亮 `#ffffff` / 暗 `#151517`），
  文字色同侧（`--dsw-alias-label-primary`）
- **Before = `134d686`**（1.9.30，改动前 master）：无页签条；打开 orders 后切回 users，筛选被复位
  （场景 3：`▽ 筛选` 无计数、第 1/3 页、共 130 行）——即用户反馈的痛点
- **After = 本分支工作区**：页签条并开 users / orders（场景 2）；切回 users 筛选与页码原样保持
  （场景 3：`▽ 筛选 · 1`、匹配 90 行、第 2/2 页），且零重新请求（快照恢复）
- 两版均为各自提交/工作区真实构建 `dist/` + 各自真实 `client.js` + 真实插件 HTTP API（`DbToolHttpServer`
  loopback + 临时 home：sqlite 连接 + ro 授权，授权/审计链路全真实），React 18 UMD 走真实渲染路径，
  CodeMirror 用仓库真实 `vendor/codemirror-sql.cjs`；数据源为真实 sqlite 示例库（node:sqlite 建库：
  12 表 + 1 视图，users 130 行其中 city='北京' 恰 90 行 → 筛选后 2 页，orders 123 行）
- DOM 机器校验（dom-checks.json，亮暗 × 前后共 8 组）：Before 场景 2 浏览区页签数 0，After 场景 2 页签
  `users`/`orders` 两枚；Before 场景 3 页脚 `共 130 行` + `▽ 筛选`（无计数）+ 页码输入值 1；After 场景 3
  页脚 `匹配 90 行` + `▽ 筛选 · 1` + 页码输入值 2
- 像素机器校验（pixel-checks.json）：12 图与底色亮度差 > 60 的文字像素占比 2.30%–9.65%（> 0 判有效），
  全部 1000×1548
