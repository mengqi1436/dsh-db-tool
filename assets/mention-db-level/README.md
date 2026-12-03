# @ 引用扩展到库粒度：改动前后对照取证

- 场景（Before / After 完全同脚本交互）：
  1. **对象树**：展开树壳 → 展开 演示 PG 连接 → 库行 `capdemo` / `caparch` 可见，悬停 `capdemo` 库行
  2. **面包屑**：展开 `capdemo` → 展开 `public`（PG 系三层）→ 点 `users` 开表，面包屑全景
- viewport 500×774，@2x 采集（成图 1000×1548），亮/暗各一组；浏览器 colorScheme 由 Playwright 上下文
  显式设为同侧（`colorScheme: 'light' | 'dark'`），画布底色用宿主主题 token 解析值（亮 `#ffffff` / 暗 `#151517`）
- **Before = `dd201d8`**（master 1.9.39）：@ 入口只在表行/面包屑表名/字段行/列头（库行与面包屑库段无 @）
- **After = 本分支工作区**：库行与面包屑库段新增常显 @ 入口（树行 `@ capdemo`、面包屑 `演示 PG › @ capdemo.public › @ users`），
  表行/表名/字段行/列头 @ 照旧（无回归）
- 两版均为各自提交/工作区真实构建 `dist/` + 各自真实 `client.js` + 真实插件 HTTP API（`DbToolHttpServer`
  loopback + 临时 home：真实 PG 17 示例库，连接下双库 `capdemo`（users 130 行其中 city='北京' 恰 90 行、
  orders 123 行、products 20 行、视图 beijing_users，全带中文 COMMENT）与 `caparch`（old_orders 40 行），
  授权/审计链路全真实，React 18.3 UMD 走真实渲染路径
- DOM 机器校验（dom-checks.json，亮暗 × 前后共 4 组）：Before 库行 `dbRowAt=false`、面包屑 `crumbBtnCount=1`
  （表 @ 在表名前）；After 库行 `dbRowAt=true` 且 `@` 在库名之前（aria-label「把当前库以 @database: 引用插入对话
  输入框…：capdemo」）、面包屑 `crumbBtnCount=2`（库段 @ 在库段名前、表 @ 在表名前）；After 额外接线探针：
  点击库行 @，取证页无宿主输入框按预期走剪贴板降级（提示「引用已复制」），剪贴板读取内容为
  `@database:pg-evi/capdemo` 记号原文
- 像素机器校验（pixel-checks.json）：8 图与底色亮度差 > 60 的文字像素占比 1.95%–2.74%（> 0 判有效），
  画布底色逐图核对通过，全部 1000×1548
