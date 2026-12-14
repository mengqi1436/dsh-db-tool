/**
 * 「审计日志」面板的离线测试（stub React 浅渲染 + ref/ effect 驱动）。
 *
 * bug → 属性：真机 1.9.45 点击「审计日志」按钮"无反应"——卡片挂在连接列表末尾，
 * 连接较多时整卡落在面板折叠区下（实测 8 连接：卡片 732–913px，视口 774px 只露 42px，
 * scrollTop 不动）。属性：展开审计后，必须对审计卡元素调用 scrollIntoView({block:'nearest'})
 * 滚入可视区；数据到达（矮卡长成表格高卡）后要再次滚动；收起后不再滚动。
 * 几何属性（卡片是否真入可视区）由真机 harness 截图取证（PR Before/After），此处验证接线契约。
 */
import { describe, expect, it, beforeAll, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

type El = { type: any; props: any; children: any[] };

/* ---------- stub React（与 conn-cards.spec.ts 同款最小实现，另暴露 effect 驱动与 ref 挂载） ---------- */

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
		isValidElement(x: any) {
			return !!(x && typeof x === 'object' && x.type !== undefined);
		},
		useEffect: regEffect,
		useLayoutEffect: regEffect,
	};
	return {
		React: R,
		render(comp: (props: any) => any, props: any): El {
			slots.clear();
			effects = [];
			hookIdx = 0;
			return comp(props);
		},
		rerender(comp: (props: any) => any, props: any): El {
			effects = [];
			hookIdx = 0;
			return comp(props);
		},
		/** 真实 React 的挂载语义：把树里 ref 对象接到对应元素上（元素同时补上 scrollIntoView 探针） */
		attachRefs(tree: El, scrollCalls: any[]): void {
			const walk = (n: any) => {
				if (Array.isArray(n)) return n.forEach(walk);
				if (!n || typeof n !== 'object' || !n.type) return;
				const ref = n.props && n.props.ref;
				if (ref && typeof ref === 'object' && 'current' in ref) {
					ref.current = n;
					(n as any).scrollIntoView = (opts: any) => scrollCalls.push(opts);
				}
				const kids = Array.isArray(n.children) ? n.children : [n.children];
				for (const k of kids) walk(k);
			};
			walk(tree);
		},
		/** 跑掉本次渲染注册的 effect（真实 React 在 commit 后执行） */
		runEffects(): void {
			const list = effects.splice(0);
			for (const e of list) e.fn();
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
function buttons(tree: El): El[] {
	return collect(tree).filter((e) => e.type === 'button');
}
/** 微任务排空：fetch 桩的 promise 链全部落地 */
async function flushAsync(): Promise<void> {
	for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
}

/* ---------- fetch 桩 ---------- */

const fetchCalls: string[] = [];
const AUDIT_ROWS = [
	{ ts: '2026-12-14T02:00:00.000Z', connId: 'sqlite-local', action: 'query', statement: 'SELECT 1', ok: true },
	{ ts: '2026-12-14T02:05:00.000Z', connId: 'sqlite-local', action: 'execute', statement: 'DELETE FROM kv', ok: true, confirmed: true },
];
let auditResponder: (() => any) | null = null;
const stubbedFetch = (url: any) => {
	fetchCalls.push(String(url));
	if (String(url).includes('/api/audit')) {
		const body = auditResponder ? auditResponder() : { ok: true, data: AUDIT_ROWS };
		return Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify(body)) });
	}
	return Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify({ ok: true, data: [] })) });
};

/* ---------- 测试宿主装载 ---------- */

let src = '';
let T: any;

beforeAll(() => {
	const fakeWindow: any = {
		__ModuleLoader__: {
			load(def: any) {
				fakeWindow.__DEF__ = def;
			},
		},
	};
	src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../client/client.js'), 'utf8');
	new Function('window', 'console', 'fetch', src)(fakeWindow, console, stubbedFetch);
	const mod = fakeWindow.__DEF__.factory((name: string) => {
		if (name === 'react') return reactStub.React;
		if (name === '../vendor/codemirror-sql.cjs') return { createConsoleEditor: () => ({ destroy: () => {}, setSchema: () => {}, view: {} }) };
		throw new Error('未预期的依赖: ' + name);
	});
	T = mod.__testables;
	if (!T || typeof T.ManageView !== 'function') {
		throw new Error('client.js 未导出 __testables.ManageView');
	}
});

afterEach(() => {
	auditResponder = null;
	fetchCalls.length = 0;
});

/* ---------- ManageView 装载工具 ---------- */

const conns = [
	{ id: 'c-my', name: '订单 MySQL', kind: 'mysql', host: '10.0.0.9', port: 3306, mode: 'fields' },
	{ id: 'c-rd', name: '缓存 Redis', kind: 'redis', safeUrl: 'redis://10.0.0.10:6379', mode: 'url' },
];
function manageProps(over: any = {}) {
	return Object.assign({
		conns,
		grants: [],
		projectPath: 'E:/proj',
		busy: '',
		run: (_n: string, fn: () => Promise<void>) => fn(),
		reload: () => Promise.resolve(),
		onError: () => {},
		askConfirm: () => Promise.resolve(true),
	}, over);
}
function auditCardOf(tree: El): El | undefined {
	return collect(tree).find(
		(e) => e.type === 'div' && typeof e.props.className === 'string' && e.props.className.split(/\s+/).includes('dbt-card') && flatText(e).includes('操作审计'),
	);
}

/* ---------- 1. 点击展开：请求 + 卡片渲染 ---------- */

describe('1 点击「审计日志」：发起请求并展开审计卡', () => {
	it('点击后发起 /api/audit 请求（带 project 与 limit=50），渲染审计卡', async () => {
		const props = manageProps();
		fetchCalls.length = 0;
		const pane = reactStub.render(T.ManageView, props);
		const auditBtn = buttons(pane).find((b) => flatText(b) === '审计日志');
		expect(auditBtn, '审计日志按钮存在').toBeTruthy();
		expect(auditBtn!.props.onClick, '按钮挂了 onClick').toBeTruthy();

		auditBtn!.props.onClick();
		await flushAsync();
		const opened = reactStub.rerender(T.ManageView, props);
		expect(fetchCalls.some((u) => u.includes('/api/audit') && u.includes('project=') && u.includes('limit=50')), 'audit 请求带 project/limit').toBe(true);
		const card = auditCardOf(opened);
		expect(card, '审计卡已渲染').toBeTruthy();
		expect(flatText(card!)).toContain('操作审计（最近 50 条）');
	});

	it('数据到达后卡片渲染为审计表（时间/操作/连接/详情）', async () => {
		const props = manageProps();
		const pane = reactStub.render(T.ManageView, props);
		buttons(pane).find((b) => flatText(b) === '审计日志')!.props.onClick();
		await flushAsync();
		const opened = reactStub.rerender(T.ManageView, props);
		const card = auditCardOf(opened)!;
		const text = flatText(card);
		for (const head of ['时间', '操作', '连接', '详情']) expect(text).toContain(head);
		expect(text).toContain('SELECT 1');
		expect(text).toContain('DELETE FROM kv');
		expect(text).toContain('已确认');
	});
});

/* ---------- 2. bug 属性：展开后滚入可视区 ---------- */

describe('2 bug 属性：展开后审计卡滚入可视区（scrollIntoView 接线契约）', () => {
	it('展开时与数据到达时都对审计卡调用 scrollIntoView({block:"nearest"})；收起后不再调用', async () => {
		const scrollCalls: any[] = [];
		const props = manageProps();
		const pane = reactStub.render(T.ManageView, props);
		reactStub.attachRefs(pane, scrollCalls);

		buttons(pane).find((b) => flatText(b) === '审计日志')!.props.onClick();
		await flushAsync();
		// 展开态渲染：effect 触发第一次滚动（此时 audit 数据可能尚未到达，矮卡也要能滚到）
		let opened = reactStub.rerender(T.ManageView, props);
		reactStub.attachRefs(opened, scrollCalls);
		reactStub.runEffects();
		expect(scrollCalls.length).toBeGreaterThanOrEqual(1);
		expect(scrollCalls.at(-1)).toEqual({ block: 'nearest' });

		// 数据到达（矮卡长成高卡）：真实浏览器中 audit 数据到达触发第二次渲染 → 再次滚动。
		// stub 的 slot 即时生效模型下两次渲染合并为一次，无法分阶段驱动，故以源码契约断言：
		// effect 依赖必须包含 audit（缺了它就会出现真机 1.9.45 的 29px 半滚动——矮卡位置滚完、
		// 高卡仍露不出折叠区），几何属性由真机 harness Before/After 截图取证覆盖
		const card = auditCardOf(opened)!;
		expect(card.props.ref, '审计卡挂了 auditCardRef').toBeTruthy();
		expect(card.props.ref.current, 'ref 已接到审计卡元素').toBe(card);
		expect(src).toContain('}, [auditOpen, audit]);');

		// 收起：卡片消失，auditOpen=false 时 effect 早退，不再滚动
		const pane2 = opened;
		buttons(pane2).find((b) => flatText(b) === '审计日志')!.props.onClick();
		await flushAsync();
		const closed = reactStub.rerender(T.ManageView, props);
		reactStub.attachRefs(closed, scrollCalls);
		reactStub.runEffects();
		expect(auditCardOf(closed), '收起后审计卡消失').toBeUndefined();
		const callsAfterClose = scrollCalls.length;
		// 空转一轮（无状态变化的渲染）确认不新增滚动调用
		reactStub.rerender(T.ManageView, props);
		reactStub.runEffects();
		expect(scrollCalls.length).toBe(callsAfterClose);
	});

	it('请求失败：不抛出，错误走 onError 上报，卡片仍展开', async () => {
		const errors: string[] = [];
		auditResponder = () => ({ ok: false, error: 'boom' });
		const props = manageProps({ onError: (e: any) => errors.push(String(e && e.message)) });
		const pane = reactStub.render(T.ManageView, props);
		buttons(pane).find((b) => flatText(b) === '审计日志')!.props.onClick();
		await flushAsync();
		const opened = reactStub.rerender(T.ManageView, props);
		expect(errors).toEqual(['boom']);
		expect(auditCardOf(opened), '失败仍展开卡片').toBeTruthy();
	});
});
