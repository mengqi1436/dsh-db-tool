/**
 * dsh-db-tool MCP server 冒烟测试（无真库依赖，可独立复跑）：
 *
 *   node scripts/smoke-mcp.mjs
 *
 * spawn dist-mcp/server.mjs，以换行分隔 JSON-RPC 走完整握手并断言：
 *   initialize → tools/list（含 DatabaseManager 与 DbToolApi）→ tools/call list_connections
 *   （响应可解析、无异常）→ tools/call DbToolApi GET version（HTTP 面白名单桥打通）→
 *   tools/call DbToolApi POST /api/query 返回 FORBIDDEN_PATH（白名单拒绝生效，不触达业务路由）→
 *   tools/call DbToolApi POST /api/connections/export 返回 FORBIDDEN_PATH（连接导出不导向模型）。
 * 全过 exit 0；任一步失败打印原因 exit 1。数据目录走临时 DSH_DB_TOOL_DIR（主仓库 store 认
 * 该变量，lib/store/index.ts），VITEST=true 让传输日志同样收进临时目录。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER_PATH = fileURLToPath(new URL('../dist-mcp/server.mjs', import.meta.url));
const REQUEST_TIMEOUT_MS = 15_000;
const HARD_TIMEOUT_MS = 30_000;

if (!existsSync(SERVER_PATH)) {
  console.error(`[smoke] 构建产物缺失: ${SERVER_PATH}`);
  console.error('[smoke] 请先构建（npm run build:mcp）再重跑本脚本。');
  process.exit(1);
}

/* 临时项目 cwd 与数据根（跑完清理，不污染系统 temp 与用户文档目录） */
const tempDirs = [mkdtempSync(path.join(tmpdir(), 'dsh-db-tool-smoke-proj-')), mkdtempSync(path.join(tmpdir(), 'dsh-db-tool-smoke-home-'))];
function cleanup() {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
}
process.on('exit', cleanup);

/* ---------- 最小换行分隔 JSON-RPC 客户端 ---------- */

const child = spawn(process.execPath, [SERVER_PATH], {
  cwd: tempDirs[0],
  // DSH_DB_TOOL_DIR 隔离数据根；DSH_HOME 一并指向临时目录，隔离旧位置迁移链
  // （store 的 migrateLegacyDir 会把 $DSH_HOME/db-tool 的数据拷进数据根）
  env: { ...process.env, DSH_DB_TOOL_DIR: tempDirs[1], DSH_HOME: tempDirs[1], VITEST: 'true' },
  stdio: ['pipe', 'pipe', 'pipe'],
  windowsHide: true,
});

const stderrChunks = [];
child.stderr.on('data', (chunk) => stderrChunks.push(chunk));

let outBuf = '';
const pending = new Map(); // id → { resolve, reject }
let nextId = 1;

child.stdout.on('data', (chunk) => {
  outBuf += chunk.toString('utf8');
  let idx;
  while ((idx = outBuf.indexOf('\n')) !== -1) {
    const line = outBuf.slice(0, idx).replace(/\r$/, '');
    outBuf = outBuf.slice(idx + 1);
    if (line.trim() === '') continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch (e) {
      fail(`stdout 出现非 JSON 行: ${line.slice(0, 200)}（${e.message}）`);
      return;
    }
    if (msg.id !== undefined && msg.id !== null && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error !== undefined) reject(new Error(`JSON-RPC error: ${JSON.stringify(msg.error)}`));
      else resolve(msg.result);
    }
    // 通知（无 id）忽略
  }
});

function request(method, params) {
  const id = nextId++;
  const payload = `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => {
        pending.delete(id);
        reject(new Error(`请求 ${method} 超时（${REQUEST_TIMEOUT_MS}ms）无响应`));
      },
      REQUEST_TIMEOUT_MS,
    );
    pending.set(id, {
      resolve: (r) => {
        clearTimeout(timer);
        resolve(r);
      },
      reject: (e) => {
        clearTimeout(timer);
        reject(e);
      },
    });
    child.stdin.write(payload, (err) => {
      if (err) {
        clearTimeout(timer);
        pending.delete(id);
        reject(new Error(`写入 ${method} 失败: ${err.message}`));
      }
    });
  });
}

function notify(method, params) {
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

const steps = [];
function pass(message) {
  steps.push(message);
  console.log(`[smoke] ✓ ${message}`);
}

let done = false;
function fail(message) {
  if (done) return;
  done = true;
  console.error(`[smoke] ✗ ${message}`);
  const stderr = stderrChunks.join('');
  if (stderr.trim() !== '') {
    console.error('[smoke] --- server stderr（尾部 20 行）---');
    console.error(stderr.trimEnd().split('\n').slice(-20).join('\n'));
  }
  child.kill();
  process.exit(1);
}

const hardTimer = setTimeout(() => fail(`整体超时（${HARD_TIMEOUT_MS}ms）`), HARD_TIMEOUT_MS);

child.on('error', (e) => fail(`无法启动 server 进程: ${e.message}`));
child.on('exit', (code) => fail(`server 进程提前退出（code=${code}）`));

try {
  /* 1. initialize + initialized 通知 */
  const initResult = await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'dsh-db-tool-smoke', version: '0.0.0' },
  });
  assert(initResult && initResult.serverInfo && initResult.serverInfo.name === 'dsh-db-tool', `initialize 响应异常: ${JSON.stringify(initResult)}`);
  pass(`initialize（server: ${initResult.serverInfo.name} ${initResult.serverInfo.version ?? ''}）`);
  notify('notifications/initialized', {});

  /* 2. tools/list 断言含 DatabaseManager 与 DbToolApi（HTTP 面白名单桥） */
  const toolsResult = await request('tools/list', {});
  const tools = toolsResult?.tools ?? [];
  const toolNames = tools.map((t) => t.name);
  assert(toolNames.includes('DatabaseManager'), `tools/list 缺少 DatabaseManager，实际: ${JSON.stringify(toolNames)}`);
  const dbToolApi = tools.find((t) => t.name === 'DbToolApi');
  assert(dbToolApi, `tools/list 缺少 DbToolApi，实际: ${JSON.stringify(toolNames)}`);
  assert(String(dbToolApi?.description ?? '').includes('FORBIDDEN_PATH'), 'DbToolApi 描述应说明白名单拒绝语义');
  pass('tools/list 含 DatabaseManager 与 DbToolApi');

  /* 3. tools/call list_connections：响应可解析、无异常 */
  const callResult = await request('tools/call', {
    name: 'DatabaseManager',
    arguments: { action: 'list_connections' },
  });
  assert(!callResult.isError, `list_connections 返回 isError: ${JSON.stringify(callResult)}`);
  const text = callResult?.content?.find((c) => c.type === 'text')?.text;
  assert(typeof text === 'string' && text.length > 0, `list_connections 无文本内容: ${JSON.stringify(callResult)}`);
  const parsed = JSON.parse(text);
  assert(Array.isArray(parsed), `list_connections 文本不是 JSON 数组: ${text.slice(0, 200)}`);
  pass(`tools/call list_connections（${parsed.length} 个连接，文本可 JSON 解析）`);

  /* 3.5 tools/call DbToolApi GET /api/version：HTTP 面白名单桥打通，返回可解析 JSON（该端点无副作用） */
  const versionResult = await request('tools/call', {
    name: 'DbToolApi',
    arguments: { path: 'version', method: 'GET' },
  });
  const versionText = versionResult?.content?.find((c) => c.type === 'text')?.text;
  assert(typeof versionText === 'string' && versionText.length > 0, `DbToolApi version 无文本内容: ${JSON.stringify(versionResult)}`);
  const versionJson = JSON.parse(versionText);
  assert(versionJson && versionJson.ok === true && typeof versionJson.data?.version === 'string', `DbToolApi version 响应异常: ${versionText.slice(0, 200)}`);
  pass(`tools/call DbToolApi version（HTTP 面白名单桥打通，version=${versionJson.data.version}）`);

  /* 4. tools/call DbToolApi POST /api/query：白名单拒绝生效（isError + FORBIDDEN_PATH） */
  const deniedResult = await request('tools/call', {
    name: 'DbToolApi',
    arguments: { path: '/api/query', method: 'POST', body: { connId: 'x', sql: 'SELECT 1' } },
  });
  assert(deniedResult.isError === true, `FORBIDDEN_PATH 用例应 isError:true: ${JSON.stringify(deniedResult)}`);
  const deniedText = deniedResult?.content?.find((c) => c.type === 'text')?.text;
  assert(typeof deniedText === 'string' && deniedText.includes('FORBIDDEN_PATH'), `白名单拒绝响应缺 FORBIDDEN_PATH: ${String(deniedText).slice(0, 200)}`);
  pass('tools/call DbToolApi POST /api/query → FORBIDDEN_PATH（白名单拒绝生效）');

  /* 4.5 tools/call DbToolApi POST /api/connections/export：连接导出属库内机密交付路径，
   * 只在 DSH 面板人工操作——白名单收窄后同样返回 FORBIDDEN_PATH（isError + FORBIDDEN_PATH） */
  const exportDenied = await request('tools/call', {
    name: 'DbToolApi',
    arguments: { path: '/api/connections/export', method: 'POST', body: { passphrase: 'p@ssw0rd1' } },
  });
  assert(exportDenied.isError === true, `连接导出 FORBIDDEN_PATH 用例应 isError:true: ${JSON.stringify(exportDenied)}`);
  const exportDeniedText = exportDenied?.content?.find((c) => c.type === 'text')?.text;
  assert(typeof exportDeniedText === 'string' && exportDeniedText.includes('FORBIDDEN_PATH'), `连接导出拒绝响应缺 FORBIDDEN_PATH: ${String(exportDeniedText).slice(0, 200)}`);
  pass('tools/call DbToolApi POST /api/connections/export → FORBIDDEN_PATH（连接导出不导向模型）');

  clearTimeout(hardTimer);
  child.removeAllListeners('exit');
  child.kill();
  await new Promise((resolve) => {
    child.on('close', resolve);
    setTimeout(resolve, 3000).unref?.(); // Windows kill 兜底
  });
  console.log(`[smoke] 全部 ${steps.length} 步通过`);
  process.exit(0);
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}
