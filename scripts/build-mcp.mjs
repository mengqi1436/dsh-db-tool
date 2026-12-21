#!/usr/bin/env node
/**
 * dsh-db-tool ZCode 形态一键构建 → dist-mcp/（运行时零 node_modules 依赖、无 vendor 分片）。
 * 结构 port 自 zd-db-tool 0.2.1 的 scripts/build.mjs；与 npm run build（DSH 面）完全隔离——
 * 本脚本只写 dist-mcp/，绝不碰 dist/。
 *
 * 产物：
 *   dist-mcp/server.mjs         MCP server 单文件 ESM bundle（依赖全量内联，node: 内置保持 external）
 *   dist-mcp/script/worker.cjs  script 沙箱 fork 目标（与 dist/script/worker.cjs 同源于 lib/script/worker.cjs；
 *                               bundle 后 runner.ts 的 import.meta.url 指向 server.mjs，WORKER_PATH
 *                               改写为相对解析 script/worker.cjs）
 *   dist-mcp/loader-check.js    驱动加载自检：node 运行 exit 0 = 通过
 *
 * 驱动降级：逐个驱动试 bundle，失败的标记 external（裸 import 保留），运行时由
 * lib/adapters/index.ts 的 driverMissingError 安装指引机制接管。原 DSH 项目 vendor
 * 分片是绕宿主 require.resolve bug 的 workaround，ZCode 版不做分片。
 *
 * 用法：node scripts/build-mcp.mjs [entry]（entry 默认 mcp/index.ts，自测时可传 stub 路径）。
 */
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, '..');
const distDir = path.join(root, 'dist-mcp');
const tmpDir = path.join(root, '.tmp-build-check-mcp');

/** kind → 提供驱动的包名；better-sqlite3 是 optionalDependency，未安装即走降级（node:sqlite 兜底） */
const DRIVER_KINDS = [
  ['mysql', 'mysql2'],
  ['postgresql', 'pg'],
  ['gaussdb', 'gaussdb-node'],
  ['sqlite', 'better-sqlite3'],
  ['redis', 'redis'],
  ['mongodb', 'mongodb'],
  ['oracle', 'oracledb'],
  ['dmdb', 'dmdb'],
  ['sqlserver', 'mssql'],
];

/** 永不内联：mssql 的 Windows 集成认证独立入口（结论同 scripts/build-sqlserver.mjs） */
const ALWAYS_EXTERNAL = ['msnodesqlv8'];

/**
 * bundle 内联改写表。lib 源码中经 createRequire(import.meta.url) 的运行时加载不被 esbuild
 * 追踪，bundle 后 import.meta.url 指向 dist-mcp/server.mjs，裸名 require 与 vendor 相对路径
 * 全部失效——在 onLoad 层把这几处改写为对 bundle 内模块的引用（磁盘源文件不动）。
 * from 精确匹配源码行，匹配不到直接报错（源码重构时第一时间暴露，不静默漂移）。
 * 锚点与 lib 当前源码逐行核实；重构相关文件时须同步此处。
 */
const REWRITES = [
  {
    file: 'lib/adapters/postgresql/index.ts',
    inject: "import pgDriver from 'pg';\n",
    from: 'const require = createRequire(import.meta.url);',
    to: 'const require = () => pgDriver;',
  },
  {
    file: 'lib/adapters/gaussdb/index.ts',
    inject: "import gaussdbDriver from 'gaussdb-node';\n",
    from: 'const require = createRequire(import.meta.url);',
    to: 'const require = () => gaussdbDriver;',
  },
  {
    // ZCode 版不做 vendor 分片：vendor 相对加载改为直接引用 bundle 内 mongodb
    file: 'lib/adapters/mongodb/index.ts',
    inject:
      "import * as mongoVendorNs from 'mongodb';\n" +
      'const mongoVendor = (mongoVendorNs as { default?: unknown }).default ?? mongoVendorNs;\n',
    from: "vendorCache = createRequire(import.meta.url)('../../../vendor/mongodb-driver.cjs') as MongoModule;",
    to: 'vendorCache = mongoVendor as MongoModule;',
  },
  {
    file: 'lib/adapters/sqlserver/index.ts',
    inject:
      "import * as sqlVendorNs from 'mssql';\n" +
      'const sqlVendor = (sqlVendorNs as { default?: unknown }).default ?? sqlVendorNs;\n',
    from: "vendorCache = createRequire(import.meta.url)('../../../vendor/sqlserver-driver.cjs') as SqlDriver;",
    to: 'vendorCache = sqlVendor as SqlDriver;',
  },
  {
    // bundle 后 import.meta.url = dist-mcp/server.mjs，worker 相对结构即 dist-mcp/script/
    file: 'lib/script/runner.ts',
    inject: '',
    from: "const WORKER_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'worker.cjs');",
    to: "const WORKER_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'script', 'worker.cjs');",
  },
  {
    // bundle 后 here = dist-mcp/，包根 package.json 在上一级（源码形态仍是上溯两级）；
    // 插件安装 = 目录复制且保留 package.json（zd-db-tool 缓存已实证），故 bundle 形态可读到版本号
    file: 'lib/http/version.ts',
    inject: '',
    from: "const pkg = path.resolve(here, '../../package.json');",
    to: "const pkg = path.resolve(here, '../package.json');",
  },
];

const rewritePlugin = {
  name: 'dshmcp-inline-rewrites',
  setup(pb) {
    pb.onLoad({ filter: /\.(ts|mts)$/ }, (args) => {
      const rel = args.path.slice(root.length + 1).replaceAll('\\', '/');
      const rule = REWRITES.find((r) => r.file === rel);
      if (!rule) return undefined;
      let contents = readFileSync(args.path, 'utf8');
      if (!contents.includes(rule.from)) {
        throw new Error(`[build:mcp] 改写锚点失配（lib 源码已重构？需同步 scripts/build-mcp.mjs REWRITES）：${rule.file} 找不到 ${JSON.stringify(rule.from)}`);
      }
      contents = contents.replace(rule.from, rule.to);
      if (rule.inject) contents = rule.inject + contents;
      return { contents, loader: 'ts' };
    });
  },
};

/** 逐驱动试 bundle：解析/打包失败的包名进降级集合（external 保留，运行时报安装指引） */
async function probeDrivers() {
  mkdirSync(tmpDir, { recursive: true });
  const degraded = [];
  for (const [kind, pkg] of DRIVER_KINDS) {
    const probe = path.join(tmpDir, `probe-${kind}.mjs`);
    writeFileSync(probe, `import '${pkg}';\n`);
    try {
      await build({
        entryPoints: [probe],
        outfile: path.join(tmpDir, `probe-${kind}.out.mjs`),
        bundle: true,
        platform: 'node',
        format: 'esm',
        target: 'node22',
        external: ALWAYS_EXTERNAL,
        write: false,
        legalComments: 'none',
        logLevel: 'silent',
      });
      console.log(`[build:mcp] 驱动 ${kind}（${pkg}）：内联`);
    } catch {
      degraded.push(pkg);
      console.warn(`[build:mcp] 驱动 ${kind}（${pkg}）：bundle 失败 → 降级 external（运行时走 driverMissingError 安装指引）`);
    }
  }
  return degraded;
}

const bundleOpts = (entry, outfile, external) => ({
  entryPoints: [path.resolve(root, entry)],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external,
  // CJS 依赖（mysql2/pg/redis…）内部的惰性 require(node 内置) 无法静态化为 ESM import，
  // esbuild 生成 __require stub；注入真 require 后 stub 的 typeof 探测命中，正常解析。
  // createRequire 用唯一别名：banner 不参与 esbuild 的模块级 import 去重，oracledb v26+
  // 内部模块自带 import { createRequire }，裸名会在输出里重复声明（SyntaxError）。
  banner: { js: "import { createRequire as __bundleCreateRequire } from 'node:module'; const require = __bundleCreateRequire(import.meta.url);" },
  legalComments: 'none',
  sourcemap: false,
  minify: false,
  logLevel: 'warning',
  plugins: [rewritePlugin],
});

async function main() {
  const entry = process.argv[2] ?? 'mcp/index.ts';
  const entryAbs = path.resolve(root, entry);
  if (!existsSync(entryAbs)) {
    console.error(`[build:mcp] 入口不存在：${entry}`);
    process.exit(1);
  }

  // 只清 dist-mcp/，绝不碰 dist/（DSH 发布面由 npm run build 管理，两套构建互不覆盖）
  rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  const degraded = await probeDrivers();
  const external = [...ALWAYS_EXTERNAL, ...degraded];

  await build(bundleOpts(entry, path.join(distDir, 'server.mjs'), external));
  console.log(`[build:mcp] dist-mcp/server.mjs（${(statSync(path.join(distDir, 'server.mjs')).size / 1024 / 1024).toFixed(2)} MB）`);

  // 驱动加载自检：与 server.mjs 同一套 external 与改写规则，node 运行 exit 0 = 通过
  const knownDegraded = new Set(degraded);
  const checks = DRIVER_KINDS.map(([kind]) => `  ['${kind}', () => import('../lib/adapters/${kind}/index.js')],`).join('\n');
  const checkEntry = path.join(tmpDir, 'loader-check.entry.mjs');
  writeFileSync(
    checkEntry,
    `// 由 scripts/build-mcp.mjs 生成：动态 import 各适配器 factory 所在模块后退出。已知降级驱动失败视为预期。
const KNOWN_DEGRADED = new Set(${JSON.stringify([...knownDegraded])});
const CHECKS = [
${checks}
];
const failures = [];
for (const [kind, load] of CHECKS) {
  try {
    await load();
    console.log('[loader-check] ' + kind + ': ok');
  } catch (e) {
    if (KNOWN_DEGRADED.has(kind)) {
      console.log('[loader-check] ' + kind + ': degraded（external，预期内）');
      continue;
    }
    failures.push(kind + ': ' + ((e && e.message) || e));
  }
}
if (failures.length) {
  console.error('[loader-check] 适配器模块加载失败：\\n' + failures.join('\\n'));
  process.exit(1);
}
console.log('[loader-check] 全部适配器模块可加载');
process.exit(0);
`,
  );
  await build(bundleOpts(checkEntry, path.join(distDir, 'loader-check.js'), external));

  mkdirSync(path.join(distDir, 'script'), { recursive: true });
  cpSync(path.join(root, 'lib', 'script', 'worker.cjs'), path.join(distDir, 'script', 'worker.cjs'));
  console.log('[build:mcp] dist-mcp/script/worker.cjs');

  // manifest 核对（只读，不改 manifest）。失配 exitCode 1（防版本漂移与产物路径漂移）：
  // args 前几项是 ZCode 宿主启动参数，产物路径固定在末项，故只核对末项而非整组相等；
  // plugin.json 的 version 必须与 package.json 三处版本号之首一致（发版三处同步见 AGENTS.md）
  const manifest = JSON.parse(readFileSync(path.join(root, '.zcode-plugin', 'plugin.json'), 'utf8'));
  const pkgJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const args = manifest.mcpServers?.['dsh-db-tool']?.args ?? [];
  const expected = '${ZCODE_PLUGIN_ROOT}/dist-mcp/server.mjs';
  let manifestOk = true;
  if (args[args.length - 1] === expected) {
    console.log('[build:mcp] plugin.json mcpServers.dsh-db-tool.args 末项与产物路径一致');
  } else {
    manifestOk = false;
    console.error(`[build:mcp] ✗ plugin.json mcpServers.dsh-db-tool.args = ${JSON.stringify(args)}，末项与产物路径 ${JSON.stringify(expected)} 不一致`);
  }
  if (manifest.version === pkgJson.version) {
    console.log(`[build:mcp] plugin.json version 与 package.json version 一致（${pkgJson.version}）`);
  } else {
    manifestOk = false;
    console.error(`[build:mcp] ✗ plugin.json version（${manifest.version}）与 package.json version（${pkgJson.version}）不一致`);
  }

  // 实跑自检
  const { spawnSync } = await import('node:child_process');
  const run = spawnSync(process.execPath, [path.join(distDir, 'loader-check.js')], { cwd: root, encoding: 'utf8' });
  console.log(run.stdout.trim());
  if (run.status !== 0) {
    console.error(run.stderr.trim());
    console.error('[build:mcp] loader-check 未通过（exit ' + run.status + '）');
    process.exitCode = 1;
  } else {
    console.log('[build:mcp] loader-check 通过');
  }
  if (!manifestOk) process.exitCode = 1;
  if (degraded.length) console.warn('[build:mcp] ⚠ 降级驱动（external，运行时不可用直到安装）：' + degraded.join(', '));

  rmSync(tmpDir, { recursive: true, force: true });
}

// 既可执行也可被自测脚本 import（导出纯函数不触发构建）
const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) await main();
