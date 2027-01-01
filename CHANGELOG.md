# Changelog — dsh-db-tool

## 未发布

### 变更(宿主适配)

- **按最新版 DSH（0.4.0-rc.2，2026-12-29 发布）复查插件配置并扩展热修复版本支持**：版本情报——本机已装与 npm `latest` / `next` 均为 0.4.0-rc.2（2026-12-29T11:51:58Z 发布），`alpha` 为 0.4.1-alpha.1（12-29T13:36Z 发布）。`engines.dsh` 与 `package.json` / `package-lock.json` 零改动：既有末段 `>=0.4.0-alpha.1 <0.5.0-0` 按 semver prerelease 规则继续命中 rc.2，严格 semver 契约测试补入 rc.2 放行断言，`0.4.0-0` 与 `0.5.0-0` 维持拒绝；插件清单（`dsh.manifestVersion: 1`、`dsh.bundle.patch`、`dsh.client.inject` / `platform`、`cordis.patch.yml`）与 `@deepseek-ai/cordis` peer 契约零漂移；本机 Node 24.24.0 满足 dsh 0.4.0-rc.2 自身的 `^24.22.3 || >=26.13.1` engines。上游升级指南核查（rc.1→rc.2 仅 1 项：`new-text-file-permissions`，POSIX 上宿主 write / apply_patch / `ctx.fs.writeText` 新建文本文件由 0600 改为请求 0644）：本插件不经这些入口写文件，自带存储写文件用自有 fs 调用并维持 0600/0700 权限，不受影响。契约比对（npm 真实产物 rc.1 vs rc.2 逐包 diff，9 包）：`dsh-app-boot`、`dsh-package-manifest`、`dsh-plugin-manager`、`dsh-web-app`、`dsh-client-locale`、`dsh-client-ui-slots` 的 lib 逐字节一致（仅 package.json 版本号变化）；`dsh` CLI 仅 `docs/upgrade-guide` 与 package.json；`dsh-client-modules` 仅 `lib/index.js` 构建戳 commit 哈希一行（`ffc697b`→`327753d`）；`dsh-client-ui-sidebar-right` 仅内部布局实现（`SidebarRight.tsx` 新增 `data-sidebar-right-split` 标记、`canSplit` 判定等价改写，`SidebarRight.module.css` 单 pane 滑出距离改用 100% 且 Windows 全屏变量仅外层生效，README 同步）——`TabRegistry.register` 签名、`sidebarRightTabs` 服务、`sidebar.right.pane.tab` / `.title` 席位名与 `.d.ts` 类型文件均未变，本插件 `dsh.client.inject` 的两个客户端包仍存在且契约未变。热修复扩展：`dsh-app-boot` 的 resolve.paths 双缺陷（nativePackageDir / routeScoped）在 rc.2 仍在，其 `lib/index.js` 与 rc.1 逐字节相同（npm 产物 5955 行，两处 for 行 1743 / 2000，hunk 头 `-1740` / `-1997` 不变）；新增 `patches/dsh-app-boot-route-scoped-hotfix-0.4.0-rc.2.patch` 并注册进 `TARGET_VERSIONS` / `PATCH_BY_VERSION`，在真实 npm rc.2 产物上 `git apply` 干净落地且与内建替换路径逐字节一致，二次运行幂等、`--revert` 还原原始字节（sha256 `301398a7…`）。`tests/scripts/hotfix.spec.ts` 新增 0.4.0-rc.2 补丁契约（注册/存在/声明版本、hunk 头与内建块逐字节、按版本选择、幂等与还原）。验证：`npm ci`、`npm run build`、`npm run typecheck` 通过；`tests/scripts/hotfix.spec.ts` 49 通过 / 1 跳过（ps1 包装器仅 Windows）；全量测试 1900 通过 / 0 失败 / 37 跳过。真机验证（隔离 `DSH_HOME` 临时 profile，宿主为本机已装 0.4.0-rc.2，Node 24.24.0）：`dsh plugin --profile web add link:<本仓库>` 准入成功、`--profile web --dump-config` 出现 `# == dsh-db-tool` 层、stderr 为空、零 incompatible/unmet/skipped 告警。

## 1.10.3

### 变更(宿主适配)

- **按最新版 DSH（0.4.0-rc.1，2026-12-26 发布）复查插件配置并扩展热修复版本支持**：版本情报——本机已装与 npm `latest` / `next` 均为 0.4.0-rc.1（2026-12-26T16:31:22Z 发布），`alpha` 为 0.4.0-alpha.3，自上次适配后新增 0.4.0-alpha.2（12-26T07:37Z）、0.4.0-alpha.3（12-26T15:54Z）与 rc.1 三个版本。`engines.dsh` 零改动：上次放宽后的末段 `>=0.4.0-alpha.1 <0.5.0-0` 按 semver prerelease 规则继续命中 rc.1（同 `[0,4,0]` 元组的 prerelease 描述符），严格 semver 契约测试的 rc.1 放行断言此前已就位，`0.4.0-0` 与 `0.5.0-0` 维持拒绝。上游升级指南核查（v0.4.0-alpha.2 共 15 项 + v0.4.0-alpha.3 共 1 项）：本插件均不涉及——不注入 timer、不调 `ctx.agentLoop.create()`、不做自定义 Web 组合（走官方右侧栏两段式注册）、不在 Chat 正文渲染内容、无 `declare module '@deepseek-ai/dsh-llm'` 声明、不使用 workspace-files / forge / session-search；官方右侧栏契约未变（rc.1 仍 provide `sidebarRightTabs` 并注册 `sidebar.right.pane.tab` / `.title` 席位，`SidebarRightTabDefinition` 形状一致，仅 `SidebarRightTabNavigation` 类型细化）。契约比对（npm 真实产物 alpha.1 vs rc.1 逐包 diff，9 包）：`dsh-app-boot`、`dsh-package-manifest`、`dsh-web-app`、`dsh-client-ui-slots` 的 lib 逐字节一致，`dsh-client-locale` 仅一个 `.d.ts`；`dsh` CLI 仅打包器 `__rewriteRelativeImportExtension` 辅助函数变化（无命令层改动）；`dsh-plugin-manager` 仅 import 引号风格与 `declare module '@deepseek-ai/dsh-llm'`→`'@deepseek-ai/dsh-llm/types'`（宿主内部，alpha.3 指南项）；`dsh-client-ui-sidebar-right` 为窄屏自动全屏后续与页签导航类型细化（`TabRegistry.register` 签名与席位名未变）；`dsh-client-modules` 移除 `CLIENT_CHUNK_FILE` 常量、新增 `dsh.client.external` 行的模块图排序（`orderByModuleGraph`）——本插件清单未声明 `external` 行，不受影响。热修复扩展：`dsh-app-boot` 的 resolve.paths 双缺陷（nativePackageDir / routeScoped）在 rc.1 仍在，且其 `lib/index.js` 与 alpha.1 逐字节相同（npm 产物均 5955 行，锚点行与行号 1743 / 2000 不变）；新增 `patches/dsh-app-boot-route-scoped-hotfix-0.4.0-rc.1.patch` 并注册进 `TARGET_VERSIONS` / `PATCH_BY_VERSION`，在该版本真实 npm 产物上 `git apply` 干净落地且与内建替换路径逐字节一致。`tests/scripts/hotfix.spec.ts` 新增 0.4.0-rc.1 补丁契约（注册/存在/声明版本、hunk 头与内建块逐字节、按版本选择、幂等与还原），并顺带把上一条目记录的 alpha.1 行数勘正为与 rc.1 相同的 5955 行（npm 产物实测）。验证：`npm run build`、`npm run typecheck` 通过；`tests/scripts/hotfix.spec.ts` 45 通过 / 1 跳过（ps1 包装器仅 Windows）；全量测试 1896 通过 / 0 失败 / 37 跳过。真机验证（隔离 `DSH_HOME` 临时 profile，宿主为本机已装 0.4.0-rc.1，Node 26.15.0）：`dsh plugin --profile web add link:<本仓库>` 准入成功、`--profile web --dump-config` 出现 `# == dsh-db-tool` 层、stderr 为空、零 incompatible/unmet/skipped 告警。

## 1.10.2

### 变更(宿主适配)

- **按 DSH 新版本（0.3.0-rc.5 与 0.4.0-alpha.1，2026-12-23 发布）复查插件配置并扩展兼容范围与热修复支持**：版本情报——本机已装与 npm `latest` 仍为 0.3.0-rc.4；npm `next` 为 0.3.0-rc.5（2026-12-23T08:53:49Z 发布）、`alpha` 为 0.4.0-alpha.1（2026-12-23T14:38:31Z 发布），上游 GitHub tag `dsh-v0.3.0-rc.5` / `dsh-v0.4.0-alpha.1` 均存在。`engines.dsh` 的 0.4.0 段下限由 `>=0.4.0-rc.1` 放宽为 `>=0.4.0-alpha.1`（末段为 `>=0.4.0-alpha.1 <0.5.0-0`），覆盖 0.4.0-alpha.1、0.4.0-rc.x 与 0.4.0 正式版；0.3.0-rc.5 继续由既有 `>=0.3.0-rc.1 <0.4.0-0` 命中；`0.4.0-0`（低于 alpha.1 下限）与 `0.5.0-0`（越界）维持拒绝。`package.json` 与 `package-lock.json` 根包 `engines.dsh` 同步，`tests/scripts/hotfix.spec.ts` 的严格 semver 契约补入 0.3.0-rc.5 / 0.4.0-alpha.1 放行断言，拒绝断言保持 `0.3.0-0` / `0.4.0-0` / `0.5.0-0`。契约比对：npm 真实产物逐包比对 9 包（`dsh`、`dsh-app-boot`、`dsh-package-manifest`、`dsh-plugin-manager`、`dsh-web-app`、`dsh-client-locale`、`dsh-client-ui-sidebar-right`、`dsh-client-modules`、`dsh-client-ui-slots`）——rc.4→rc.5 除 `dsh-client-modules/lib/index.js` 仅构建戳 commit 哈希一行变化（`63fc956`→`2166715`）外，其余 8 包 lib 的 `.js`/`.d.ts` 逐字节一致；rc.5→0.4.0-alpha.1 中 `dsh-package-manifest`、`dsh-client-ui-slots` 零变化，`dsh-web-app` 仅注释、`dsh-client-locale` 仅俄语文案、`dsh-client-modules` 仅注释精简+构建戳哈希（`2166715`→`30555dc`）+新增 `lib/types/protocol.d.ts` 类型文件、`dsh-plugin-manager` 仅 `OPTIONAL_BUNDLES.includes`→`.some` 语义等价改动、`dsh-client-ui-sidebar-right` 新增窄屏自动全屏逻辑（`isAutoFullscreen` < 768px，`TabRegistry.register` 与 `slots` 契约未变）、`dsh-app-boot` 变化为遥测/配置组合与 `requiredStartupEntryIds` 增加 `credentials`（`resolve.paths` 两处锚点与行号 1743 / 2000 不变，文件 5928→5956 行，+28 行位于 2467 行之后）、`dsh` CLI 有少量版本/命令层改动。热修复扩展：`dsh-app-boot` 的 resolve.paths 双缺陷（nativePackageDir / routeScoped）在 rc.5 与 0.4.0-alpha.1 仍存在且锚点逐字节一致，新增 `patches/dsh-app-boot-route-scoped-hotfix-0.3.0-rc.5.patch` 与 `patches/dsh-app-boot-route-scoped-hotfix-0.4.0-alpha.1.patch` 并注册进 `TARGET_VERSIONS` / `PATCH_BY_VERSION`；两补丁在各自真实 npm 产物上 `git apply` 干净落地且与内建替换路径逐字节一致，二次运行幂等、`--revert` 还原原始字节。`tests/scripts/hotfix.spec.ts` 新增 0.3.0-rc.5 / 0.4.0-alpha.1 补丁契约（注册/存在/声明版本、hunk 头与内建块逐字节、按版本选择、幂等与还原）。验证：`npm run typecheck`、`npm run build` 通过；`tests/scripts/hotfix.spec.ts` 42 通过；全量测试 1891 通过 / 2 失败 / 36 跳过，2 失败均为 `tests/adapters-nosql-ent/oracle-oci-setup.spec.ts` 的 Windows 本机环境项（symlink EPERM 与 Unix 可执行位，与本次改动无关）。真机验证（隔离 `DSH_HOME` 临时 profile，宿主 0.3.0-rc.5 与 0.4.0-alpha.1，Node 24.22.3）：两版 `dsh plugin --profile web add link:D:/Code/dsh-db-tool` 成功、`--profile web --dump-config` 出现 `# == dsh-db-tool` 层、stderr 为空、零 incompatible/unmet/skipped 告警。

### 新增(ZCode 插件形态)

- **ZCode 插件形态落地**：仓库根新增 `marketplace.json` 本地市场清单与 `.zcode-plugin/plugin.json` 插件清单、`mcp/`（MCP server 入口、DbToolApi 白名单桥、skill 手册）、`scripts/build-mcp.mjs`（`npm run build:mcp` 产出 `dist-mcp/` 单文件 bundle，与 DSH 形态 `dist/` 完全隔离）、`scripts/smoke-mcp.mjs` 冒烟与 `tests/mcp/` 协议级测试；README / README_EN 新增「ZCode 插件形态」小节（安装、启动器路径定位、能力形态、数据共享、授权不经模型）。

### 安全(模型面)

- **白名单收窄：连接导出不导向模型**：`mcp/api-allowlist.ts` 删除 `POST /api/connections/export` 放行规则，模型调用一律返回 `FORBIDDEN_PATH`；连接导入保持放行。连接导出属库内机密交付路径，只在 DSH 面板人工操作；DbToolApi 工具描述、skill 手册、`tests/mcp/api-allowlist.spec.ts` 契约（放行命中翻转为拒绝）与 `scripts/smoke-mcp.mjs` 冒烟断言同步。

### 修复(版本)

- **serverInfo 版本单一来源**：`mcp/index.ts` 的 `serverInfo.version` 不再硬编码，改为运行时经 `lib/http/version.ts` 的 `pluginVersion()` 读包根 `package.json`（bundle 形态由 `scripts/build-mcp.mjs` 既有改写定位到插件根，读取失败降级 `unknown`）。

## 1.10.1

### 修复(模型出口/引导)

- 强制模型仅通过 DatabaseManager 浏览数据库：在工具描述与 db-admin 技能中明确禁止使用终端/bash/python/node/数据库 CLI 直接连库或读取数据库文件绕过工具；工具因授权/数据锁/脱敏/连接失败无法满足时须按指引让用户在侧边栏处理。
- 重建 dist 产物使 balanced 默认出口策略（非敏感列/结构化数据原样）真正生效。
- 默认出口模式由 `strict` 调整为 `balanced`：非敏感列与对象/JSON 结构化数据原样返回，仅内置敏感列（password/phone/email/id_card/bank_card 等）默认 mask `***`；`strict`（全令牌化）、`allowlist`（显式放行非敏感列）保留为显式更严模式，`off` 仍需显式配置并审计；balanced 下可用 rules 对指定列配置 token/mask/allow/hide。
- 默认预算放宽为 `maxRows=200`、`maxBytes=262144`、`maxCellChars=4096`，避免正常数据被过度截断；`applyModelEgress` 在 allow 路径不再把对象/数组折叠为令牌，保留结构化数据。
- 同步更新 `tests/tool/egress.spec.ts`（新增默认 balanced/显式 strict/结构化 JSON 用例）、README、README_EN、SKILL 说明。

## 1.10.0

### 安全(数据保护)

- **模型出口治理（默认 strict）**：新增 `lib/context/{policy,egress,token-vault,row-ref}.ts`；`handleToolAction` 对 query/preview/schema/run_script 结果与错误/确认文本统一脱敏，真实值替换为进程内 `dbtok_` 令牌或 `***`（默认 maxRows 50 / maxBytes 65536 / maxCellChars 256，令牌 TTL 10 分钟，绑定项目+连接，授权/连接变更/服务关闭即失效）；令牌仅支持 `params` 绑定参数回填，SQL 文本内不解引用；`list_connections` 模型视图最小化；`DSH_DB_TOOL_EGRESS_MODE` 可覆盖默认 mode（strict/allowlist/off）。
- **错误/日志脱敏**：新增 `lib/store/redact.ts`；审计/传输日志/HTTP/工具错误统一脱敏 SQL 字面量、筛选/搜索值、驱动错误回显值、URL 凭据、手机号/邮箱/JWT；`lastKey` 改存哈希；audit/transfer-log 0600 权限；Mongo distinct 截断到行上限。
- **数据锁残余收紧**：scoped 下拒绝写语句 `RETURNING`/`OUTPUT` 回读（partial/规则表）与 `SET`/`RESET`/`ALTER SESSION` 会话状态语句。
- **测试**：新增 `tests/tool/egress.spec.ts`、`tests/tool/token-vault.spec.ts`、`tests/store/redact.spec.ts`、`tests/store/audit-redact.spec.ts`、`tests/store/data-scope-residual.spec.ts`、`tests/store/row-ref.spec.ts` 等；全量 1857 通过（其余为 Windows 本机 symlink/可执行位环境项与并行超时，单独重跑通过）。

## 1.9.50

### 修复(宿主适配)

- **DSH 0.3.0-rc.3 升级后侧边栏模块显示异常的环境修复**：根因为 profile 中遗留的旧版 `@deepseek-ai/dsh-client-ui-sidebar-right@0.2.2-rc.3` 与宿主内置的 `0.3.0-rc.3` 重复，叠加桌面端 Electron 缓存与客户端模块未刷新。移除旧依赖、清理 Electron 缓存并触发 `dsh-db-tool` / `dsh-better-sidebar` 客户端模块重新发布（rev 分别变为 `820dc8ce44a3` / `26caf6e59b87`）后，在真实宿主页面验证：右侧栏开始页恢复显示全部模块（含「数据库」卡片），点击后「连接管理 / 项目授权 / 数据浏览 / SQL 控制台 / 数据传输」五个面板均正确渲染，控制台零异常。本版本为环境修复记录，插件代码未改动。

## 1.9.49

### 变更(宿主适配)

- **engines.dsh 放行 DSH 0.4.0 系列**：`package.json` 与 `package-lock.json` 的 `engines.dsh` 追加 `>=0.4.0-rc.1 <0.5.0-0` 段，宿主升级到 0.4.0 稳定版或 0.4.x-rc.x prerelease 时不再被 `dsh-app-boot` 的 semver 准入拒绝；既有各段不变，`0.3.0-0`、`0.4.0-0`（低于下限的缝隙占位）与 `0.5.0-0`（越界）维持拒绝。`tests/scripts/hotfix.spec.ts` 的严格 semver 契约同步补入 `0.4.0-rc.1` / `0.4.0` 放行断言与三处拒绝断言。

## 1.9.48

### 变更(宿主适配)

- **按最新版 DSH（0.3.0-rc.4，2026-12-17 发布）复查插件配置并扩展热修复版本支持，一并覆盖上次未复查的 0.3.0-rc.3**：先澄清版本——本次发布没有 0.4.0：npm `latest` 为 0.3.0-rc.3、`next` 为 0.3.0-rc.4，上游 deepseek-harness main 分支与最新 tag 同为 rc.4，npm / GitHub tag / main 分支三处均无 0.4.0；既有 `engines.dsh` 的 `>=0.3.0-rc.1 <0.4.0-0` 段继续命中 rc.3 / rc.4（范围零改动），未来真实 0.4.0 发布后需经真机验证再新增段，`0.4.0-0` 维持拒绝。契约比对零漂移：上游 git compare rc.2→rc.3（98 commits）与 rc.3→rc.4（4 commits）中插件契约相关包（`boot/*`、`client/modules`、`client/locale`、`client/ui-sidebar-right`、`client/ui-slots`、`extensions/*`、`host/plugin-inventory`、`host/webserver`、`apps/cli`）仅 package.json 版本号变化，rc.4 的唯一代码变化在 `dsh-ui-tool` terminal-card 的 bash 可选运行时描述 backport，与插件无关；npm 真实安装产物逐字节比对（rc.3 vs rc.4 各 8 包）：`dsh` CLI、`dsh-app-boot`、`dsh-package-manifest`、`dsh-plugin-manager`、`dsh-web-app`、`dsh-client-locale`、`dsh-client-ui-sidebar-right` 的 lib 完全一致，`dsh-client-modules` 仅构建戳 commit 哈希一行（`4dc8703`→`63fc956`），`dsh.manifestVersion: 1`、`dsh.bundle.patch`、`dsh.client.inject` / `platform` 与 `cordis.patch.yml` 结构均维持不变。热修复扩展：dsh-app-boot 的 resolve.paths 双缺陷在 0.3.0-rc.3 / rc.4 仍在（锚点行与既有常量逐字节一致，npd for 行 1743、routeScoped for 行 2000，两版 `lib/index.js` 逐字节相同，5928 行），新增 `patches/dsh-app-boot-route-scoped-hotfix-0.3.0-rc.3.patch` / `…-0.3.0-rc.4.patch` 并注册进 `TARGET_VERSIONS` / `PATCH_BY_VERSION`，两补丁均在其对应真实 npm 产物上 `git apply` 干净落地且与内建替换路径逐字节一致。顺带根因修复：`hotfix-core.mjs` 的 git-apply 路径此前带 `--directory .`，git ≥2.53 将其产生的 `./lib/index.js` 判为无效路径（`error: 无效路径 './lib/index.js'`），git-apply 整体失配回落 builtin-replace——此前 1.9.46 记录的「4 个存量环境失败」即此根因（当时只记现象）；补丁目标本就是相对包根的 `lib/index.js`、cwd 已是包根，去掉 `--directory` 后新旧 git 均走 git-apply 路径。`tests/scripts/hotfix.spec.ts`：engines.dsh 严格 semver 契约补入 rc.3 / rc.4 放行断言；新增 0.3.0 系列补丁契约（注册 / 存在 / 声明版本、hunk 头与内建块逐字节、按版本选择、幂等与还原）。真机验证（隔离 `DSH_HOME` 临时 profile，宿主分别为本机 0.3.0-rc.3 与临时安装 0.3.0-rc.4 / Node 26.15.0）：两版 `dsh plugin add` 链入准入成功，`--dump-config` 均出现 `# == dsh-db-tool` 层、零 incompatible/unmet/skipped 告警；全量测试 1792 通过 / 0 失败（含上述 4 个环境项转绿），typecheck / build 通过。

## 1.9.47

### 新增(连接)

- **SQL Server 显式 NTLM 登录（纯 JS，无原生模块）**：连接参数新增 `auth=ntlm` 与 `domain`，登录名写 `LOGX\aleksandr` 或 `aleksandr@logx.work`（域名自动取自前缀/后缀并转大写，须为 NetBIOS 形式，UPN 写法请用 `domain` 显式覆盖），最终落到驱动的 `authentication.options`，同时清空顶层 `user/password`，避免两处凭据互相矛盾。**不支持** Windows 隐式集成登录（SSPI）与 Entra 认证，两者仍按既有边界处理。
- **命名实例可写在地址里**：`host\INSTANCE`（URL 中为 `%5C`）由适配器拆成 `server` + `options.instanceName`，端口交给 SQL Server Browser（UDP 1434）解析，不必再单列 `?instanceName=`；地址与参数同时指定实例按配置错误拒绝，不靠驱动「哪个赢」。

### 修复(连接)

- 分字段表单的占位一直写着「命名实例填 主机\实例名，无需端口」，但此前没有任何代码拆实例名——反斜杠会原样进 `server`（DNS 解析失败）。现在与 URL 分支口径一致。
- `18456` 与「login is from an untrusted domain」补上可照做的诊断：NTLM 域必须是 NetBIOS 形式，必要时用 `domain` 覆盖，而不是反复重试密码。

### 测试

- 新增 `tests/adapters-sql/sqlserver-auth-config.spec.ts`（12 例，假驱动抓池配置）：实例拆分（分字段 / URL `%5C` / 未编码反斜杠）、实例写两处的拒绝、`host\` 半截形态拒绝、SQL 登录不产生 `authentication`、NTLM 两种登录名写法、`domain` 覆盖、缺域失败、非法 `auth` 取值。
- `sqlserver-offline.test.ts` 的实例契约用例随行为更新（`server` 拆出 + `instanceName` 生效）。

### 变更(宿主适配)

- **按最新版 DSH（0.3.0-rc.2）复查插件配置，配置零漂移、真机复核通过**：rc.2 相对 rc.1 的变化为内置 computer-use 清理（`dsh-cua-bundle` 移除、平台驱动改由 `dsh-web-app` 内置配置承载）与内部依赖版本对齐，社区插件权威契约逐项比对无变化——`@deepseek-ai/dsh-package-manifest` 的 lib 两版完全一致，`dsh-app-boot` 仅新增 profile 的 CUA 迁移逻辑（`engines.dsh` semver 准入检查 `plugin-compatibility.ts` 未动），`dsh-client-modules` 仅注释变化，`dsh-plugin-manager` 与 dsh CLI 本体的 lib 亦逐字节一致。既有声明 `engines.dsh` 的 `>=0.3.0-rc.1 <0.4.0-0` 段继续命中 `0.3.0-rc.2`：宿主准入（`dsh-app-boot` 的 `semver.satisfies(..., { includePrerelease: true })`）在上界 `<0.4.0-0` 内放行任意 0.3.x（含 0.3.1-rc.x 等 0.3 系列 prerelease），`0.3.0-0` 与 `0.4.0-0` 维持拒绝；仓库契约测试以严格 semver 断言同一份名单，两侧判定对已列版本一致。`dsh.manifestVersion: 1`、`dsh.bundle.patch`、`dsh.client.inject` / `platform` 与 `cordis.patch.yml` 结构均维持不变。`tests/scripts/hotfix.spec.ts` 的 engines.dsh 严格 semver 契约补入 `0.3.0-rc.2` 放行断言；真机验证（隔离 `DSH_HOME` 临时 profile，宿主 0.3.0-rc.2）：`dsh plugin add` 链入准入成功，`--dump-config` 出现 `# == dsh-db-tool` 层。

## 1.9.46

### 重构(安全)

- **数据锁遗留清理（复查已合并的数据锁实现，行为零变化）**：① 数据传输源侧表级校验删除——1.9.44 起 scoped 连接在 `transferStart` 开头即整体拒绝作传输源（部分数据的行级限制无法约束读端自建连接的全量出库），其前版本遗留的源侧 `assertTransferTablesAllowed` 调用自此永不可达（非 scoped 入参直接返回、scoped 已被前置拒绝），删除并把该校验收敛为目标侧专用（`side` 参数与「源/目标两侧共用」注释随之移除，目标侧拒绝文案不变）；② 授权卡数据范围编辑器遗留文案键删除——`scopeTables` / `scopeRuleNone` / `scopeDays` / `scopeLoadFail` / `scopeSaved` 五键中英双份定义后无任何渲染点（编辑器两轮重做后的残留：错误路径实际回显接口错误信息、保存成功为就地收起编辑器、规则取消为再点一次激活 chip，均无对应 UI），纯字典瘦身、界面零变化；③ `lib/store/data-scope.ts` 内部符号收敛——`DataMode` / `TableScopeEntry` / `SqlTargets` 与 `MAX_SCOPE_DATABASES` / `MAX_SCOPE_TABLES_PER_DB` / `MAX_SCOPE_RULES` 仅模块内使用，取消 export（`store/index.ts` 公共导出面不变，模块对外契约由既有函数与 `DataScope` / `DateRule` / `SampleRule` 构成）。
### 修复(界面)

- **审计日志按钮点击"无反应"（用户实测：点「审计日志」按钮没有任何可见变化）**：根因不在点击链路——审计卡渲染在连接列表末尾，连接较多时整卡落在侧栏折叠区下（真机 harness 实测 8 连接：点开后 `scrollTop` 保持 0，卡片 732–913px 而视口 774px，只露出约 42px 上边缘），滚动位置不动，观感即「无反应」。现展开审计时对卡片 `scrollIntoView({ block: "nearest" })` 滚入可视区：已可见时不动、需要时最小滚动、瞬时完成（不用 smooth，与 reduced-motion 全局关动画取向一致）；effect 依赖带 `audit`，请求返回、卡片从「暂无记录」矮卡长成表格高卡后再滚一次（矮卡位置先滚会把高卡留在折叠区下，实测仅滚 29px）。`tests/client/audit-panel.spec.ts` 新增 4 例：点击发请求带 project/limit、展开渲染审计表、展开/数据到达的 scrollIntoView 接线契约与 ref 挂载、失败走 onError 仍展开；几何属性（卡片完整进入可视区）由真机 harness Before/After 截图取证覆盖。
- 前后对照取证：`assets/audit-panel-scroll/`（亮/暗 × Before/After × 点击前/点击后，500px@2x；真实 `dist/` + 双版本真实 `client.js`（Before = master 0575a07、After = 本工单；服务端 dist 两侧完全相同——本工单只改 `client/client.js`）+ 真实 SQLite 示例库；DOM 机器校验点击后卡片完整入可视区（Before：`cardFullyVisible:false` / After：`true`），像素机器校验画布 token 值与前景像素占比 > 0）。
### 变更(宿主适配)

- **按最新版 DSH（0.3.0-rc.1）插件清单规范更新插件配置**：`engines.dsh` 新增 `>=0.3.0-rc.1 <0.4.0-0` 段——0.3.0 系列自 rc.1 起放行，0.3.0-0 低于下限、0.4.0-0 越界维持拒绝；旧范围 `<0.3.0-0` 在 0.3.0 宿主上会被准入检查拒装/整层跳过（计入 `skippedBundles`）。`package.json` 补声明 `dsh.manifestVersion: 1`（0.3.0-rc.1 清单规范声明的格式版本，独立于 npm 包版本），`package-lock.json` 根包条目同步。其余插件配置对照 0.3.0-rc.1 的 `@deepseek-ai/dsh-package-manifest` / `dsh-app-boot` / `dsh-client-modules` 规范逐项核对无漂移：`dsh.bundle.patch` 仍为单文件路径，`dsh.bundle.platforms` / `listedByDefault` 走缺省语义（全平台、默认列出），`dsh.client.inject` 是包名信息性声明（client 半的 `slots` / `sidebarRightTabs` / `locale` 服务注入契约不变），client 无共享基线外的模块请求故无需 `external`，`cordis.patch.yml` 的 `- insert` 行与行内 `id` / `name` 契约不变。真机验证（隔离 `DSH_HOME` 临时 profile，宿主 0.3.0-rc.1 / Node 26.15.0）：`dsh plugin add` 准入成功，`--dump-config` 出现 `# == dsh-db-tool` 层，web 组合启动零告警（宿主半注入 `webServer` + `connection` 后激活），引导图含插件 client 行且 `inject` 声明原样携带，`/plugins` combo 服务的 `client.js` 与本地文件逐字节一致（仅追加 sourceMappingURL 行）；client.js 无 React 19 移除 API（`ReactDOM.render` / `findDOMNode` / `defaultProps` 等），`react` 经宿主共享模块表取得。`tests/scripts/hotfix.spec.ts` 的 engines.dsh 严格 semver 契约同步（0.3.0-rc.1 / 0.3.0 入列，0.3.0-0 / 0.4.0-0 拒绝）；全量测试 1762 通过 / 4 失败为存量环境项（`0.2.1-rc.3 patch file contract` 的 git-apply 路径在本机回落 builtin-replace，干净树上同样复现，与本改动无关）。
## 1.9.45

### 新增(安全)

- **数据锁读取范围逐表/逐模式/逐库配置（用户需求：某些表放开读取全部数据，某些表限制部分数据；也可按模式配置，组合使用）**：`dataScope` 在库/表白名单之上新增三级读取范围维度——`databaseModes`（库级）、`schemaModes`（模式级，键 `db.schema`，仅 PostgreSQL/GaussDB/SQL Server 三层命名语义）、`tables[].mode`（表级，条目形态 `{ name, mode: 'full' | 'partial' }`），解析顺序 表级 > 模式级 > 库级 > partial（缺省收紧）；规则表（日期/抽样）恒为部分数据，与显式 `full` 同级矛盾时配置被拒（跨级细化合法：库级 full + 个别表限日期）。**「全部数据」表**：preview 支持翻页与总数（同未锁连接），`SELECT`/`WITH` 自由读取与 Mongo 读取命令放行（触及任一部分数据表/规则表仍整体拒绝，写语句通道与危险分级不变）；**「部分数据」表**（缺省）维持 1.9.44 行级口径（≤50 行、禁翻页、无总数、自由读取引导数据浏览）。归一校验保留存量 `tables` string 形态（= partial），存量文件读入零变化；`normalizeDataScope` 新增 kind 感知——无 schema 层的连接（MySQL/MongoDB/SQLite/Oracle/DM）携带 `db.schema` 表键或 `schemaModes` 一律拒绝（这类键永不匹配 = 静默失效，配置事故必须报错），规则目标可见性按库键 + 该库全部 schema 键并集判定。服务端配套：`/api/tables` 白名单外表直接隐藏（元数据即隐藏口径，与跨库搜索一致），范围内表按生效范围标记——部分数据表 `locked: date/sample/cap`、全部数据表无标记（浏览端按普通表分页）；浏览定位串 sqlserver 对齐适配器 `parseBrowseTarget` 语义按首个点拆库（修复 scoped 连接上 sqlserver schema 层浏览恒被拒）；语句级判定新增 schema 归位（SQL 限定名段 + 定位串 schema + 连接默认 schema：pg/gaussdb 取 `fields.schema` 缺省 `public`、sqlserver 缺省 `dbo`）。授权面板范围编辑器重做：库/模式(schema)/表三级「全部数据/部分数据」chips + 表规则编辑（选 full 自动清规则、选规则钉回 partial），表条目显式携带 mode 落盘，存量 string 表形态与遗留整库清单照常回显编辑；工具说明声明三级范围与读取通道边界。`tests/store/data-scope.spec.ts` 扩至 42 例（三级模式归一/解析/nearest-wins、schema 键形态与 kind 感知、full 读取放行与混合拒绝、sqlserver/pg schema 键契约）、`tests/tool/data-scope-manager.spec.ts` 扩至 26 例（full 表翻页/总数/无标记、白名单外表隐藏、full SELECT 放行与 partial 拒绝、pg 定位串 schema 键、mysql schema 键 400）、`tests/store/grants.spec.ts` 三级模式持久化回显、`tests/http/api.spec.ts` 三级配置落盘/非法 400 契约、`tests/client/scope-lock.spec.ts` 三级 chips 与 i18n 双语契约；README 中英数据锁小节与安全模型表同步。

### 变更(项目授权)

- **授权卡数据范围编辑器布局美化（承接三级读取范围编辑器的可读性收尾）**：编辑器展开时授权卡经 `:has(.dbt-scope-open)` 提升为卡片网格整行（`grid-column:1/-1`，宿主 webview 不支持 `:has` 时静默降级为原窄卡）——库/模式/表 chips、表规则输入与操作按钮获得整行宽度，不再挤在 200px 窄卡里折行；展开体由裸 `borderTop` 分隔改为内嵌面板（`--dbt-surface-strong` 圆角底 + 统一 8px 内距）；范围 chips 修正为真实主题 token（active= `--dbt-accent` 描边+文字同色、idle= `--dbt-separator`，沿用模式徽标的描边胶囊语言；此前误用不存在的 `--dbt-primary`/`--dbt-border` token 名恒走 fallback 灰蓝、不随主题）并补 `aria-pressed`；范围 seg 上方新增可见「数据范围」小节标题（与上方授权模式 seg 同形、文案区分，`aria-label` 不变仍是权威状态源）；库/模式/表名统一 `--dbt-mono` 等宽字体（对齐 kind 胶囊与地址副行的标识符语言）；保存/取消按钮右对齐。授权链路（seg 点击 → PUT/DELETE `/grants`）、三级配置语义与全部文案不变。
- 前后对照取证：`assets/card-layout-polish/`（亮/暗 × Before/After × 3 场景 × 500px@2x，场景 = 面板总览 / PG 三级编辑器（orders 全部数据 + audit 日期筛选）/ sqlite 编辑器（users 日期筛选）；真实 `dist/` + 双版本真实 `client.js`（Before = c9093a8、After = 本工单，服务端 dist 两侧完全相同——本工单只改 `client/client.js`）+ 真实 PG17/SQLite 示例库；DOM 机器校验整行提升 `grid-column:1/-1`、展开体面板底色、chips 主题色与 `aria-pressed`、可见小节标题与 mono 字体，像素机器校验画布 token 值与前景像素占比 > 0）。

### 测试

- `tests/client/scope-lock.spec.ts` 新增 1 条布局契约：`:has` 整行提升规则与 `dbt-scope-open` 挂载、展开体 `--dbt-surface-strong` 面板、chips `aria-pressed` + 主题 token、不存在 token 全量清除。

## 1.9.44

### 修复(安全)

- **数据锁「部分数据」读取限制补全（用户实测：勾选库/表后仍能翻页浏览全量数据的根因）**：1.9.43 的行级约束（50 行硬上限、禁翻页、无总数）只对配置了日期/抽样规则的表生效——仅勾选库/表白名单（无规则）的范围内表照常 `offset` 翻页并返回全表 `countRows` 总数，锁的「只能读取部分数据」语义对该类配置不成立；自由 SQL 通道同样只拒规则表，`SELECT * FROM 白名单表`（控制台/脚本/`execute` 借道）可整表读出，Mongo `find` 可带任意 `limit/skip` 枚举，scoped 连接作传输源可整表全量出库。现部分数据模式统一为：**范围内表（含无规则 cap 表）单次读取 ≤50 行、`offset>0` 一律拒绝、不返回总数**（preview / 字段筛选 / 内容搜索三通道同口径，`/api/tables` 为范围内表附带 `locked: 'cap'` 标记、浏览端隐藏分页条并显示锁徽标）；**自由读取 fail-closed**——`SELECT`/`WITH` 触及范围内表、Mongo 读取命令（`find`/`count`/`distinct` 等）触及范围内集合一律 `DATA_DENIED` 并引导走数据浏览（写语句不读取行，网格行内编辑与控制台写入维持放行；`INSERT…SELECT` 类写 borne 读取与规则表口径一致接受谓词枚举残余风险）；**scoped 连接禁作传输源**（目标侧表级校验不变）。各库行级上限由既有适配器分页原语承载（MySQL `LIMIT/OFFSET`、PG/GaussDB/SQLite 同、SQL Server `OFFSET/FETCH`、Oracle `ROWNUM`/`FETCH` 自适应、达梦 `FETCH`、Mongo `limit()`），服务层不再下发非零 offset，无适配器改动。`tests/store/data-scope.spec.ts` 语句闸门扩 5 例（SQL 系四 kind 读取拒绝 + 写放行、Mongo 读拒写放）、`tests/tool/data-scope-manager.spec.ts` 扩 6 例（cap 表 preview/search/filters 禁翻页与无计数、自由读拒/写放、传输源拒绝、console 无目标语句放行）、`tests/client/scope-lock.spec.ts` 锁徽标三分支契约；README 中英数据锁小节同步。

## 1.9.43

### 新增(安全)

- **数据锁（数据范围）：按角色区分「部分数据 / 全部数据」，并约束 AI 读取范围**：在项目级 ro/rw 之上按「项目 × 连接」配置 `dataScope`（`grants.json`，缺省 = 全部数据，存量行为零变化）。部分数据 = 库/表白名单——范围外的库不出现在任何清单与跨库搜索结果（AI 的 `schema` action 与右侧栏同口径），范围外对象访问与语句返回新错误码 `DATA_DENIED` 并落审计。锁内表两种行级规则：**日期筛选**（日期列 + 滚动天数或绝对起止，服务端折算成绑定参数 ge/le 条件叠加到预览与字段筛选，preview 自动改走 `filterRows` 通道）与**随机抽样**（适配器契约新增可选 `sampleRows`，各库原生抽样——MySQL `ORDER BY RAND()`、PG/GaussDB/SQLite `RANDOM()`、SQL Server `TOP ... ORDER BY NEWID()`、Oracle/达梦 `DBMS_RANDOM`+`ROWNUM`/`FETCH`、MongoDB `$sample`；Redis 不支持）。**50 行硬上限**：锁内表单次读取 ≤50 行且 `offset>0` 一律拒绝（防翻页放大），`/api/tables` 为每表附带 `locked` 标记、浏览端隐藏分页条。**按天冻结抽样**：抽样结果按「项目|连接|库|表|UTC 日期」缓存（连接配置变更即失效），同一天重复读取返回同一批样本，堵住「每次重抽累积枚举全表」的绕过面。**语句级闸门**：新增 `lib/store/data-scope.ts` 的目标提取器（字面量感知扫描——字符串字面量跳过、引号标识符保留参与判定、括号深度区分表清单逗号、CTE 同名遮蔽排除、`WITH RECURSIVE`/`LATERAL` 不产伪目标），query/execute/consoleExec 经它提取 FROM/JOIN/INTO/UPDATE/TABLE 目标（写语句同样受限，防 `INSERT...SELECT` 越权读），`SHOW/DESC` 结构直查、`OPENQUERY/OPENROWSET/dblink` 远端通道、存储过程调用、Mongo 聚合/元数据枚举在 scoped 下 fail-closed；数据传输的表清单在 start 时静态校验，受日期/抽样规则约束的表不可参与。锁配置经 `PUT /api/grants` 的 `dataScope` 字段（服务端归一校验，非法 400；Redis scoped 配置层拦截）；变更即时生效（回收适配器、控制台事务会话、在途传输任务）。授权卡片段式「全部数据/部分数据」+ 可展开的库/表勾选与表规则编辑器（中英双语）；模型工具说明声明 `DATA_DENIED` 为权限边界、确认与重试不可绕过。`tests/store/data-scope.spec.ts` 36 例（提取器易漏形态矩阵）、`tests/tool/data-scope-manager.spec.ts` 17 例（闸门矩阵）、`tests/store/grants.spec.ts` 扩 4 例、`tests/http/api.spec.ts` 扩 1 例、`tests/client/scope-lock.spec.ts` 4 例。

## 1.9.42

### 修复(数据传输)

- **pg/gaussdb 源日期墙钟时区平移（「传输后时间不对/日期变前一天」的根因）**：传输池此前沿用驱动默认类型解析——pg 驱动把 date/timestamp（无时区墙钟）按插件进程时区解释成 JS Date 再转 ISO，宿主进程在东八区时墙钟整体平移 8 小时、date 列跨天。现按 pg 官方 Client `types` 配置面为传输池注入解析覆盖（OID 1082 date / 1114 timestamp 保持服务器原文文本，值不经 JS Date 通道，写端按列类型隐式转换）；timestamptz（1184）保持默认解析（绝对时刻语义正确）。驱动无 `types` 导出（测试桩/老 fork）不注入，维持默认行为。`tests/adapters-sql/transfer-locate.test.ts` 新增池配置注入/不注入 2 例；`tests/adapters-sql/transfer-pg-reader.test.ts` 新增 4 例（日期列原样、json/数组字符串化、ARRAY 列归 json、replace 冲突子句 2 例）。
- **pg/gaussdb 源 json/jsonb/数组/复合类型列交叉传输报错或错值**：pg 驱动默认把 json/jsonb、复合类型、数组列解析成 JS 对象/数组直接进中间模型——sqlite/oracle 写端绑定报错、mongo 校验按类型拒收、mysql 写端产出 `[object Object]` 形错值。现读端统一 JSON 字符串化（中间模型无 object/array 形态，与 mongo 端同口径）；information_schema `data_type='ARRAY'`（udt_name 前缀 `_`）的数组列归 json。pg→pg 同类列经 json 列隐式转换复原，语义不变。
- **pg/gaussdb replace 模式全主键表报语法错误**：所有列都在主键里时 `DO UPDATE SET` 无列可更新，拼出空 SET 清单（语法错误整批失败）。现全主键表改 `ON CONFLICT (...) DO NOTHING`——冲突行的键即全行，保持原行与 replace 覆盖语义一致；带非主键列的表维持 DO UPDATE 原契约（契约测试锁定两分支）。
- **Oracle/达梦 传输/浏览表清单混入回收站表与 IOT 溢出段**：DROP 未 purge 的表以 `BIN$` 名继续出现在数据字典视图（Oracle 官方 Administrator's Guide 回收站章节），IOT 溢出段以 `SYS_IOT_OVER_<object_id>` 行列在 ALL_TABLES（IOT_TYPE='IOT_OVERFLOW'）——浏览与传输表清单把它们当普通用户表列出，误选即报错或迁出垃圾数据。现 oracle/dm 浏览 listTables 与传输读端 listTables 统一过滤 `BIN$%` 与 `SYS\_IOT\_OVER\_%`（LIKE ESCAPE 转义下划线通配）；`tests/adapters-nosql-ent/oracle-dmdb.spec.ts` 两侧 listTables 契约各补过滤断言，`tests/adapters-sql/transfer-oralike.test.ts` 新增传输读端过滤 1 例。
- **mongo 目标装载被 $jsonSchema 校验器整批拦截（抽样推断强约束）**：结构与 required 来自 50 条抽样推断，抽样之外的形态（后续文档缺字段、同字段混 BSON 类型）被建表时的 strict 校验拒收——bulkWrite 部分成功后报错重试仍失败，数据不完整。现按官方批量装载模式（先装数据后建约束，同 pg 系序列校准/结构随迁趟）把校验器移到装载完成后经 collMod 应用，validationAction 用官方 `'warn'`：校验器承载结构参考，不拦截装载与目标端后续写入；内部库（admin/config/local）与无 properties/required 集合同口径不应用。`tests/adapters-nosql-ent/transfer-mongo-validator.spec.ts` 新增 2 例。
- **含亚秒日期列跨库传 Oracle/达梦 报 ORA-01830**：写端会话 NLS_TIMESTAMP_FORMAT 只有秒段，pg 原文文本 / mysql DATETIME(3,6) / sqlite TEXT 源的墙钟带 `.ffffff` 残留，隐式转换必抛「日期格式图片在转换完成之前结束输入字符串」。现日期归一 toOraDateTime 统一剥离分数秒（带 Z 与裸墙钟两种形态都覆盖）；映射测试补 2 例。

## 1.9.41

### 新增(数据浏览)

- **@ 引用扩展到数据行（用户需求：数据浏览里每条数据点开后也能引用）**：新增 `@row:<连接id>/<库名>[/<模式>]/<表名>/<主键条件>` 记号——数据预览**点开任一单元格**后的底部详情栏标题行加一个常显 @ 图标（@ 在「值 · 列名」前，与树行/面包屑/列头 @ 同序），点击即把当前行以 `@row:` 记号插入会话输入框（官方引用 chip 同款，chip 只显示 `@表.主键条件`）；对话文本中 `@row:` 记号渲染为独立引用 chip（新 `db-row` 席位），与既有 `@database:`/`@db:`/`@col:` 四类记号在同一识别规则内按命名空间分流互不误认。主键条件为 `列=值`（多列用 `&` 连接，取自当前行主键列值；mongo 取 `_id`；无主键表、Redis、主键值被截断/BLOB 时不提供行入口——记号会指向错行或带占位文本）。条件段在段级转义外再转义 `%=&`，解析按「先拆段/拆条件、后逐段解码」还原，值内含 `&`/`=`/`%XX` 形态文本不误拆。触发源 codec / 纯文本降级 / 剪贴板兜底链路沿用不变；`TOOL_DESCRIPTION` 与 SKILL.md 的段位解析约定同步补充 `@row:`（模型按条件 WHERE 逐列等值、值走绑定参数读取该行）。
- `tests/client/table-mention.spec.ts` 扩至 72 条：`@row:` 编解码 round-trip（四/五段形态、多条件 `&` 连接、条件值含空白 `/ & = %` 逐字符转义、非法 % 序列、段数/空段/条件缺 `=`/空列空值 invalid）；识别契约（`db-row` 分流、裸 `@row:` 与邮箱形态不捕获、尾标点剥离、四类记号混合文本顺序命中）；chip 渲染（`@表.条件` + title 全记号 + 无点击）；chip 插入路径 label 为 `表.条件`；PreviewGrid 行入口（mysql 主键行 `@` 在名前 + 回传主键条件、复合主键逐列、mongo `_id`、无主键/Redis/截断/BLOB 无入口）；BrowsePane 接线探针（预览点开单元格 → 详情栏 @ → 宿主链路还原 `@row:<连接>/<库>/<表>/<条件> `）；apply() 注册四 chip 席位（sidebar-registration 席位数 3→4）。
- 前后对照取证：`assets/mention-row-level/`（亮/暗 × Before/After × 2 场景，真实 `dist/` + 改动前后两版真实 `client.js` + 真实 sqlite 示例库；DOM 机器校验详情栏 @ presence 与名前位置逐项断言，接线探针点击行 @ 后宿主桩还原完整 `@row:` 记号，对话文本场景断言 `db-row` chip 渲染；像素机器校验文字像素占比 0.79%–2.23%）。

## 1.9.40

### 新增(数据浏览)

- **@ 引用扩展到库粒度（用户需求：所有库也能 @ 引用，不仅限于表和字段）**：新增 `@database:<连接id>/<库名>` 记号——对象树库行与面包屑库段各加一个常显 @ 图标（与表行/表名 @ 同款名前位置），点击即把当前库以 `@database:` 记号插入会话输入框（官方引用 chip 同款，chip 只显示 `@库名`）；对话文本中 `@database:` 记号渲染为独立引用 chip（新 `db-database` 席位），与既有 `@db:`（表）/`@col:`（字段）三类记号在同一识别规则内按命名空间分流互不误认。模式不进库记号——库引用只到库粒度，模型按工具说明先 `schema`（不给 table）了解库内结构。触发源 codec / 纯文本降级 / 剪贴板兜底链路沿用不变；`TOOL_DESCRIPTION` 与 SKILL.md 的段位解析约定同步补充 `@database:`。
- `tests/client/table-mention.spec.ts` 扩至 57 条：`@database:` 编解码 round-trip（两段形态、%XX 转义、非法 % 序列、段数/空段 invalid）；识别契约（`db-database` 分流、裸 `@database:` 与邮箱形态不捕获、三类记号混合文本顺序命中）；chip 渲染（`@库名` + title 全记号 + 无点击）；chip 插入路径 label 为库名；面包屑库段/表名双 @ 按钮位置与插入内容（PG 系库段不含模式）；对象树库行 @ 入口（@ 在库名前 + stopPropagation 不触发展开）；apply() 注册 `db-database/db-table/db-column` 三个 chip 席位。
- 前后对照取证：`assets/mention-db-level/`（亮/暗 × Before/After × 2 场景 × 500px@2x，真实 `dist/` + 改动前后两版真实 `client.js` + 真实 PG 17 示例双库（中文 COMMENT + 视图）；DOM 机器校验库行/面包屑 @ presence 与名前位置逐项断言，接线探针点击库行 @ 后剪贴板还原 `@database:<连接>/<库>` 记号；像素机器校验文字像素占比 1.95%–2.74%）。

## 1.9.39

### 修复(oracle)

- **老服务器浏览 ORA-00933 修复（用户「查看表」报错的根因）**：浏览翻页 SQL 此前统一用 `OFFSET n ROWS / FETCH FIRST` 语法（Oracle 12.1 引入）——连接打通后的老服务器（11g 及更早，正是此前报 NJS-138 的那批库）上「查看表/数据浏览」必报 ORA-00933: SQL command not properly ended。现按 `v$version` 主版本自适应：<12 走经典 ROWNUM 包裹分页（offset/limit 为内部钳制整数，内联无注入面），≥12 维持现状；探测失败（v$version 不可读）按现代处理不改变既有行为。覆盖 listTables / previewRows / searchRows / filterRows 全部浏览翻页路径；版本探测进程内缓存只查一次。`tests/adapters-nosql-ent/oracle-pagination.spec.ts` 新增 5 例（11g ROWNUM / 19c 既有契约 / 探测失败回退现代 / legacy 绑定顺序 / 探测缓存）；`oracle-dmdb.spec.ts` 既有 Oracle 浏览契约随探测调用平移索引并补 v$version 应答（48 例全过）。
- **NJS-118 行动指引刷新**：旧提示「重启宿主后，在建立其它 Oracle 连接前先使用带 OCI 库路径的连接」已被 thick 优先标记与显式路径预启用取代（重启后配置了 OCI 库路径的连接总是最先启用，与连接顺序无关）——指引改为「完全退出并重启 DSH 桌面端后重试」，避免误导用户关心已不存在的连接顺序约束。
- `oracle-conn-resolve.spec.ts` NJS-118 断言随文案更新（36 例全过）。

## 1.9.38

### 修复(oracle)

- **本机已装客户端自动发现（含 Navicat 自带 OCI）**：零配置出口在「系统 PATH」与「官方下载」之间新增本机发现——扫描 Navicat 安装目录（`Program Files\PremiumSoft\Navicat *` 内自带 oci.dll）、`C:\oracle` 等常见 Instant Client 位置，命中即启用 Thick（复用本机已装客户端，不涉及再分发，零网络依赖；即「Navicat 的方式」的本机实现）。已装 Navicat 的环境无需下载、无需网络即可连老服务器。
- **顺序陷阱的一次重启闭环**：发现/下载到手可用客户端但启用被「进程内已有 Thin 连接」（驱动 NJS-118 限制）拦下时，仍把该连接记入 thick 优先标记，报错改为明确指引「已记下该连接：重启宿主后将自动以 Thick 直连，无需再关心其它连接的先后顺序」——把原来反复出现的困惑收敛为一次重启。
- `tests/adapters-nosql-ent/oracle-oci-setup.spec.ts` 新增 discoverLocalInstantClient 契约（直接命中/父目录一层展开/未安装跳过/缺库文件跳过）；`oracle-conn-resolve.spec.ts` 随回退链更新（本机发现 mock 注入），新增「发现命中但被顺序陷阱拦下 → 写标记 + 明确指引」断言。

## 1.9.37

### 修复(oracle)

- **thick 优先标记——消除多 Oracle 连接的顺序陷阱**：驱动限制进程内建成过 Thin 连接后无法再启用 Thick（NJS-118），多连接场景下「其它新版 Oracle 先连 → 老服务器连接被锁死在 Thin → 重启宿主才能连」随连接顺序反复出现。现兜底成功启用 Thick 的连接把 libDir 记入数据目录 `oci/thick-connections.json`；宿主重启后为该连接建池先按标记启用 Thick（Instant Client 已在本机缓存，秒级完成），建连顺序不再影响可用性。标记失效（Instant Client 被删）自动清除并回退常规流程。
- **自动下载支持 Windows 系统代理**：Clash/V2Ray「系统代理」写注册表（GUI 宿主进程通常没有 `HTTPS_PROXY` 等环境变量），代理-only 网络下自动下载会直连失败——现环境变量缺省时读取注册表 `Internet Settings`（ProxyEnable 开关 + ProxyServer 的 http/https 段，优先 https），经 CONNECT 隧道访问 Oracle 官方下载地址；reg 不可用/未开启系统代理时保持直连。
- `tests/adapters-nosql-ent/oracle-conn-resolve.spec.ts` 新增 thick 标记 2 例（回退成功写标记 + 重启后先启用再建池且不受顺序影响、标记失效自动清除回退 thin）；`oracle-oci-setup.spec.ts` 新增 parseWindowsRegProxy 4 例（开启/关闭/协议分段/缺字段），共 18 例。

## 1.9.36

### 修复(达梦)

- **含 LOB 列的表数据浏览报「Do not know how to serialize a BigInt」**：dmdb 默认 LobMode=1 时 TEXT/IMAGE/BLOB/CLOB 列的行值是 Lob 流对象（内部含 BigInt 字段），行值规范化落 JSON.stringify 兜底必抛，再被包装成「请检查连接串/凭据」的误导提示——无 LOB 列的表一直正常，即用户看到的「查看某些表时报错」。现按 getData/getLength 双方法识别 Lob 行值（驱动未导出 Lob 类，instanceof 不可用），CLOB 取文本、BLOB 取 0x hex 前缀并截断；行值规范化同时改为在借出的连接归还前完成（out-of-row 大对象读取要在连接上做取数往返，归还后再读会与池内其他借出方并发复用同一条连接）。

### 新增(数据浏览)

- **列头值清单快捷筛选——补全 Navicat 漏斗「按值筛选」主路径（#77）**：列头漏斗新增「▽ 按值筛选」弹层——点漏斗弹出该列去重值列表（带记录数、按计数排序、上限 200 防大表扫描），勾选若干值后「应用筛选」即按所选值集合过滤（等价 `IN (...)`，NULL 显示为 NULL 芯片）；原「≡ 自定义行」入口并列保留，比较类操作符仍走自定义条件行。`tests/client/browse-filters.spec.ts` 随契约更新；前后对照取证见 `assets/navicat-column-filters-values/`（亮/暗 × Before/After，像素机器校验 1.78%–2.97%，客户端 337 例全绿）。

### 变更(数据浏览)

- **@ 引用入口改到名称之前（反馈整改）**：@ 图标此前缀在表注释之后（行尾），现按用户要求一律常显在名称之前——对象树表行与搜索结果行（chevron 与表名之间）、面包屑表名前、结构页字段名前、数据预览列名前，与对话内 `@表名` 引用 chip 同序；不再悬停浮现（常显避免浮现时行内容横移，@ 入口也更容易被发现）。点击/双击手势与插入链路不变（表行/面包屑 @ 插 `@db:`、双击字段行/列头插 `@col:`，chip 与降级链照旧）。
- **面包屑行补全表身份（更完整布局）**：表名旁新增类型后缀（视图等非普通表，树内同款规则）与表注释（超宽省略，title 保留全文）——此前注释只在树行可见，选中表后内容区不显示。
- **筛选按表独立生效（根因修复）**：请求守卫从全局单序号改为按页签各记序号、响应按内容区归属落地——响应仍归属当前页签时进内容区，已切到别的表时并入该表快照。旧实现下给 A 表应用筛选后请求在途（慢查询如表）时切到别的表或重重点 A 表树行，在途响应会被作废，切回恢复的是筛选生效前的旧数据（「筛选 · N」亮着而数据未筛）。现该场景下筛选结果并入 A 表页签，切回原样可见且零重拉；该表在途请求失败也并入其快照（切回可见错误并可重试，不污染当前查看的表）。
- **页签筛选徽标**：每个页签以 ▽N 徽标标注该表自己的已提交筛选数，筛选按表独立生效一眼可辨；页签结构契约 `tabLabel` 同步剥离徽标字形。
- 修复：筛选「无匹配数据」空态的清除按钮引用了不存在的 `setSearchInput`（点击即抛 ReferenceError），已移除该残留引用。

### 测试(数据浏览)

- `tests/client/browse-tabs.spec.ts` 新增 4 条（6 → 10）：慢查询在途切表响应并入原表快照（切回零重拉见筛选结果）/ 同表重重点树行不作废在途请求（响应仍落内容区）/ 切走后该表请求失败错误并入快照（切回可见错误且不影响当前表）/ 页签 ▽N 筛选徽标；stub fetch 增加 `fetchOverride` 门控（慢查询挂起放行）。
- `tests/client/table-mention.spec.ts` 更新 4 处并新增 1 条（47 → 48）：@ 入口样式契约改为「常显名前缀」（断言旧 `display:none` 与悬停浮现规则已废）；面包屑 @ 在表名之前（新增）+ 面包屑类型后缀与注释（新增）；结构页字段行 @ 在字段名前且回归 6 列；列头 @ 在列名前；树行 @ 在表名前。`tests/client/preview-pager.spec.ts` 的 openTable 源码断言随实现更新（`totalOut` 计数语义不变）。
- 前后对照取证：`assets/browse-mention-position/`（亮/暗 × Before/After × 3 场景 × 500px@2x，真实 `dist/` + 改动前后两版真实 `client.js` + 真实 PG 示例库（表注释 + 视图）；DOM 机器校验 @ 位置/徽标/面包屑身份逐项断言，像素机器校验文字像素占比 1.14%–3.27%；分支合并 master（#77）后于合并后工作区重摄，两版列头均含 #77 的 ▽/≡ 双钮）。

## 1.9.35

### 修复(数据浏览)

- **响应序列化 bigint 兜底**：任一适配器的数值（如超精度整数列）以 bigint 漏出到 HTTP 响应时，JSON.stringify 会整包崩溃，浏览页就地显示「Do not know how to serialize a BigInt」。现 `send` 单点兜底：bigint → 字符串（保精度、前端可读），与 `lib/transfer.ts` 快照「bigint 键转字符串」同口径；`tests/http/api.spec.ts` 新增 2 例锁定（结构返回含 bigint 200 ok + 嵌套位置字符串化）。

### 文档(oracle)

- NJS-138 行动指引去除对其他数据库工具的提及（用户要求报错不出现其他软件名），改为直接描述 Thick（OCI）模式与获取途径。

## 1.9.34

### 依赖

- **minimatch 升级至 ^11.0.7**：修复 CVE-2026-140008（11.0.0–11.0.6 长通配符编译二次方时间回归；dev 依赖链经 @stryker-mutator 引入）。overrides 与依赖树同步升级（实际解析 11.0.10），消除 GitHub 高危告警（dependabot #26）。

## 1.9.33

### 修复(oracle)

- **自动下载支持环境变量代理**：Clash/V2Ray 等本地代理场景下，`HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY`（含小写）生效——经 CONNECT 隧道访问 Oracle 官方下载地址（此前只直连，代理-only 网络会下载失败）。
- **连接报错标注插件运行版本**：NJS-138 回退诊断追记「插件 vX.Y.Z」，宿主「更新了但没生效/还在跑旧版」一眼可辨（旧版报错文案不带回退诊断，是版本误判的常见来源）。
- `tests/adapters-nosql-ent/oracle-oci-setup.spec.ts` 新增 downloadProxy 优先级 2 例；`oracle-conn-resolve.spec.ts` 回退诊断补版本标注断言。

## 1.9.32

### 新增(数据浏览)

- **多表页签（Navicat 式多表并看）**：数据浏览此前一次只能看一张表，切表即丢筛选——筛好一张表再打开另一张，回来时筛选已被复位、页码归一。现树内点表即开为页签（已打开的同表直接激活），页签条复用 SQL 控制台页签样式（窄面板横向滚动），点页签切回该表时筛选条件、页码与已加载数据从快照原样恢复且不重新请求；每个打开的表各留自己的 Navicat 式分页（首页/末页/页码快跳/总行数）与筛选态。只有点「清除筛选」或关闭页签（×）才复位——关闭即丢弃该表快照，重开为全新视图；项目授权收窄时非授权连接的页签整页关闭并丢弃快照（重开无越权残留）。实现上快照仅存内存（与控制台页签同语义），`loadedKeyRef` 保证只有数据归属当前页签时才写快照（防止切表瞬间的串页写入），恢复时递增请求守卫序号作废前表在途请求（晚到响应不得盖掉恢复出的视图）。跨表 JOIN 查询仍走 SQL 控制台（不受此改动影响）。

### 测试(数据浏览)

- `tests/client/browse-tabs.spec.ts` 新增 6 条：树内点表开页签 / 同表复用不重复开 / 页签条结构（复用 `dbt-cm-tab*` 样式、aria、未开页签零渲染）/ 切表复位筛选与切回恢复（筛选/页码/计数原样恢复且零请求）/ 翻页沿用当前页签筛选 / 关闭页签丢快照（重开全新加载）/ 授权收窄整页关闭。规格自带的 stub React 增加 `flush()`（真实执行 effects，事件驱动状态流转）。

### 变更(数据浏览)

- **@表/字段引用改为官方 @ 引用同款引用 chip（反馈整改）**：侧边栏 @ 入口插入不再落纯文本记号，改走宿主 `conversation.input` 的 `insertReference` 正式引用 chip——输入框里仅显示 `@表名`（字段为 `@表.列`）的蓝色引用样式（business 主色，无边框，悬停淡色底，指标与官方 composer 引用 chip 一致），发送时经注册触发源的 codec 还原为完整 `@db:` / `@col:` 记号给模型（TOOL_DESCRIPTION / SKILL.md 的模型侧约定不变，剪贴板复制/粘贴也保持记号原文）。前置条件与降级链：引用 chip 需要宿主 `inputTriggers` 服务可注册触发源且输入 face 提供 `insertReference`（当前官方宿主都满足）；触发源注册失败或旧宿主缺通道时退化为纯文本记号插入，输入框提交中拒插才退化为剪贴板复制，每级断点仍带 `console.warn` 诊断。
- **新增 `db` 触发源（引用序列化所属）**：宿主按 source 名路由 chip 的提交序列化，未注册源的 chip 会挡发送——注册 `trigger: '@'`、`name: 'db'` 的触发源承载 codec（`clipboardText` / `serialize` 均还原记号原文）；`candidates` 恒空，@ 菜单不新增可见分组，全空组自动收起，不影响官方文件 @ 菜单。
- **对话文本中的引用 chip 同步换官方形态**：此前为灰底描边胶囊（`@db:` + 表名），现改为官方引用 chip 同款——`@` 标记 + 表名/表.列、business 蓝文字、无边框、悬停淡色底；完整记号保留在 title 悬停里。
- 触发源注册与 chip 路径以注册位判定，插件卸载随 disposer 撤销；注册位未置位时绝不插入无 codec 的 chip（会挡发送）。

### 测试

- `tests/client/table-mention.spec.ts` 新增 8 条（39 → 47）：引用 chip 插入路径（ref 四字段 + 捕获 span + 聚焦 + 不走纯文本、@col: 的表.列 label、拒插 busy 不回落、触发源未注册走纯文本）、触发源契约（trigger/name/candidates/codec、注册置位与撤销清除、重名回退 false）、apply() 的 inputTriggers 注册与撤销；chip 渲染断言换官方形态（`@` + 表名/表.列）；样式契约新增「business 蓝文字、无边框、悬停淡色底」源码断言（旧灰边框断言废弃）。

## 1.9.31

### 新增(oracle)

- **Instant Client 自动下载（NJS-138 插件内直连，多机免安装）**：thin 被老服务器 TNS 协议拒绝（NJS-138）、连接未显式配置 OCI 库路径、系统 PATH 也没有可用客户端时，插件自动从 Oracle 官方匿名分发地址（download.oracle.com/otn_software，免登录，与官方 yum 仓库/docker 镜像同源）下载 19c Instant Client basiclite 到数据目录 `oci/`，解压后启用 Thick（OCI）模式并重试一次建池——多台电脑各自完成一次下载（约 34-39MB）即可直连，无需逐台手工安装。下载一次长期复用（跨重启缓存命中不再下载），并发建池单飞只下载一次。平台覆盖官方发布过 19c 客户端的组合（Windows/Linux x64 用 19.25、Linux arm64 用 19.25、macOS x64 用 19.8）；Apple Silicon 无 19c 客户端不提供自动下载（报错引导）。新模块 `lib/adapters/oracle/oci-setup.ts`：标准库 zlib 实现 zip 解压（目录项、Linux 包符号链接 libclntsh.so→.19.1、Unix 可执行位、zip-slip 防护），https 下载固定官方域名、跟随重定向时拒绝非官方目标、限时 180 秒、512MB 上限与最小体积校验（拦截劫持页）。数据目录解析单点化为 `defaultDataDir()`（`DSH_DB_TOOL_DIR` 覆盖同样作用于 oci 缓存）。README（中/英）安装、数据存放、安全模型三节同步。

### 修复(oracle)

- **NJS-138 回退失败带自诊断**：1.9.29 起建池遇到 NJS-138 会自动尝试系统 PATH 中的 Instant Client；回退失败时此前只报原始 NJS-138，用户无法分辨「插件未更新」还是「本机没有可用的 Instant Client」。现把两级出口（系统 PATH → 官方自动下载）的结果追记在报错里（如「（已自动尝试启用 Thick（OCI）：系统 PATH 无可用客户端，官方 Instant Client 自动下载也未完成——DPI-1047 …；下载/解压失败：HTTP 403）」，多行驱动报错取首行限长），原始 NJS-138 仍为主体、行动指引保留在提示段——诊断可见但不覆盖真实原因。
- **NJS-138 行动指引补版本事实**：提示从「填写 OCI 库目录」扩为「本机安装 Oracle Instant Client（老服务器建议 19c；客户端过新连不了更老服务器）并加入 PATH 后可免配置自动启用，或在连接的「高级选项」里填写其库目录后重启宿主重试」——把 PATH 自动回退与自动下载写进用户能看到的报错里。
- `tests/adapters-nosql-ent/oracle-oci-setup.spec.ts` 新增 12 例（平台规格映射、zip 解压目录/符号链接/可执行位/zip-slip、缓存命中、体积校验、下载失败、并发单飞）；`oracle-conn-resolve.spec.ts` 更新回退链断言并新增「PATH 失败 + 自动下载成功 → 下载目录启用 Thick 重试建池」1 例。

### 依赖

- **cross-spawn 升级至 7.1.2（dependabot #66）**：补丁版本升级，修复供应链漏洞。

## 1.9.30

### 变更(数据浏览)

- **@引用插入链路与宿主解析取法对齐**：会话作用域上的 `conversation` 服务解析改为宿主自身 `scopedConversation` 同款取法——`sctx.get("conversation")` 优先（宿主 dsh-client-ui-conversation/apply 的官方取法），旧宿主 scope ctx 无 `get` 时回落属性读取；解析行为与官方对话输入通道一致，剪贴板复制仍只作旧宿主/输入框拒插的最后兜底。
- 清理 @ 引用测试面冗余导出：`__testables` 移除规格未使用的 `DB_MENTION_NS` / `COL_MENTION_NS` / `encodeMentionSegment` / `decodeMentionSegment` / `mentionRuleMatch`（内部实现不变）；技能文档的手势描述与 1.9.29 重排后实况对齐（对象树表行/面包屑 @、结构页与预览列头双击）。

### 测试

- `tests/client/table-mention.spec.ts` 新增 2 条：会话作用域带 `get` 时优先走 `get("conversation")`（不触碰属性读取）、无 `get` 回落属性读取。

## 1.9.29

本版修复 Oracle Thin 连接对老服务器 TNS 协议的兼容（NJS-138 自动回退系统 Instant Client），并把数据浏览的 @ 表/字段引用入口重排到对象树悬停与字段双击。

### 修复(oracle)

- **NJS-138 自动回退**：Thin 模式被老服务器 TNS 协议拒绝（NJS-138）且连接未显式配置 OCI 库路径时，建池自动以默认搜索路径（PATH / LD_LIBRARY_PATH）启用一次 Thick（OCI）模式并重试一次——本机已装 Oracle Instant Client 的环境免配置直连（对齐 Navicat 依赖系统 OCI 的取法）。回退不成功（本机无 Instant Client 等）一律保留原始 NJS-138 报错与行动指引，不用回退错误盖掉真实原因；自动重试边界与 SQL Server 强制加密、达梦 DES_CFB 两处一致（只重试一次、只针对一种特征原因、显式参数不干预）。
- **误拦修复**：thin 建池**失败**后同进程补填 OCI 库路径重测，不再被「已创建过 Thin 模式连接，需重启宿主」误拦——驱动的 thin 已用标记仅在池**建成**时置位（oracledb 26 `lib/oracledb.js:737-739/823-825`，`initOracleClient` 的 NJS-118 拒绝只看该标记），此前适配器把失败尝试也计入属过严；只有成功建成过 thin 池才仍要求重启宿主（驱动真限制，提示不变）。
- `tests/adapters-nosql-ent/oracle-conn-resolve.spec.ts`：NJS-138 回退成功/回退失败保留原文/非 NJS-138 不回退/显式路径不回退/回退后异路径冲突拒绝共 5 例；thin 失败后同进程补 OCI 路径无需重启宿主 1 例（原「失败同样封死 thick」断言按驱动源码事实更正）。
### 变更(数据浏览)

- **@表/字段引用手势重排（反馈整改）**：表引用入口上移到**对象树**——每个表行（含跨库搜索结果行）与面包屑行悬停浮现紧凑 @ 图标，点击即把该表 `@db:` 记号插入会话输入框（不改变树选中）；字段引用改为**双击手势**——结构页双击字段行、数据预览双击列头，均插入该字段 `@col:` 记号（字段行 / 列头保留等效的悬停 @ 按钮）。悬停浮现、24px 命中区、宿主 alias 配色等形态不变。
- **插入链路加固与诊断**：会话作用域解析由单一 `sessions.scope(id)` 扩展为 `scope → binding(id).ctx` 两级回退（同一保留代的借用句柄）；宿主链路每一断点（sessions 缺失 / 作用域不存在 / conversation.input 不可用 / 输入框拒插 / 异常）均 `console.warn` 输出具体阶段，用户再遇「已退回复制」时可凭控制台定位，不再无从排查。

### 测试

- `tests/client/table-mention.spec.ts` 扩至 38 条：新增对象树表行 @ 入口（点击插入 `@db:` 且 stopPropagation 不触发行选中/展开）、结构页双击字段行、数据预览列头双击与列头 @ 按钮（等效 + 阻断冒泡）、`insertDbMention` 的 `binding` 回退路径。

## 1.9.28

本版继续收敛筛选窗格对数据区的遮挡：应用筛选后窗格自动收起，数据区与窗格表面改为宿主画布同源的不透明底色，透明透底不再出现。

### 变更(数据浏览)

- **应用筛选后窗格自动收起**：点「应用筛选」（或值输入回车）后条件窗格立即收起、草稿清空，数据区回到最大可视；生效条件数在「筛选 · N」按钮与列头漏斗高亮上体现，再点「筛选」自动带回已提交条件继续编辑。
- **数据区不透明化**：数据表格区与筛选窗格底色改用宿主画布 token（`--dsw-alias-bg-base`，缺省回退随主题的实色 `#151517` / `#ffffff`），不再使用半透明表面——任何宿主画布内容都不会透过数据区显示，杜绝「透明弹窗」观感。
- 条件行区限高 150px 内部滚动（3 条件行场景下窗格总高约 110px），配合自动收起，数据表格在窗格任何状态下都保持主要可视面积。
- **分页条单行紧凑化**：首页/上一页/页码快跳/下一页/末页/筛选按钮 24px 高、短内距，整条单行不换行（窄面板横向滚动兜底），底色同样不透明——分页控件不再以多行半透明条带压占数据区下缘。
- **分区结构对齐 Navicat 数据编辑器**：筛选入口从底部记录条移到**面包屑行右侧**（▽ 筛选 · N，生效时高亮；零新增横条——不再设独立工具条，数据区上缘不增加任何遮挡）；底部记录条改为 Navicat Record Bar 同构——图标导航按钮「|◀ ◀ [第 n / m 页] ▶ ▶|」+ 记录总数右对齐（按钮带 title/aria-label，读屏与悬浮提示保留）；浏览网格取消圆角卡片观感（直角满幅，对齐 Navicat 网格样式）。功能与请求契约不变，仅位置与形态调整。
- 前后对照取证：`assets/navicat-column-filters-compact/`（亮/暗 × Before/After × 500px@2x；DOM 量化条件行高 58→28px、窗格 238→138px、数据表格顶边 720→620；像素机器校验文字像素占比 > 0）。


- **筛选窗格紧凑化（对齐 Navicat 构建器布局密度）**：条件行区限高 200px 内部滚动——窗格展开不再把数据表格挤出可视区；条件行改单行不换行，字段 / 操作符下拉定宽 140px、值输入占满剩余宽度、行间 AND-OR 下拉 80px，多行条件下各列对齐（Navicat 构建器同款排布）；工具条（添加条件 / 应用筛选 / 清除筛选）固定在条件行区上方。
- 前后对照取证：`assets/navicat-column-filters-compact/`（亮/暗 × Before/After × 500px@2x，真实 `dist/` + 双版本真实 `client.js` + 真实 sqlite 示例库；DOM 机器校验窗格结构契约，像素机器校验文字像素占比 > 0）。

## 1.9.26

本版把项目授权卡片的视觉与授权等级一一绑定：未授权=灰、只读=绿、读写=红，扫一眼即可分辨每个连接的授权状态，无需逐卡读字。

### 变更(项目授权)

- **授权卡片三态着色**：模式徽标语义由「读写=绿、只读=灰、未授权无徽标」改为「未授权=灰、只读=绿、读写=红」——只读=安全绿、读写=高风险红（与语句确认弹窗目标条 rw=danger 同语义）、未授权=中性灰（复用 `--dbt-text-secondary`/`--dbt-success`/`--dbt-danger` 既有 token，亮暗主题自动反转）；未授权也渲染灰色「未授权」徽标（不再留空）；整卡描边与徽标同色，卡片群中三态一眼可辨。文案、seg 选择器与授权链路（seg 点击 → PUT/DELETE `/grants`）完全不变。
- 前后对照取证：`assets/grant-card-colors/`（亮/暗 × Before/After × 默认/交互态 × 500px@2x，真实 `dist/` + 双版本真实 `client.js` + 真实 PG/SQLite 示例库；DOM 机器校验徽标/描边颜色与 seg 契约，像素机器校验画布 token 值、前景像素占比与三态描边逐色计数）。

### 测试

- `tests/client/grant-cards.spec.ts`：模式徽标契约改为三态（未授权灰「未授权」/只读绿「只读」/读写红「读写」，均 aria-hidden），新增徽标颜色+描边同色逐卡断言；分组网格、地址副行、seg 整卡宽与授权链路等其余用例不变。

本版把数据预览的内容查找统一到 Navicat 式逐字段筛选：跨列「搜索字段内容」搜索框从浏览界面移除。

### 变更(数据浏览)

- **「字段搜索」改为「筛选」**：数据预览分页条不再提供跨列关键字搜索框；对某列内容做包含匹配改由列头漏斗一键完成（点列头漏斗 → 该字段「包含」条件行 → 输入值 → 应用/回车），多字段联合继续走筛选窗格（复选框启停 / 行间 AND-OR / 混合连接符左结合括号）。服务端 `/api/preview` 的 `search` 参数与适配器 `searchRows`/`countRows` 搜索契约原样保留（审计、脚本与 API 调用方不受影响），仅浏览界面收敛为单一筛选入口；Redis 仍按连接类型隐藏筛选入口。
- `tests/client/preview-pager.spec.ts`：跨列搜索框移除契约（分页条无搜索输入、样式类改为筛选窗格）、快跳翻页不重拉计数、筛选零匹配空态；`tests/client/browse-filters.spec.ts`：状态槽位随搜索态移除同步更新。

## 1.9.25

本版把项目授权视图改为连接管理同款的卡片样式：按数据库类型分组、每张连接一张授权卡，授权模式选择更大更直观；授权链路（seg 点击 → PUT/DELETE `/grants`）与 ro/rw 语义完全不变。

### 变更(项目授权)

- **授权视图卡片化（对齐连接管理）**：连接行式列表（`dbt-group/dbt-listrow` 一张 inset grouped 卡）改为按数据库类型分组小节（`dbt-kindgroup`，节头 = 类型简称 + 数量，组序按 DB_KINDS）+ 自适应卡片网格（`dbt-conncards/dbt-conncard`，auto-fill + minmax 随侧栏宽度自适应列数与卡片大小）。每张连接一张授权卡：头行为 kind 胶囊（带数据库图标）+ 连接名 + 模式徽标（读写=绿描边胶囊、只读=灰描边胶囊，`aria-hidden`，seg 仍是权威状态源），地址副行展示 safeUrl / host:port（单行省略 + title 全文，帮助区分同名连接），底部为整卡宽三段均分的授权 seg（未授权/只读/读写；`flex:1 1 0` + `width:100%` + `box-sizing:border-box` 内联覆盖，目标更大更易点选，窄卡长英文文案单行省略优雅降级）。样式全部复用既有 `--dbt-*` token 与连接管理卡片类，无新增 CSS 规则与配色源；空授权引导文案「每行」改「每张卡片」（中英同步），状态摘要行、`busy=grant` 禁用与空连接引导不变。
- 前后对照取证：`assets/grant-cards/`（亮/暗 × Before/After × 500px@2x，真实 `dist/` + 双版本真实 `client.js` + 真实 PG/SQLite 示例库；DOM 机器校验卡片分组/seg 整卡宽/aria 契约，像素机器校验画布 token 值与文字像素占比 > 0）。

### 测试

- `tests/client/grant-cards.spec.ts` 新增 8 条：授权视图不再渲染 `dbt-group/dbt-listrow`、分组小节 + 卡片网格结构（组序/节头/数量）、卡片头行（kind 胶囊带 svg 图标、PG 简称、ro/rw 徽标 aria-hidden 且未授权无徽标）、地址副行（safeUrl / host:port 回退 + title 全文）、seg 整卡宽三段均分与 radiogroup/aria-checked 契约、状态行（空授权引导文案 / 计数摘要 / 无连接空态无网格）、授权链路（PUT 带 projectPath+connId+mode、DELETE 仅 projectPath+connId、成功后 reload、busy=grant 全量禁用）。
- `tests/client/conn-cards.spec.ts` 契约同步：连接管理与项目授权各有一处 `dbt-conncards/dbt-conncard`（计数 1→2），`dbt-kindchip` 全仓仍两处（连接卡片头行 + 授权卡片头行）；`dbt-group/listrow` 留给控制台/传输等视图。

本版修复连接保存链路的两处「配置测试成功、保存后不生效」：Redis 分字段库号被静默丢弃（保存后永远连 db0），以及字符串端口保存后编辑回填/卡片端口消失（前端 v1.8.1 起端口原样发字符串的遗留回归）。

### 修复(Redis)

- **分字段保存的库号（database）静默丢弃，保存后永远连 db0**：`buildUrl` 只认 `typeof database === 'number'`，而前端所有字段原样发字符串（v1.8.1 起），填 `2` 存的是字符串 `'2'` → URL 不拼 `/2` → 连接静默落在 db0。测试连接测不出（PING 不分库），保存后浏览/操作的是错误逻辑库。现与端口同口径：合法数字串转 number 拼入 URL，`0`/留空=默认 db0 不拼路径段，非负整数以外的值 fail-closed 抛中文错误（不再静默回退）。数据传输的 Redis 读/写连接同样经 `buildUrl`，一并修复。

### 修复(连接管理)

- **字符串端口保存后编辑回填与卡片端口消失**：前端 v1.8.1 起端口原样发字符串（fail-closed 校验移到适配器侧 `validPort`），但 `toMeta` 只回显 `typeof port === 'number'` 的端口——分字段保存的连接 `meta.port` 缺失，编辑弹窗端口空白、连接卡片丢端口、传输页端口显示「—」，被误读为「保存没保存上」。现把合法数字串（1-65535 整数）投影为 number 回显，已存老记录同样修复；非法值仍省略不回显假值（连接时由适配器报错）。

### 测试

- `tests/adapters-nosql-ent/redis.spec.ts` 新增 4 条：`buildUrl` 字符串库号 `'2'`/`'15'` 拼入 URL 且与数字等效、留空/`0` 不拼路径段、非法库号（`'abc'`/`-1`/`1.5`/`true`）抛中文错误、`createRedisAdapter` 非法库号在 connect 前抛错（不触网）。
- `tests/store/connections.spec.ts` 新增 1 条：字符串端口 `'14330'`/`'6379'` 经 create/update/list/get 回显为 number，非法端口 `'abc'` 不回显假值。

## 1.9.24

本版修复 1.9.23 在真机宿主上右侧栏完全不显示的回归：apply() 改用官方文档指定的可选服务查询写法（ctx.get("uiConversation")，缺失即整体跳过、记号退化为普通文本），不再声明进 inject；同时把 skills/db-admin/SKILL.md frontmatter description 中破坏 YAML 解析的 @db:/@col: 记号改写为无冒号表述。


### 修复(右侧栏)

- **修复 1.9.23 在真机宿主上右侧栏完全不显示的回归**：`apply()` 里裸读 `ctx.uiConversation`（可选服务，未声明进 `inject`），而 vendored cordis 的 Context 代理对未声明 inject、也未 provide 的服务属性是「读取即抛」（`cannot get property "uiConversation" without inject`）——异常冒出 `apply` 后插件 fiber 直接 failed，页签类型、正文/标题席位、引导卡片全部注册不上，引导页没有「数据库」入口，真机宿主启动日志报 `web boot: warning: 1 entry did not activate`。改回官方文档指定的可选服务查询写法（`framework/service`：「Optional: omit inject and query with ctx.get() at the use site」）：`ctx.get("uiConversation")` 缺失返回 `undefined` 时整体跳过，记号退化为普通文本，语义与原注释一致；极旧宿主连 `ctx.get` 都没有时同样跳过。`inject` 仍不声明 `uiConversation`——声明会把不提供该服务的旧宿主变成整插件永久 pending，比跳过引用功能严重得多。本地普通对象桩读未声明属性只是 `undefined`，此前永远复现不了该故障；`tests/client/sidebar-registration.spec.ts` 新增「严格 ctx」契约组（Proxy 桩按 vendored cordis 同语义对未声明服务属性抛错），锁定：`apply` 在严格 ctx 下注册完整、宿主缺 `uiConversation` 时零 mention 注册不抛错、`exports.inject` 不含 `uiConversation`；`tests/client/table-mention.spec.ts` 的 `makeApplyCtx` 改为按 `ctx.get()` 契约供数（桩不再挂 `uiConversation` 属性，回退到属性读取的写法会直接拿不到服务）。
### 修复(技能)

- `skills/db-admin/SKILL.md` frontmatter description 中的 `@db:/@col:` 记号含 ASCII 冒号+空格，破坏 YAML 纯量解析（任何标准 YAML 解析器报 mapping values are not allowed here，技能加载时 frontmatter 读不出），改写为无冒号的 `@db 与 @col 表/字段引用记号`；正文不受影响。

### 文档(技能)

- `skills/db-admin/SKILL.md` 补齐 1.9.22 / 1.9.23 的模型侧行为：新增「表/字段引用（@db: / @col:）」一节（记号来自数据浏览面板的面包屑/结构页行入口，不是文件路径；`@db:` 段位解析为 conn_id + database（第 3 段存在时传 "库名.模式"）+ 表名、`@col:` 末段为列名；段内 %XX 先解码；结构不确定先 `schema`，取值用 `query` / `preview`；引用不绕过授权与确认）；`schema` 说明补「表与视图一起列出」（SQL 系视图 type `VIEW`、PG 系物化视图等原样标注、MongoDB `collection`/`view`、MongoDB 视图结构页不含索引）与「清单按账号权限过滤」（PG/GaussDB CONNECT/USAGE+SELECT、SQL Server HAS_DBACCESS/SELECT，清单里没有 ≠ 不存在）；九库方言速查 Oracle / 达梦元数据入口改为表+视图一次取全；侧边栏数据浏览面板行补视图、权限过滤、总行数、分页快跳、跨列内容搜索与 @ 引用入口（`/api/preview` 支持 `search` / `total` 参数）。

## 1.9.23

本版新增数据浏览的表/字段 @ 引用：面包屑与结构页每字段行各有一个行悬停浮现的 @ 入口，把表以 `@db:`、列以 `@col:` 记号插入对话输入框，对话中渲染为独立引用 chip，模型侧据约定用 query / preview / schema 实时读取该表或该列。

### 新增(数据浏览)

- **@表/字段引用（数据浏览 → 对话）**：面包屑行与结构页每个字段行各有一个 @ 引用入口，把当前表以 `@db:<连接id>/<库名>[/<模式>]/<表名>`、该列以 `@col:<连接id>/<库名>[/<模式>]/<表名>/<列名>` 记号插入当前会话输入框。入口为侧边栏同款「行悬停浮现」的紧凑图标钮：平时整组隐藏（`display:none`），悬停所在行 / 键盘聚焦按钮时浮现（`@media (hover: hover)` + `:focus-within`），触屏（`hover: none`）恒显；按钮 24px 命中区 + 14px @ 字形，静置 tertiary / 悬停 primary，配色走宿主 alias token（`--dsw-alias-label-*`，缺失回退插件变量）。插入均经宿主 conversation.input 通道进光标处并聚焦；宿主链路缺失或输入框提交中拒插时退化为剪贴板复制并就地提示。对话文本中的两类记号经宿主 UserText 管线渲染为独立引用 chip——本插件注册 `db-mention` 识别规则（order 25 早于宿主文件/目录引用规则 30，同起点命中时低序胜出，`@db:` / `@col:` 不再被误认成指向不存在文件的文件引用）并按命名空间分流到 `db-table` / `db-column` 两个 `conversation.user.text.node` 渲染席位（chip 只展示，不挂点击行为）。段内空白与 `/` 以 URL 转义（%XX）保持单 token；旧宿主缺 `uiConversation` 服务时记号退化为普通文本，不影响插入。
- **`DatabaseManager` 工具说明新增表/字段引用解读约定**：`@db:` 与 `@col:` 记号的段位语义（3/4 段为表、4/5 段为列，database 传 "库.模式"）、「不是文件路径、不要用文件读取工具」与 %XX 解码要求，使对话收到引用后可直接用 query / preview / schema 实时读取该表或该列。

### 测试

- `tests/client/table-mention.spec.ts` 新增 31 条：记号编解码 round-trip（@db: 三段/四段、@col: 四段/五段、%XX 转义与非法序列）、`DB_MENTION_RULE` 识别契约（词法边界、from 偏移、尾标点、裸 `@db:`/`@col:` 与非 `@db:` token 不捕获、order 25 早于宿主文件规则的同起点胜出、@db:/@col: 混合文本分流）、chip 渲染（表名/表.列 + 原文 title、无点击行为）、`insertDbMention` 宿主链路（插入 "token + 空格" 并聚焦 / scope 不匹配与链路缺失 unsupported / 输入框拒插 busy 不聚焦 / 链路抛错降级）、BrowsePane 集成（mysql 两层与 PG 三层选中表后面包屑按钮插入正确表记号、结构页每字段行按钮插入正确列记号、未选中不渲染按钮）、apply() 注册契约（有 `uiConversation` 注册规则与两个 chip 席位且随 disposer 撤销、无则不注册）。

本版给数据预览加上对齐 Navicat「Filter & Sort」的字段筛选：逐字段条件 + 多字段 AND/OR 联合。

### 新增(数据浏览)

- **字段筛选（对齐 Navicat「Filter & Sort」，逐字段 + 多字段联合）**：数据预览新增按字段筛选——对每个字段分别设置条件后多字段联合生效，条件间支持 AND / OR（Navicat 构建器的行间连接语义）。操作符对齐 Navicat 构建器全集（PG 专属大小写变体并入 contains，MongoDB 专属 exists/字段类型不提供）：`=` `!=` `<` `<=` `>` `>=`、包含 / 不包含、开头为 / 开头不是、结尾为 / 结尾不是、为 NULL / 不为 NULL、为空字符串 / 不为空字符串、介于 / 不介于、在列表中 / 不在列表中（列表以英文逗号分隔）。窗格对齐 Navicat 构建器布局：工具条（添加条件 / 应用筛选 / 清除筛选）+ 条件行「复选框（启停，未勾选行不参与提交）+ 字段下拉 + 操作符下拉 + 值输入 + 行间 AND/OR 下拉 + 删除」，行间连接符逐行指定、混合 AND/OR 服务端按左结合括号求值（`(c1 AND c2) OR c3`，`logics` 参数逐行上报，缺省回退全局 `logic`）；分页条「筛选」按钮展开/收起窗格，列头漏斗对当前列快速添加包含条件（已生效列高亮）。筛选与内容搜索互斥提交（服务端两种谓词不叠加），筛选态下分页与「匹配 N 行」计数走同一谓词；切表自动复位筛选。
  - 服务端：`GET /api/preview` 新增 `filters`（JSON 数组）与 `logic`（`and`/`or`，缺省 and）参数，走新增服务方法 `previewFilters`，审计语句携带 `FILTER` 与条件摘要；适配器契约新增可选 `filterRows`，`countRows` 扩展筛选计数参数；SQL 系谓词由 `lib/adapters/sql-shared/filters.ts` 统一构造（mysql/sqlite/mssql 裸列或 CAST 文本 LIKE、PG `::text ILIKE`、Oracle/达梦 `UPPER(TO_CHAR(col))`，值一律绑定参数、列名过标识符校验 + 方言转义），MongoDB 构造 `$and`/`$or` 文档（`$regex` 转义，锚点在转义后拼接）；Redis 为 KV 型无行级语义，筛选入口与搜索框一样按连接类型隐藏（服务层对未实现适配器报 `INVALID_ARGUMENT`）。
  - 已知边界：MongoDB 比较类操作符按绑定字符串匹配（BSON 类型敏感），数值/日期列请用包含或同型字面值；SQL 系比较类依赖各库隐式类型转换（与 Navicat 手输值的语义一致）。

### 测试

- `tests/adapters-sql/filters.test.ts`（新增）：筛选条件解析边界（非数组/未知操作符/缺值/上限）、各方言 WHERE 与参数契约（mysql/pg/sqlite/mssql/oracle、AND/OR、in 列表去空白、通配符字面化）、sqlite 真机 filterRows/countRows 筛选语义（单字段、多字段 AND/OR 联合、between/in/is_null/is_empty、not 取反、通配符字面匹配、分页、适配器侧二次校验）。
- `tests/adapters-nosql-ent/mongodb.spec.ts`：`browseFilterDoc` 操作符形状契约（$regex 转义、锚点后拼、列表去空白、单条件不包 $and）与 `filterRows`/`countRows` mock 链路、非法条件二次校验。
- `tests/http/api.spec.ts`：`GET /api/preview filters=` 路由契约（未实现适配器报 INVALID_ARGUMENT、非法 JSON、空条件、未知操作符、filterRows/countRows 透传 filters+logic+limit+offset 与 total）。
- `tests/client/browse-filters.spec.ts`（新增）：筛选窗格结构（字段/操作符下拉、between 双值输入、is_null 无值输入）、表头漏斗入口与已生效列高亮、应用/清除/翻页请求契约（filters/logic/total 互斥提交）、Redis 能力面隐藏。
- `tests/tool/fixture.ts`：FakeAdapterOptions 新增 `filterRows` 注入口。

## 1.9.22

本版把数据浏览的三块补齐：目录树支持视图（Oracle / 达梦表 + 视图一次取全，MongoDB 视图结构页跳过索引）、目录树按当前账号的操作权限过滤，以及数据预览的分页快跳 / 总行数与 Navicat 式字段内容搜索。

### 新增(数据浏览)

- **数据浏览支持视图**：目录树在表之外同时列出视图，点开即可查看视图结构与预览视图数据（视图与表共用同一 describeTable / previewRows 路径）。此前 MySQL / PostgreSQL / GaussDB / SQLite / SQL Server 的视图已在树中（含 `· VIEW` 标注），本次补齐缺口：
  - **Oracle / 达梦**：`listTables` 由只查 `all_tables` / `ALL_TABLES` 改为表 + 视图一次取全（UNION ALL 派生表统一排序与 500 行截断），视图标 `VIEW` 类型并带注释（`all_tab_comments` / `ALL_TAB_COMMENTS` 同源）；`listDatabases` 的 schema 清单改为 `all_tables` ∪ `all_views`，只有视图没有表的 schema 此前整层不可见。
  - **MongoDB**：`describeTable` 对视图跳过 `listIndexes`（视图无索引，此前点开视图结构页整体报 CommandNotSupportedOnView 错误），字段抽样推断照常。

- **目录树按操作权限过滤**：数据预览（目录树）只列出当前数据库账号实际可读的对象——对模式有操作权限（含仅查看/只读权限）才可见，无权限的直接隐藏：
  - **PostgreSQL / GaussDB**：库名清单按 CONNECT 权限过滤（`has_database_privilege`）；schema 清单要求对模式有 USAGE 且其中至少一张关系（表/视图/物化视图/分区表/外部表）可 SELECT（`has_table_privilege`）。
  - **SQL Server**：库名清单按 `HAS_DBACCESS` 过滤；schema 清单要求 schema 级 SELECT 授权或其中至少一张表/视图可对象级 SELECT；表/视图清单只列出可 SELECT 的对象（列级授权不含在内，与不可预览即隐藏的原则一致）。
  - MySQL / Oracle / 达梦 / MongoDB / Redis / SQLite 的服务端清单已按各自模型天然收敛到可读范围，不改动。

- **分页快跳与总行数**：数据预览分页条新增「首页 / 末页」直达按钮与页码输入快跳（回车提交，越界钳制到 [1, 总页数]），并展示表格总行数。总行数走服务端新增的 `countRows` 适配器方法（`SELECT COUNT(*)` / `countDocuments`），仅在打开表或变更搜索时请求一次，翻页沿用已存值不再重复计数；计数失败不拖垮预览主路径（退化为无总页数模式，仅保留上一页/下一页）。
- **字段内容搜索（Navicat 式跨列包含匹配）**：数据预览分页条新增搜索框，关键字对表格全部列做大小写不敏感包含匹配：SQL 系走 `LIKE`/`ILIKE` + 显式 `ESCAPE '#'`（`%`/`_`/`#` 字面化，关键字本体一律绑定参数），列名清单由 `SELECT * … LIMIT 0` / `WHERE 1=0` 的元数据一次往返取得；Oracle/达梦用 `UPPER(TO_CHAR(col)) LIKE` 统一转文本；MongoDB 抽样字段集逐字段 `$regex`（非字符串值天然不匹配）；搜索态下分页与「匹配 N 行」计数走同一谓词。Redis 为 KV 型无行级语义，搜索框与总页数按连接类型隐藏（服务层同样对未实现的适配器报 `INVALID_ARGUMENT` 防御）。
- **`GET /api/preview` 契约扩展**：新增 `search` 参数（有值走内容搜索路径，新增服务方法 `previewSearch`，审计语句携带 `SEARCH` 与关键字）与 `total=1` 参数（响应附带 `total` 全量行数）；`QueryResult` 契约新增可选 `total` 字段。

### 测试

- `tests/adapters-nosql-ent/oracle-dmdb.spec.ts`：Oracle / 达梦 `listTables`、`listDatabases` 契约改为表 + 视图取全断言（SQL 含 `all_views` / `ALL_VIEWS`、视图行类型 `VIEW`、UNION 双分支绑定 owner 两次）。
- `tests/adapters-nosql-ent/mongodb.spec.ts` 新增 2 条：视图 describeTable 不调 `indexes`、集合 describeTable 索引注入行为不变。
- `tests/adapters-sql/pg-like.test.ts`：`listDatabases` 增加 CONNECT 权限谓词契约，`listSchemas` 增加 USAGE + 任一关系可 SELECT 谓词契约。
- `tests/adapters-sql/sqlserver-offline.test.ts`：`listDatabases` 增加 `HAS_DBACCESS` 契约，`listSchemas` 增加 schema 级/对象级 SELECT 权限谓词契约，`listTables` 增加对象级 SELECT 过滤断言。
- `tests/e2e-mock/sqlserver.spec.ts`：Fake 按分支判别顺序适配（`listSchemas` SQL 现含 `sys.objects` 权限子查询，先判 schema 级权限谓词再判 `sys.objects`）。

## 1.9.21
