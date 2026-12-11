/**
 * SQL Server NTLM 前端透传测试（离线；浅渲染 ConnDialog）。
 *
 * NTLM（auth=ntlm / domain）是分字段 API 级配置，连接弹窗没有专属输入框——与 ssl 同类的
 * 「无输入、纯透传」键。但保存是 rec.fields 整体替换：编辑重发 fields 时若不带出这两个键，
 * NTLM 连接会被静默降级回 SQL 登录（下次连接 18456，配置丢了却看不出）。本测试锁住
 * 「编辑回填 + 提交带出 + 缺省不发键」三件套。手法沿用 tests/client/sqlserver-tls-form.spec.ts。
 */
import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

type El = { type: any; props: any; children: any[] };

/* ---------- stub React ---------- */

const reactStub = (() => {
	const slots = new Map<string, any>();
	let hookIdx = 0;
	let effects: { i: number; fn: () => any }[] = [];
	function regEffect(fn: any, deps?: any[]) {
		const i = hookIdx++;
		const dk = 'd' + i;
		const prev = slots.get(dk);
		if (deps && prev && Array.isArray(prev) && prev.length === deps.length && prev.every((d, k) => d === deps[k])) return;
		slots.set(dk, deps ? deps.slice() : null);
		effects.push({ i, fn });
	}
	const R: any = {
		createElement(type: any, props: any, ...kids: any[]) {
			return { type, props: props || {}, children: kids };
		},
		useState(init: any) {
			const i = hookIdx++;
			const key = 's' + i;
			if (!slots.has(key)) slots.set(key, typeof init === 'function' ? init() : init);
			return [slots.get(key), (v: any) => slots.set(key, typeof v === 'function' ? v(slots.get(key)) : v)];
		},
		useRef(init: any) {
			const i = hookIdx++;
			const key = 'r' + i;
			if (!slots.has(key)) slots.set(key, { current: init });
			return slots.get(key);
		},
		useCallback(fn: any) {
			const i = hookIdx++;
			const key = 'cb' + i;
			if (!slots.has(key)) slots.set(key, fn);
			return slots.get(key);
		},
		useMemo(fn: any) {
			return fn();
		},
		useEffect: regEffect,
		useLayoutEffect: regEffect,
	};
	return {
		React: R,
		render(comp: (props: any) => any, props: any): El {
			hookIdx = 0;
			return comp(props);
		},
		flush() {
			const list = effects;
			effects = [];
			for (const e of list) e.fn();
		},
		reset() {
			slots.clear();
			effects = [];
			hookIdx = 0;
		},
	};
})();

function collect(node: any, out: El[] = []): El[] {
	if (Array.isArray(node)) { node.forEach((x) => collect(x, out)); return out; }
	if (!node || typeof node !== 'object' || !node.type) return out;
	out.push(node);
	const kids = Array.isArray(node.children) ? node.children : [node.children];
	for (const k of kids) {
		if (Array.isArray(k)) k.forEach((x) => collect(x, out));
		else collect(k, out);
	}
	return out;
}
function flatText(n: any): string {
	if (n === null || n === undefined || n === false || n === true) return '';
	if (Array.isArray(n)) return n.map(flatText).join('');
	if (typeof n !== 'object') return String(n);
	const kids = Array.isArray(n.children) ? n.children : [n.children];
	return kids.map(flatText).join('');
}

/* ---------- 装载 client.js ---------- */

let T: any;      // __testables
let probe: any;  // 源码注入探针：t()
const fetchCalls: { url: string; body: any }[] = [];
function stubFetch(url: string, init?: any) {
	const body = init && init.body ? JSON.parse(init.body) : {};
	fetchCalls.push({ url, body });
	return Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify({ ok: true, data: [] })) });
}

beforeAll(() => {
	const fakeWindow: any = { __ModuleLoader__: { load(def: any) { fakeWindow.__DEF__ = def; } } };
	const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../client/client.js'), 'utf8');
	const marker = 'exports.__testables = {';
	if (!src.includes(marker)) throw new Error('client.js 结构变更：未找到 __testables 导出点');
	const patched = src.replace(marker, 'exports.__probe = { t };\n\t\t' + marker);
	new Function('window', 'console', 'fetch', patched)(fakeWindow, console, stubFetch);
	const mod = fakeWindow.__DEF__.factory((name: string) => {
		if (name === 'react') return reactStub.React;
		if (name === '../vendor/codemirror-sql.cjs') return { createConsoleEditor: () => ({ destroy: () => {}, setSchema: () => {}, view: {} }) };
		throw new Error('未预期的依赖: ' + name);
	});
	T = mod.__testables;
	probe = mod.__probe;
});

/** 底部操作条的「测试连接」按钮（测试进行中文案会变，两种都识别） */
function testButton(tree: El): El | undefined {
	return collect(tree).find((n) => n.type === 'button' && (flatText(n) === probe.t('testConnection') || flatText(n) === probe.t('testing')));
}

/** 通过点击底部「测试连接」按钮触发 testDraft → draftBody → fetch，从请求体反查提交内容 */
async function submittedOf(initial: any): Promise<any> {
	reactStub.reset();
	fetchCalls.length = 0;
	const tree = reactStub.render(T.ConnDialog, {
		initial,
		busy: false,
		onSubmit: () => {},
		onCancel: () => {},
	});
	const btn = testButton(tree);
	if (!btn) throw new Error('未找到「测试连接」按钮');
	await btn.props.onClick();
	const call = fetchCalls.find((c) => String(c.url).includes('test-draft'));
	if (!call) throw new Error('未发出 test-draft 请求');
	return call.body;
}

describe('SQL Server NTLM 透传：无输入框的 auth/domain 在编辑往返中不得丢失', () => {
	it('buildEditForm 回填已存 auth/domain；缺省回落 sql/空串', () => {
		const ntlm = T.buildEditForm({ id: 'c1', kind: 'sqlserver', mode: 'fields', auth: 'ntlm', domain: 'LOGX' });
		expect(ntlm.auth).toBe('ntlm');
		expect(ntlm.domain).toBe('LOGX');
		const plain = T.buildEditForm({ id: 'c2', kind: 'sqlserver', mode: 'fields' });
		expect(plain.auth).toBe('sql');
		expect(plain.domain).toBe('');
	});

	it('编辑回填后提交：auth=ntlm + domain 原样带出（fields 整体替换，漏发即静默降级）', async () => {
		const initial = T.buildEditForm({
			id: 'c1', kind: 'sqlserver', mode: 'fields',
			host: 'srv-mssql-dev\\SQL2019', user: 'LOGX\\aleksandr', auth: 'ntlm', domain: 'LOGX',
		});
		const body = await submittedOf(initial);
		expect(body.fields.auth).toBe('ntlm');
		expect(body.fields.domain).toBe('LOGX');
	});

	it('SQL 登录（缺省）不发 auth/domain 键（与「留空=沿用默认」同口径）', async () => {
		const body = await submittedOf({ ...T.EMPTY_FORM, kind: 'sqlserver', mode: 'fields', host: 'h', user: 'sa' });
		expect('auth' in body.fields).toBe(false);
		expect('domain' in body.fields).toBe(false);
	});
});
