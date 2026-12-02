/**
 * 数据浏览多表页签（Navicat 式多表并看）客户端测试：
 * stub React 浅渲染 BrowsePane（真实执行 effects，事件驱动状态流转），断言：
 *  1) 树内点表开页签、同表复用不重复开；页签条复用控制台页签样式（dbt-cm-tab*）；
 *  2) 切表再切回：筛选/页码/数据原样恢复且不重拉（未主动清除的筛选持续生效）；
 *  3) 新表加载仍复位筛选并首载（筛选只对当前表有语义）；翻页沿用当前页签筛选；
 *  4) 关闭页签丢弃快照（重开全新视图）；授权收窄：非授权连接页签整页关闭；
 *  5) 慢查询在途：请求按页签各记序号、响应按内容区归属落地（活页签进内容区、切走的并入快照）——
 *     切表/重点树行不再作废在途筛选请求（筛选按表独立生效的根因回归）；失败并入该表快照切回可见；
 *  6) 页签筛选徽标：各页签标注自己的已提交筛选数（▽N）。
 */
import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

let src = '';
let T: any;

type El = { type: any; props: any; children: any[] };

/* ---------- stub React（browse-filters.spec.ts 同款 + flush：真实执行 pending effects） ---------- */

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
		slots,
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
		/** 执行本渲染累积的 effects（setState 落槽位，下一轮 rerender 生效） */
		flush(): void {
			const run = effects;
			effects = [];
			for (const e of run) e.fn();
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
function byClass(tree: El, cls: string): El[] {
	return collect(tree).filter((e) => typeof e.props.className === 'string' && e.props.className.split(/\s+/).includes(cls));
}
function byType(tree: El, comp: any): El[] {
	return collect(tree).filter((e) => e.type === comp);
}

/* ---------- 测试宿主装载 ---------- */

const seenPreviewUrls: string[] = [];
const PREVIEW_DATA = { columns: ['id'], rows: [[1]], rowCount: 1, total: 123 };
let fetchOverride: ((url: string) => Promise<any>) | null = null; // 慢查询门控：用例内接管 fetch
function stubFetch(url: string) {
	if (fetchOverride) return fetchOverride(url);
	if (String(url).includes('/api/preview')) seenPreviewUrls.push(String(url));
	return Promise.resolve({
		ok: true,
		text: () => Promise.resolve(JSON.stringify({ ok: true, data: url.includes('/api/preview') ? PREVIEW_DATA : [] })),
	});
}

beforeAll(() => {
	const fakeWindow: any = {
		__ModuleLoader__: {
			load(def: any) {
				fakeWindow.__DEF__ = def;
			},
		},
	};
	src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../client/client.js'), 'utf8');
	new Function('window', 'console', 'fetch', src)(fakeWindow, console, stubFetch);
	const mod = fakeWindow.__DEF__.factory((name: string) => {
		if (name === 'react') return reactStub.React;
		if (name === '../vendor/codemirror-sql.cjs') return { createConsoleEditor: () => ({ destroy: () => {}, setSchema: () => {}, view: {} }) };
		throw new Error('未预期的依赖: ' + name);
	});
	T = mod.__testables;
	if (!T || typeof T.BrowsePane !== 'function' || typeof T.BrowseTree !== 'function') {
		throw new Error('client.js 未导出 __testables.BrowsePane / BrowseTree');
	}
});

/* ---------- 驱动工具 ---------- */

const A = { connId: 'c-ok', db: 'app', schemaName: null, table: { name: 'users', type: 'TABLE' } };
const B = { connId: 'c-ok', db: 'app', schemaName: null, table: { name: 'orders', type: 'TABLE' } };
const FILT = [{ column: 'id', op: 'eq', value: '1' }];

function paneProps(over: Record<string, unknown> = {}) {
	return {
		conns: [{ id: 'c-ok', name: '已授权库', kind: 'mysql' }],
		projectPath: 'E:/proj',
		grants: [{ connId: 'c-ok', mode: 'ro' }],
		askConfirm: () => Promise.resolve(true),
		active: false,
		refreshTick: 0,
		onGoGrants: () => {},
		...over,
	};
}

function treeOf(tree: El): El {
	const el = byType(tree, T.BrowseTree)[0];
	if (!el) throw new Error('BrowsePane 未渲染对象树');
	return el;
}
function tabButtons(tree: El): El[] {
	return byClass(tree, 'dbt-cm-tab').filter((e) => e.props.role === 'tab');
}
/** 页签文案（去掉 ▽N 筛选徽标与尾部 × 关闭钮字形） */
function tabLabel(tab: El): string {
	return flatText(tab).replace(/×$/, '').replace(/▽\d+$/, '');
}
function crumbTable(tree: El): string {
	const crumb = byClass(tree, 'dbt-browse-crumb')[0];
	const strong = collect(crumb).find((e) => e.type === 'strong');
	return strong ? flatText(strong) : '';
}
function lastPreviewUrl(): URL {
	return new URL(seenPreviewUrls[seenPreviewUrls.length - 1]!, 'http://x');
}
/** 渲染 + flush（setState 落定后的事件后续无异步时用） */
function step(props: any): El {
	const tree = reactStub.rerender(T.BrowsePane, props);
	reactStub.flush();
	return tree;
}
/** 渲染 + flush + 等 microtask（fetch .then 的 setState）+ 再渲染一轮（快照随就绪数据落盘） */
async function settle(props: any): Promise<El> {
	step(props);
	await new Promise((r) => setTimeout(r, 0));
	return step(props);
}

/* ---------- 用例 ---------- */

describe('1 页签生命周期', () => {
	it('树内点表开页签 → 第二张表再开一页；同表复用同一页签不重复开、切回即激活', async () => {
		const props = paneProps();
		const t0 = reactStub.render(T.BrowsePane, props);
		treeOf(t0).props.onSelect(A);
		await settle(props);
		reactStub.slots.set('s1', 'preview'); // view=数据预览（分页条/筛选入口可见）
		reactStub.slots.set('s2', [{ name: 'id', dataType: 'int', nullable: false }]); // schema
		reactStub.slots.set('s3', PREVIEW_DATA); // preview
		treeOf(step(props)).props.onSelect(B);
		await settle(props);
		expect(tabButtons(step(props)).map(tabLabel)).toEqual(['users', 'orders']);
		// 已打开的 users 再点树行：仍是两页，且切回激活（面包屑指回 users）
		treeOf(step(props)).props.onSelect(A);
		const back = await settle(props);
		expect(tabButtons(back)).toHaveLength(2);
		expect(crumbTable(back)).toBe('users');
		expect(tabButtons(back).find((b) => tabLabel(b) === 'users')!.props['aria-selected']).toBe(true);
	});

	it('页签条结构：复用控制台页签样式，含关闭钮与 aria；未开页签时不渲染（零新增高度）', async () => {
		expect(src).toContain('className: "dbt-cm-tabbar", style: { flex: "none" }');
		const props = paneProps();
		const t0 = reactStub.render(T.BrowsePane, props);
		expect(byClass(step(props), 'dbt-cm-tabbar')).toHaveLength(0); // 未开表：无页签条
		treeOf(t0).props.onSelect(A);
		const tree = await settle(props);
		const tab = tabButtons(tree)[0]!;
		expect(tab.props['aria-selected']).toBe(true);
		expect(collect(tab).some((e) => e.props.className === 'dbt-cm-tabclose' && e.props['aria-label'] === '关闭标签页')).toBe(true);
	});
});

describe('2 筛选与页码按页签保持', () => {
	it('切表复位筛选（新表全量视图），切回原页签：筛选/页码/数据原样恢复且不重拉', async () => {
		const props = paneProps();
		const t0 = reactStub.render(T.BrowsePane, props);
		treeOf(t0).props.onSelect(A);
		await settle(props);
		reactStub.slots.set('s1', 'preview'); // view=数据预览（分页条可见）
		// 表 A 就绪后注入「已提交筛选 + 第 2 页 + 匹配行数」（与既有规格同款状态注入），随渲染落快照
		reactStub.slots.set('s10', FILT); // appliedFilters
		reactStub.slots.set('s4', 2); // page
		reactStub.slots.set('s5', 7); // total（筛选匹配行数）
		step(props);
		seenPreviewUrls.length = 0;
		treeOf(step(props)).props.onSelect(B);
		await settle(props);
		// 新表：筛选复位 + 全新首载（带 total 计数、不带 filters）
		expect(reactStub.slots.get('s10')).toEqual([]);
		expect(reactStub.slots.get('s4')).toBe(1);
		expect(crumbTable(step(props))).toBe('orders');
		const u = lastPreviewUrl();
		expect(u.searchParams.get('table')).toBe('orders');
		expect(u.searchParams.get('filters')).toBeNull();
		expect(u.searchParams.get('total')).toBe('1');
		// 切回 A：恢复筛选与页码，不重新请求
		const fetched = seenPreviewUrls.length;
		tabButtons(step(props)).find((b) => tabLabel(b) === 'users')!.props.onClick();
		const restored = await settle(props);
		expect(crumbTable(restored)).toBe('users');
		expect(reactStub.slots.get('s10')).toEqual(FILT);
		expect(reactStub.slots.get('s4')).toBe(2);
		expect(reactStub.slots.get('s5')).toBe(7);
		expect(seenPreviewUrls.length).toBe(fetched); // 快照恢复：零请求
	});

	it('翻页沿用当前页签已提交筛选条件（契约保持不回归）', async () => {
		const props = paneProps();
		const t0 = reactStub.render(T.BrowsePane, props);
		treeOf(t0).props.onSelect(A);
		await settle(props);
		reactStub.slots.set('s1', 'preview'); // view=数据预览（分页条可见）
		reactStub.slots.set('s10', FILT);
		reactStub.slots.set('s5', 7);
		seenPreviewUrls.length = 0;
		const tree = step(props);
		const next = collect(byClass(tree, 'dbt-browse-footer')[0]!).find((e) => e.type === 'button' && e.props['aria-label'] === '下一页')!;
		next.props.onClick();
		const u = lastPreviewUrl();
		expect(JSON.parse(u.searchParams.get('filters')!)).toEqual(FILT);
		expect(new URLSearchParams(u.search).get('total')).toBeNull(); // 翻页沿用已存计数
	});
});

describe('3 关闭页签与授权收窄', () => {
	it('关闭当前页签：激活左邻；被关表快照丢弃，重开走全新加载（筛选不复原）', async () => {
		const props = paneProps();
		const t0 = reactStub.render(T.BrowsePane, props);
		treeOf(t0).props.onSelect(A);
		await settle(props);
		reactStub.slots.set('s10', FILT);
		step(props);
		treeOf(step(props)).props.onSelect(B);
		await settle(props);
		expect(tabButtons(step(props))).toHaveLength(2);
		// 关闭当前页签 orders（末位）→ 左移回 users
		const ordersTab = tabButtons(step(props)).find((b) => tabLabel(b) === 'orders')!;
		const close = collect(ordersTab).find((e) => e.props.className === 'dbt-cm-tabclose')!;
		close.props.onClick({ stopPropagation() {} });
		const after = await settle(props);
		expect(tabButtons(after)).toHaveLength(1);
		expect(crumbTable(after)).toBe('users');
		// 重开 orders：快照已丢弃 → 全新加载（请求发出），且不带 users 的筛选
		seenPreviewUrls.length = 0;
		treeOf(step(props)).props.onSelect(B);
		await settle(props);
		expect(seenPreviewUrls).toHaveLength(1);
		expect(reactStub.slots.get('s10')).toEqual([]);
	});

	it('授权收窄：该连接页签整页关闭并回到引导空态；重授权后重开为全新加载', async () => {
		const props = paneProps();
		const t0 = reactStub.render(T.BrowsePane, props);
		treeOf(t0).props.onSelect(A);
		await settle(props);
		reactStub.slots.set('s10', FILT);
		step(props);
		// 授权全部撤销：页签清空 + 内容区回到「未选择表」+ 筛选复位（快照随页签丢弃）
		const revoked = await settle(paneProps({ grants: [] }));
		expect(tabButtons(revoked)).toHaveLength(0);
		expect(crumbTable(revoked)).toBe('');
		expect(flatText(revoked)).toContain('未选择表');
		expect(reactStub.slots.get('s10')).toEqual([]);
		// 恢复授权后重开：快照已丢弃 → 全新加载
		seenPreviewUrls.length = 0;
		treeOf(step(props)).props.onSelect(A);
		await settle(props);
		expect(seenPreviewUrls).toHaveLength(1);
	});
});

describe('4 慢查询在途：响应按页签落地（筛选按表独立生效的根因回归）', () => {
	// 回归背景：旧实现用全局请求序号，切表/重点树行即作废在途响应——慢查询（如达梦 LOB 表）下给
	// A 表应用筛选后请求在途时切到别的表再切回，恢复的是筛选生效前的旧数据（「筛选 · N」亮着而
	// 数据未筛）。现请求按页签各记序号、响应按内容区归属落地：活页签进内容区，已切走的并入其快照。
	function gateFilteredPreview(kind: 'ok' | 'fail'): { release: () => void } {
		let trigger!: () => void;
		const gate = new Promise<void>((resolve) => { trigger = resolve; });
		fetchOverride = (url: string) => {
			const u = String(url);
			if (u.includes('/api/preview') && u.includes('filters=')) {
				seenPreviewUrls.push(u);
				return gate.then(() => {
					if (kind === 'fail') throw new Error('boom');
					return { ok: true, text: () => Promise.resolve(JSON.stringify({ ok: true, data: { columns: ['id'], rows: [[7]], rowCount: 1, total: 1 } })) };
				});
			}
			if (u.includes('/api/preview')) seenPreviewUrls.push(u);
			return Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify({ ok: true, data: u.includes('/api/preview') ? PREVIEW_DATA : [] })) });
		};
		return { release: () => trigger() };
	}
	/** A 表就绪 + 注入已提交筛选 → 点「下一页」发出在途筛选请求 */
	async function openAWithPendingFilter(props: any) {
		const t0 = reactStub.render(T.BrowsePane, props);
		treeOf(t0).props.onSelect(A);
		await settle(props);
		reactStub.slots.set('s1', 'preview'); // view=数据预览（分页条可见）
		reactStub.slots.set('s10', FILT); // 已提交筛选随渲染落快照
		const tree = step(props);
		const next = collect(byClass(tree, 'dbt-browse-footer')[0]!).find((e) => e.type === 'button' && e.props['aria-label'] === '下一页')!;
		next.props.onClick();
		return tree;
	}

	it('A 表筛选请求在途切到 B：响应并入 A 快照，切回即见筛选结果且零重拉', async () => {
		const { release } = gateFilteredPreview('ok');
		try {
			const props = paneProps();
			await openAWithPendingFilter(props);
			// 在途未归即切到 B：B 正常加载，A 的慢响应不得抢内容区
			treeOf(step(props)).props.onSelect(B);
			const atB = await settle(props);
			expect(crumbTable(atB)).toBe('orders');
			release(); // A 的筛选响应此时才落地
			await settle(props);
			expect(reactStub.slots.get('s3')).toMatchObject({ rows: [[1]] }); // 内容区仍是 B 的数据
			// 切回 A：快照已被慢响应并入（筛选后 1 行、total 1、第 2 页），零重拉
			const fetched = seenPreviewUrls.length;
			tabButtons(step(props)).find((b) => tabLabel(b) === 'users')!.props.onClick();
			const back = await settle(props);
			expect(crumbTable(back)).toBe('users');
			expect(reactStub.slots.get('s10')).toEqual(FILT);
			expect(reactStub.slots.get('s4')).toBe(2);
			expect(reactStub.slots.get('s5')).toBe(123); // 翻页不重拉计数：total 沿用已存值（快照合并不动计数）
			expect(reactStub.slots.get('s3')).toMatchObject({ rows: [[7]] });
			expect(seenPreviewUrls.length).toBe(fetched); // 快照恢复：零请求
		} finally { fetchOverride = null; }
	});

	it('同表重重点树行不作废在途请求：响应仍落内容区（旧实现在此丢筛选结果）', async () => {
		const { release } = gateFilteredPreview('ok');
		try {
			const props = paneProps();
			await openAWithPendingFilter(props);
			// 重重点击同表树行（sel 身份变化 → 走快照恢复）；旧全局序号实现在此作废在途响应
			treeOf(step(props)).props.onSelect(A);
			await settle(props);
			release();
			const done = await settle(props);
			expect(crumbTable(done)).toBe('users');
			expect(reactStub.slots.get('s3')).toMatchObject({ rows: [[7]] }); // 慢响应落地进内容区
			expect(reactStub.slots.get('s5')).toBe(123); // 翻页沿用已存计数
			expect(reactStub.slots.get('s7')).toBe(''); // busy 复位
		} finally { fetchOverride = null; }
	});

	it('切走后该表请求失败：错误并入该表快照，切回可见错误且不影响当前表', async () => {
		const { release } = gateFilteredPreview('fail');
		try {
			const props = paneProps();
			await openAWithPendingFilter(props);
			treeOf(step(props)).props.onSelect(B);
			const atB = await settle(props);
			expect(crumbTable(atB)).toBe('orders');
			expect(reactStub.slots.get('s8')).toBe(''); // 失败未发生，B 无错误
			release(); // A 的筛选请求失败
			await settle(props);
			expect(reactStub.slots.get('s8')).toBe(''); // 不打扰当前表（B）
			// 切回 A：错误从快照恢复（就地显示 + 可重试），数据保持失败前的快照
			tabButtons(step(props)).find((b) => tabLabel(b) === 'users')!.props.onClick();
			const back = await settle(props);
			expect(reactStub.slots.get('s8')).toBe('boom');
			expect(byClass(back, 'dbt-browse-errorbox')).toHaveLength(1);
			expect(reactStub.slots.get('s3')).toMatchObject({ rows: [[1]] }); // 失败不覆写已存数据
		} finally { fetchOverride = null; }
	});

	it('页签筛选徽标：各页签标注自己的已提交筛选数（▽N），无筛选页签不渲染徽标', async () => {
		const props = paneProps();
		await openAWithPendingFilter(props);
		treeOf(step(props)).props.onSelect(B);
		const two = await settle(props);
		const tabs = tabButtons(two);
		expect(tabs).toHaveLength(2);
		const badgeOf = (tab: El) => collect(tab).find((e) => e.props.className === 'dbt-cm-tabfilter');
		expect(flatText(badgeOf(tabs.find((b) => tabLabel(b) === 'users')!)!)).toBe('▽1');
		expect(badgeOf(tabs.find((b) => tabLabel(b) === 'orders')!)).toBeUndefined();
	});
});
