/**
 * 「数据浏览 → 对话」@database: 库引用、@db: 表引用与 @col: 字段引用的离线测试（stub React 多轮渲染 + 脚本化 fetch + 记录器式宿主桩）。
 *
 * 覆盖：
 *  1) 记号编解码纯函数：buildDatabaseMention 两段（连接/库）、buildDbMention 三段（连接/库/表）
 *     与四段（含模式）形态、段内空白与 '/' 的 %XX 转义、parseDatabaseMention / parseDbMention
 *     还原（database 归并 "库.模式"）与非法形态 invalid 标记；
 *  2) DB_MENTION_RULE 识别契约：词法边界（(?<!\S)）、from 偏移、尾标点剥离、裸 @database:/@db:/@col:
 *     跳过、非引用的 @ token 不捕获（留给宿主文件规则）；order 25 早于宿主文件/目录规则（30），
 *     同起点命中时低序规则胜出——三类记号由本插件渲染，不再落成指向不存在文件的文件 chip；
 *  3) DbDatabaseChip / DbTableChip / DbColumnChip 渲染：官方引用 chip 同款（@ 标记 + 库名/表名/表.列），
 *     title 为完整记号，无点击行为；
 *  4) insertDbMention 宿主链路：sessions.scope → conversation（get 优先，属性读取回退，对齐
 *     宿主 scopedConversation 取法）→ input.for；触发源已注册且 face 有 insertReference 时插
 *     正式引用 chip（{ source 'db', ref 记号, label, clipboardText 记号 } + captureInsertion
 *     span），否则退化为 actions.insertText 纯文本（token + 空格）；成功均聚焦；链路缺失返回
 *     "unsupported"，拒插返回 "busy" 且不聚焦；
 *  5) DB_MENTION_SOURCE 触发源契约：trigger '@'、name 'db'、candidates 恒空（不干扰官方文件
 *     @ 菜单）、codec 剪贴板/序列化均还原记号原文；注册成功置位、撤销清除、重复名回退 false；
 *  6) BrowsePane 集成：选中表后面包屑库段/表名各有一个 @ 按钮（库段在前），点击分别插入
 *     "@database:<连接>/<库> " 与 "@db:<连接>/<库>[/<模式>]/<表> "；对象树库行/表行 @ 入口
 *     stopPropagation 不触发行选中/展开；
 *  7) apply() 注册：有 uiConversation 时注册 db-mention 规则与 db-database/db-table/db-column
 *     三个 chip 席位，无 uiConversation 时不注册（旧宿主降级）；有 inputTriggers 时注册引用序列化触发源。
 */
import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

type El = { type: any; props: any; children: any[] };

/* ---------- stub React：槽位持久 + effect 渲染后执行 + 可重复渲染（对齐既有 client 规格 harness） ---------- */

const reactStub = (() => {
	const slots = new Map<string, any>();
	let hookIdx = 0;
	let pending: { dk: string; fn: any; deps?: any[] }[] = [];
	const R: any = {
		createElement(type: any, props: any, ...kids: any[]) {
			return { type, props: props || {}, children: kids };
		},
		isValidElement(el: any) { return !!el && typeof el === 'object' && el.type !== undefined; },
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
			// 必须返回对象本体（真实 React 语义）：BrowsePane 的 openSeq.current 是数字守卫，
			// 包装成数组会让 .current 变 undefined，seq 守卫永假、busy 永挂骨架
			return slots.get(key);
		},
		useCallback(fn: any) {
			const i = hookIdx++;
			void i;
			return fn;
		},
		useMemo(fn: any) {
			hookIdx++;
			return fn();
		},
		useEffect(fn: any, deps?: any[]) {
			const i = hookIdx++;
			pending.push({ dk: 'd' + i, fn, deps });
		},
		useLayoutEffect(fn: any, deps?: any[]) {
			const i = hookIdx++;
			pending.push({ dk: 'l' + i, fn, deps });
		},
		useSyncExternalStore(sub: any, get: any) {
			hookIdx++;
			if (typeof sub === 'function') sub(() => {});
			return get();
		},
	};
	return {
		React: R,
		render(comp: (props: any) => any, props: any): El {
			hookIdx = 0;
			pending = [];
			const el = comp(props);
			for (const e of pending) {
				const prev = slots.get(e.dk);
				const ds = e.deps;
				if (ds && prev && Array.isArray(prev) && prev.length === ds.length && prev.every((d: any, k: number) => d === ds[k])) continue;
				slots.set(e.dk, ds ? ds.slice() : null);
				void e.fn();
			}
			return el;
		},
		/** 当前 hook 计数（嵌套渲染前取基准，后续每次嵌套渲染从同一基准续号，槽位才跨轮稳定） */
		mark(): number {
			return hookIdx;
		},
		/** 渲染但不重置 hook 计数（可传 base 回到基准）：嵌套渲染子组件时槽位不与父组件冲突且跨轮稳定 */
		renderNested(comp: (props: any) => any, props: any, base?: number): El {
			if (base !== undefined) hookIdx = base;
			const el = comp(props);
			for (const e of pending) {
				const prev = slots.get(e.dk);
				const ds = e.deps;
				if (ds && prev && Array.isArray(prev) && prev.length === ds.length && prev.every((d: any, k: number) => d === ds[k])) continue;
				slots.set(e.dk, ds ? ds.slice() : null);
				void e.fn();
			}
			return el;
		},
		reset() {
			slots.clear();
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

/* ---------- 被测模块装载 ---------- */

let T: any;
let mod: any;
let fetchImpl: (url: string) => Promise<any> = () => Promise.resolve({ ok: true, text: () => Promise.resolve('') });

let src = ''; // client.js 源码原文（样式契约源码断言用）

beforeAll(() => {
	// apply() 里 ensureStyles() 会建 <style>，此处只需最小 document（对齐 sidebar-registration.spec）
	const stubEl: any = { textContent: '', style: {}, setAttribute() {}, appendChild() {} };
	(globalThis as any).document = {
		createElement: () => Object.assign({}, stubEl),
		head: { appendChild() {} },
		body: { appendChild() {} },
		documentElement: { appendChild() {} },
	};
	const fakeWindow: any = {
		__ModuleLoader__: {
			load(def: any) {
				fakeWindow.__DEF__ = def;
			},
		},
	};
	src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../client/client.js'), 'utf8');
	new Function('window', 'console', 'fetch', src)(fakeWindow, console, (url: string) => fetchImpl(url));
	mod = fakeWindow.__DEF__.factory((name: string) => {
		if (name === 'react') return reactStub.React;
		if (name === '../vendor/codemirror-sql.cjs') return { createConsoleEditor: () => ({ destroy: () => {}, setSchema: () => {}, view: {} }) };
		throw new Error('未预期的依赖: ' + name);
	});
	T = mod.__testables;
	if (!T || typeof T.buildDbMention !== 'function') throw new Error('client.js 未导出 __testables.buildDbMention');
});

const flush = () => new Promise((r) => setTimeout(r, 0));

/* ---------- 纯函数：编解码 ---------- */

describe('@db: 表引用记号编解码', () => {
	it('三段形态（连接/库/表）', () => {
		expect(T.buildDbMention('c1', 'mydb', null, 'users')).toBe('@db:c1/mydb/users');
		const parsed = T.parseDbMention('@db:c1/mydb/users');
		expect(parsed).toMatchObject({ connId: 'c1', database: 'mydb', schemaName: null, table: 'users', label: 'users', invalid: false });
	});

	it('四段形态（含模式）：database 归并为 "库.模式"，与 query/preview 的 database 参数一致', () => {
		expect(T.buildDbMention('c2', 'mydb', 'public', 'orders')).toBe('@db:c2/mydb/public/orders');
		const parsed = T.parseDbMention('@db:c2/mydb/public/orders');
		expect(parsed).toMatchObject({ connId: 'c2', database: 'mydb.public', schemaName: 'public', table: 'orders', label: 'orders', invalid: false });
	});

	it('段内空白与 / 转义为 %XX，解析时还原（round-trip）', () => {
		const token = T.buildDbMention('c1', 'my db', null, 'a/b table');
		expect(token).toBe('@db:c1/my%20db/a%2Fb%20table');
		const parsed = T.parseDbMention(token);
		expect(parsed).toMatchObject({ connId: 'c1', database: 'my db', schemaName: null, table: 'a/b table', label: 'a/b table', invalid: false });
	});

	it('非法 % 序列原样保留（不抛错）', () => {
		const parsed = T.parseDbMention('@db:c1/my%zzdb/users');
		expect(parsed).toMatchObject({ connId: 'c1', database: 'my%zzdb', table: 'users', invalid: false });
	});

	it('非法形态（段数不符/空段）标记 invalid，只保留原文', () => {
		expect(T.parseDbMention('@db:c1/users').invalid).toBe(true);
		expect(T.parseDbMention('@db:c1/mydb/a/b/c').invalid).toBe(true);
		const emptySeg = T.parseDbMention('@db:c1//users');
		expect(emptySeg.invalid).toBe(true);
		expect(emptySeg.label).toBe('c1//users');
	});

	it('@col: 四段形态（连接/库/表/列）', () => {
		expect(T.buildDbColMention('c1', 'mydb', null, 'orders', 'user_id')).toBe('@col:c1/mydb/orders/user_id');
		const parsed = T.parseDbColMention('@col:c1/mydb/orders/user_id');
		expect(parsed).toMatchObject({ connId: 'c1', database: 'mydb', schemaName: null, table: 'orders', column: 'user_id', label: 'orders.user_id', invalid: false });
	});

	it('@col: 五段形态（含模式）+ 列名转义 round-trip', () => {
		expect(T.buildDbColMention('c2', 'mydb', 'public', 'orders', 'a/b col')).toBe('@col:c2/mydb/public/orders/a%2Fb%20col');
		const parsed = T.parseDbColMention('@col:c2/mydb/public/orders/a%2Fb%20col');
		expect(parsed).toMatchObject({ connId: 'c2', database: 'mydb.public', schemaName: 'public', table: 'orders', column: 'a/b col', label: 'orders.a/b col', invalid: false });
	});

	it('@col: 非法形态标记 invalid，只保留原文', () => {
		expect(T.parseDbColMention('@col:c1/mydb/orders').invalid).toBe(true);
		expect(T.parseDbColMention('@col:c1//orders/x').invalid).toBe(true);
	});
});

describe('@database: 库引用记号编解码', () => {
	it('两段形态（连接/库）', () => {
		expect(T.buildDatabaseMention('c1', 'mydb')).toBe('@database:c1/mydb');
		const parsed = T.parseDatabaseMention('@database:c1/mydb');
		expect(parsed).toMatchObject({ connId: 'c1', database: 'mydb', label: 'mydb', invalid: false });
	});

	it('段内空白与 / 转义为 %XX，解析时还原（round-trip）', () => {
		const token = T.buildDatabaseMention('c1', 'my db/库');
		expect(token).toBe('@database:c1/my%20db%2F库'); // 仅空白与 / 转义，CJK 保留
		const parsed = T.parseDatabaseMention(token);
		expect(parsed).toMatchObject({ connId: 'c1', database: 'my db/库', label: 'my db/库', invalid: false });
	});

	it('非法 % 序列原样保留（不抛错）', () => {
		const parsed = T.parseDatabaseMention('@database:c1/my%zzdb');
		expect(parsed).toMatchObject({ connId: 'c1', database: 'my%zzdb', invalid: false });
	});

	it('非法形态（段数不符/空段）标记 invalid，只保留原文——模式不进库记号', () => {
		expect(T.parseDatabaseMention('@database:c1').invalid).toBe(true);
		expect(T.parseDatabaseMention('@database:c1/mydb/public').invalid).toBe(true); // 3 段超出库记号语法
		const emptySeg = T.parseDatabaseMention('@database:c1//');
		expect(emptySeg.invalid).toBe(true);
		expect(emptySeg.label).toBe('c1//');
	});
});

describe('@row: 行引用记号编解码', () => {
	it('四段形态（连接/库/表/单条件）', () => {
		expect(T.buildRowMention('c1', 'mydb', null, 'users', [{ col: 'id', value: 1 }])).toBe('@row:c1/mydb/users/id=1');
		const parsed = T.parseRowMention('@row:c1/mydb/users/id=1');
		expect(parsed).toMatchObject({ connId: 'c1', database: 'mydb', schemaName: null, table: 'users', conds: [{ col: 'id', value: '1' }], label: 'users.id=1', invalid: false });
	});

	it('五段形态（含模式）：database 归并为 "库.模式"，与 @db: 定位规则一致', () => {
		const parsed = T.parseRowMention('@row:c2/mydb/public/orders/id=7');
		expect(parsed).toMatchObject({ connId: 'c2', database: 'mydb.public', schemaName: 'public', table: 'orders', conds: [{ col: 'id', value: '7' }], label: 'orders.id=7', invalid: false });
		expect(T.buildRowMention('c2', 'mydb', 'public', 'orders', [{ col: 'id', value: '7' }])).toBe('@row:c2/mydb/public/orders/id=7');
	});

	it('多条件用 & 连接，round-trip 还原为逐条 {col, value}', () => {
		const conds = [{ col: 'org', value: 'a' }, { col: 'id', value: '2' }];
		const token = T.buildRowMention('c1', 'mydb', null, 'events', conds);
		expect(token).toBe('@row:c1/mydb/events/org=a&id=2');
		const parsed = T.parseRowMention(token);
		expect(parsed.conds).toEqual([{ col: 'org', value: 'a' }, { col: 'id', value: '2' }]);
		expect(parsed.label).toBe('events.org=a&id=2');
	});

	it('条件值含空白、/、&、=、% 时逐字符转义，先拆段后解码不误拆（round-trip）', () => {
		const conds = [{ col: 'code', value: 'a&b=c d/e%zz' }];
		const token = T.buildRowMention('c1', 'mydb', null, 't', conds);
		expect(token).toBe('@row:c1/mydb/t/code=a%26b%3Dc%20d%2Fe%25zz'); // %26/%3D 不拆条件，%25 保解码还原
		const parsed = T.parseRowMention(token);
		expect(parsed.invalid).toBe(false);
		expect(parsed.conds).toEqual([{ col: 'code', value: 'a&b=c d/e%zz' }]);
	});

	it('非法形态（段数不符/空段/条件缺 =/空列空值）标记 invalid，只保留原文', () => {
		expect(T.parseRowMention('@row:c1/mydb/users').invalid).toBe(true); // 缺条件段
		expect(T.parseRowMention('@row:c1/mydb/users/id=1/extra').invalid).toBe(true); // 超出语法
		expect(T.parseRowMention('@row:c1//users/id=1').invalid).toBe(true); // 空段
		expect(T.parseRowMention('@row:c1/mydb/users/id1').invalid).toBe(true); // 条件缺 =
		expect(T.parseRowMention('@row:c1/mydb/users/=1').invalid).toBe(true); // 空列
		expect(T.parseRowMention('@row:c1/mydb/users/id=').invalid).toBe(true); // 空值
		const bad = T.parseRowMention('@row:c1/mydb/users/id=');
		expect(bad.label).toBe('c1/mydb/users/id=');
	});

	it('非法 % 序列原样保留（不抛错）', () => {
		const parsed = T.parseRowMention('@row:c1/mydb/users/id=%zz');
		expect(parsed.invalid).toBe(false);
		expect(parsed.conds).toEqual([{ col: 'id', value: '%zz' }]);
	});
});

/* ---------- 识别规则 ---------- */

/** 宿主文件/目录引用规则的词法镜像（ui-reference user-text-rules nextPath，folder=false 分支） */
function fileRuleMirror(text: string, from: number) {
	const tokens = /(?<!\S)(@"[^"\n]+"|@[^\s]+)/gu;
	tokens.lastIndex = from;
	for (let match = tokens.exec(text); match !== null; match = tokens.exec(text)) {
		const token = match[0];
		const raw = token.startsWith('@"') ? token : token.replace(/[.,;:!?，。；：！？]+$/u, '');
		if (raw.length <= 1) continue;
		const path = raw.slice(1).replace(/^"|"$/gu, '');
		if (path.endsWith('/')) continue;
		return { start: match.index, end: match.index + raw.length };
	}
	return undefined;
}

describe('DB_MENTION_RULE 识别契约', () => {
	it('命中 @db: token，偏移与数据正确；from 偏移跳过更早命中', () => {
		const text = '看 @db:c1/mydb/users 和后续';
		const hit = T.DB_MENTION_RULE.match(text, 0);
		expect(hit).toBeTruthy();
		expect(hit.id).toBe('db-table');
		expect(text.slice(hit.start, hit.end)).toBe('@db:c1/mydb/users');
		expect(hit.data.table).toBe('users');
		const later = T.DB_MENTION_RULE.match(text, hit.end);
		expect(later).toBeUndefined();
	});

	it('多命中时 from 语义：第二个 @db: token 可达', () => {
		const text = '@db:c1/a/t1 @db:c1/b/t2';
		const first = T.DB_MENTION_RULE.match(text, 0);
		const second = T.DB_MENTION_RULE.match(text, first.end);
		expect(text.slice(second.start, second.end)).toBe('@db:c1/b/t2');
	});

	it('尾标点剥离出 token（句号留在正文）', () => {
		const text = '表是 @db:c1/mydb/users.';
		const hit = T.DB_MENTION_RULE.match(text, 0);
		expect(text.slice(hit.start, hit.end)).toBe('@db:c1/mydb/users');
	});

	it('裸 @db: 与非 @db: 的 @ token 不捕获（裸 token 留给宿主规则，普通文件引用不受影响）', () => {
		expect(T.DB_MENTION_RULE.match('裸 @db: 不是引用', 0)).toBeUndefined();
		expect(T.DB_MENTION_RULE.match('文件 @README.md 在根目录', 0)).toBeUndefined();
	});

	it('词法边界：@ 前紧贴非空白字符（邮箱形态）不命中', () => {
		expect(T.DB_MENTION_RULE.match('邮箱 a@db:c1/mydb/users', 0)).toBeUndefined();
	});

	it('@col: 命中分流为 db-column 节点，label 为 表.列；裸 @col: 不捕获', () => {
		const text = '列 @col:c1/mydb/orders/user_id 是外键';
		const hit = T.DB_MENTION_RULE.match(text, 0)!;
		expect(hit.id).toBe('db-column');
		expect(text.slice(hit.start, hit.end)).toBe('@col:c1/mydb/orders/user_id');
		expect(hit.data).toMatchObject({ connId: 'c1', database: 'mydb', schemaName: null, table: 'orders', column: 'user_id', label: 'orders.user_id', invalid: false });
		expect(T.DB_MENTION_RULE.match('裸 @col: 不是引用', 0)).toBeUndefined();
	});

	it('@col: 混合 @db: 文本各自命中；@db: 五段不会被当列引用', () => {
		const text = '@db:c1/a/t1 与 @col:c1/a/t1/user_id';
		const first = T.DB_MENTION_RULE.match(text, 0)!;
		expect(first.id).toBe('db-table');
		const second = T.DB_MENTION_RULE.match(text, first.end)!;
		expect(second.id).toBe('db-column');
		expect(T.parseDbMention('@db:c1/a/t1/extra/deeper').invalid).toBe(true); // 五段超出表记号语法
		expect(T.parseDbColMention('@col:c1/a/t1').invalid).toBe(true); // 列记号必须有列段
	});

	it('@database: 命中分流为 db-database 节点；裸 @database: 与邮箱形态不捕获', () => {
		const text = '看 @database:c1/mydb 这个库';
		const hit = T.DB_MENTION_RULE.match(text, 0)!;
		expect(hit.id).toBe('db-database');
		expect(text.slice(hit.start, hit.end)).toBe('@database:c1/mydb');
		expect(hit.data).toMatchObject({ connId: 'c1', database: 'mydb', label: 'mydb', invalid: false });
		expect(T.DB_MENTION_RULE.match('裸 @database: 不是引用', 0)).toBeUndefined();
		expect(T.DB_MENTION_RULE.match('邮箱 a@database:c1/mydb', 0)).toBeUndefined();
	});

	it('@database:/@db:/@col: 三类混合文本顺序各自命中', () => {
		const text = '@database:c1/db 与 @db:c1/db/t1 与 @col:c1/db/t1/c';
		const first = T.DB_MENTION_RULE.match(text, 0)!;
		expect(first.id).toBe('db-database');
		const second = T.DB_MENTION_RULE.match(text, first.end)!;
		expect(second.id).toBe('db-table');
		const third = T.DB_MENTION_RULE.match(text, second.end)!;
		expect(third.id).toBe('db-column');
	});

	it('@row: 命中分流为 db-row 节点，label 为 表.条件；裸 @row: 不捕获', () => {
		const text = '看这行 @row:c1/mydb/users/id=1 的详情';
		const hit = T.DB_MENTION_RULE.match(text, 0)!;
		expect(hit!.id).toBe('db-row');
		expect(hit!.start).toBe(text.indexOf('@row:'));
		expect(hit!.data).toMatchObject({ table: 'users', conds: [{ col: 'id', value: '1' }], label: 'users.id=1', invalid: false });
		// 尾标点剥离出 token（句号留在正文）
		const punct = T.DB_MENTION_RULE.match('查 @row:c1/mydb/users/id=1。', 0)!;
		expect(punct.data.raw).toBe('@row:c1/mydb/users/id=1');
		// 裸 @row: 留给宿主规则
		expect(T.DB_MENTION_RULE.match('裸 @row: 不是引用', 0)).toBeUndefined();
		// 邮箱形态（@ 前紧贴非空白）不命中
		expect(T.DB_MENTION_RULE.match('邮箱 a@row:c1/mydb/users/id=1', 0)).toBeUndefined();
	});

	it('@database:/@row:/@db:/@col: 四类混合文本顺序各自命中', () => {
		const text = '@database:c1/db 与 @row:c1/db/t1/id=1 与 @db:c1/db/t1 与 @col:c1/db/t1/c';
		const ids: string[] = [];
		let hit = T.DB_MENTION_RULE.match(text, 0)!;
		while (hit) {
			ids.push(hit.id);
			hit = T.DB_MENTION_RULE.match(text, hit.end)!;
		}
		expect(ids).toEqual(['db-database', 'db-row', 'db-table', 'db-column']);
	});

	it('order 25 早于宿主文件/目录规则（30），同起点命中时低序规则胜出', () => {
		// 规则序：宿主按 order 升序遍历，winner 取「更早 start」，平局保留先遍历者
		expect(T.DB_MENTION_RULE.order).toBeLessThan(30);
		const text = '读 @db:c1/mydb/users 这张表';
		const ours = T.DB_MENTION_RULE.match(text, 0)!;
		const file = fileRuleMirror(text, 0)!;
		expect(file.start).toBe(ours.start); // 宿主规则本会捕获同一 token
		const winner = [ours, file].sort((a, b) => a.start - b.start)[0];
		expect(winner).toBe(ours); // 低序先遍历 → 平局保留本插件命中
	});
});

/* ---------- chip 渲染 ---------- */

describe('DbTableChip 渲染', () => {
	it('展示 @ + 表名（官方引用 chip 同款形态），title 为完整记号，无点击行为', () => {
		const el = reactStub.render(T.DbTableChip, {
			node: { id: 'db-table', start: 0, end: 18, data: T.parseDbMention('@db:c1/mydb/users') },
			raw: '@db:c1/mydb/users',
		});
		expect(el.props.className).toBe('dbt-mention-chip');
		expect(el.props.title).toBe('@db:c1/mydb/users');
		expect(flatText(el)).toBe('@users');
		expect(el.props.onClick).toBeUndefined();
	});

	it('非法形态 chip 展示原文主体（不臆测结构）', () => {
		const el = reactStub.render(T.DbTableChip, {
			node: { id: 'db-table', start: 0, end: 12, data: T.parseDbMention('@db:c1/users') },
			raw: '@db:c1/users',
		});
		expect(flatText(el)).toBe('@c1/users');
	});

	it('@col: chip 展示 @ + 表.列，title 为完整记号，无点击行为', () => {
		const el = reactStub.render(T.DbColumnChip, {
			node: { id: 'db-column', start: 0, end: 27, data: T.parseDbColMention('@col:c1/mydb/orders/user_id') },
			raw: '@col:c1/mydb/orders/user_id',
		});
		expect(el.props.className).toBe('dbt-mention-chip');
		expect(el.props.title).toBe('@col:c1/mydb/orders/user_id');
		expect(flatText(el)).toBe('@orders.user_id');
		expect(el.props.onClick).toBeUndefined();
	});

	it('@row: chip 展示 @ + 表.条件，title 为完整记号，无点击行为', () => {
		const el = reactStub.render(T.DbRowChip, {
			node: { id: 'db-row', start: 0, end: 22, data: T.parseRowMention('@row:c1/mydb/users/id=1') },
			raw: '@row:c1/mydb/users/id=1',
		});
		expect(el.props.className).toBe('dbt-mention-chip');
		expect(el.props.title).toBe('@row:c1/mydb/users/id=1');
		expect(flatText(el)).toBe('@users.id=1');
		expect(el.props.onClick).toBeUndefined();
	});

	it('@database: chip 展示 @ + 库名，title 为完整记号，无点击行为', () => {
		const el = reactStub.render(T.DbDatabaseChip, {
			node: { id: 'db-database', start: 0, end: 17, data: T.parseDatabaseMention('@database:c1/mydb') },
			raw: '@database:c1/mydb',
		});
		expect(el.props.className).toBe('dbt-mention-chip');
		expect(el.props.title).toBe('@database:c1/mydb');
		expect(flatText(el)).toBe('@mydb');
		expect(el.props.onClick).toBeUndefined();
	});
});

/* ---------- 宿主链路：插入会话输入框 ---------- */

/** 记录器式宿主桩：sessions.scope → conversation.input.for → actions.insertText / focus */
function makeHostCtx(sessionId: string, opts?: { accept?: boolean }) {
	const calls: Array<{ text: string; focused: boolean }> = [];
	const ctx: any = {
		get(name: string) {
			if (name !== 'sessions') return undefined;
			return {
				scope(id: string) {
					if (id !== sessionId) return undefined;
					const sctx: any = {};
					sctx.conversation = {
						input: {
							for(_c: any) {
								return {
									actions: {
										captureInsertion: () => ({ start: 0, end: 0, draftRev: 7 }),
										insertText: (text: string) => {
											calls.push({ text, focused: false });
											return opts?.accept === false ? false : true;
										},
									},
									focus: () => {
										if (calls.length) calls[calls.length - 1]!.focused = true;
									},
								};
							},
						},
					};
					return sctx;
				},
			};
		},
	};
	return { ctx, calls };
}

describe('insertDbMention 宿主链路', () => {
	it('成功路径：插入 "token + 空格" 并聚焦输入框', () => {
		const { ctx, calls } = makeHostCtx('s1');
		expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('inserted');
		expect(calls).toHaveLength(1);
		expect(calls[0]!.text).toBe('@db:c1/mydb/users ');
		expect(calls[0]!.focused).toBe(true);
	});

	it('会话不匹配（scope undefined）→ unsupported，不触碰输入框', () => {
		const { ctx, calls } = makeHostCtx('s1');
		expect(T.insertDbMention(ctx, 's-other', '@db:c1/mydb/users')).toBe('unsupported');
		expect(calls).toHaveLength(0);
	});

	it('宿主无 sessions 服务 → unsupported', () => {
		expect(T.insertDbMention({ get: () => undefined }, 's1', '@db:c1/mydb/users')).toBe('unsupported');
		expect(T.insertDbMention(undefined, 's1', '@db:c1/mydb/users')).toBe('unsupported');
	});

	it('输入框提交中拒插（insertText=false）→ busy，且不聚焦', () => {
		const { ctx, calls } = makeHostCtx('s1', { accept: false });
		expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('busy');
		expect(calls).toHaveLength(1);
		expect(calls[0]!.focused).toBe(false);
	});

	it('宿主链路抛错（conversation/input 缺失等）→ unsupported 而非冒泡', () => {
		const ctx: any = {
			get: () => ({
				scope: () => ({ conversation: { input: { for: () => { throw new Error('requires a retained Session scope'); } } } }),
			}),
		};
		expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('unsupported');
	});

	it('scope 缺失时回退 binding(id).ctx（同一保留代的借用句柄）→ inserted', () => {
		const calls: Array<{ text: string; focused: boolean }> = [];
		const ctx: any = {
			get: () => ({
				// 无 scope 方法（旧宿主形态）：仅 binding 可用
				binding(id: string) {
					if (id !== 's1') return undefined;
					const bctx: any = {};
					bctx.conversation = {
						input: {
							for() {
								return {
									actions: {
										captureInsertion: () => ({ start: 0, end: 0, draftRev: 1 }),
										insertText: (text: string) => { calls.push({ text, focused: false }); return true; },
									},
									focus: () => { if (calls.length) calls[calls.length - 1]!.focused = true; },
								};
							},
						},
					};
					return { ctx: bctx };
				},
			}),
		};
		expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('inserted');
		expect(calls[0]!.text).toBe('@db:c1/mydb/users ');
		expect(calls[0]!.focused).toBe(true);
	});

	it('会话作用域带 get 时按宿主 scopedConversation 同款取法解析 conversation（get 优先）', () => {
		const calls: Array<{ text: string; focused: boolean }> = [];
		const conv = {
			input: {
				for() {
					return {
						actions: {
							captureInsertion: () => ({ start: 0, end: 0, draftRev: 3 }),
							insertText: (text: string) => { calls.push({ text, focused: false }); return true; },
						},
						focus: () => { if (calls.length) calls[calls.length - 1]!.focused = true; },
					};
				},
			},
		};
		let propReads = 0;
		const sctx: any = new Proxy({ conversation: conv }, {
			get(target, prop) {
				if (prop === 'get') return (name: string) => (name === 'conversation' ? conv : undefined);
				if (prop === 'conversation') { propReads += 1; return target.conversation; }
				return undefined;
			},
		});
		const ctx: any = { get: () => ({ scope: () => sctx }) };
		expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('inserted');
		expect(calls[0]!.text).toBe('@db:c1/mydb/users ');
		expect(propReads).toBe(0); // 走 get，未触碰属性读取
	});

	it('会话作用域无 get（旧宿主形态）时回落属性读取 → inserted', () => {
		const calls: Array<{ text: string; focused: boolean }> = [];
		const sctx: any = {
			conversation: {
				input: {
					for() {
						return {
							actions: {
								captureInsertion: () => ({ start: 0, end: 0, draftRev: 5 }),
								insertText: (text: string) => { calls.push({ text, focused: false }); return true; },
							},
							focus: () => { if (calls.length) calls[calls.length - 1]!.focused = true; },
						};
					},
				},
			},
		};
		const ctx: any = { get: () => ({ scope: () => sctx }) };
		expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('inserted');
		expect(calls[0]!.text).toBe('@db:c1/mydb/users ');
	});
});

/* ---------- 宿主链路：正式引用 chip 插入路径 ---------- */

/** 带 insertReference 的输入 face 桩：记录 chip 插入与纯文本插入两条通道。 */
function makeChipHostCtx(sessionId: string, opts?: { acceptChip?: boolean }) {
	const chips: Array<{ ref: any; span: any }> = [];
	const texts: string[] = [];
	let focused = false;
	const face = {
		actions: {
			captureInsertion: () => ({ start: 0, end: 0, draftRev: 9 }),
			insertText: (text: string) => { texts.push(text); return true; },
		},
		insertReference(ref: any, span: any) {
			chips.push({ ref, span });
			return opts?.acceptChip !== false;
		},
		focus: () => { focused = true; },
	};
	const sctx: any = {};
	sctx.conversation = { input: { for: () => face } };
	const ctx: any = {
		get(name: string) {
			if (name !== 'sessions') return undefined;
			return { scope: (id: string) => (id === sessionId ? sctx : undefined) };
		},
	};
	return { ctx, chips, texts, focused: () => focused };
}

/** 触发源注册后的状态复位（模块级注册位不能跨用例泄漏）。 */
function withSource(fn: () => void) {
	T.unregisterDbMentionSource();
	try {
		fn();
	} finally {
		T.unregisterDbMentionSource();
	}
}

describe('insertDbMention 正式引用 chip 路径', () => {
	it('触发源已注册且 face 有 insertReference：插 chip（source/ref/label/clipboardText + 捕获 span），聚焦且不走纯文本', () => {
		withSource(() => {
			expect(T.registerDbMentionSource({ registerSource: () => () => {} })).toBe(true);
			const { ctx, chips, texts, focused } = makeChipHostCtx('s1');
			expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('inserted');
			expect(chips).toHaveLength(1);
			expect(chips[0]!.ref).toEqual({ source: 'db', ref: '@db:c1/mydb/users', label: 'users', clipboardText: '@db:c1/mydb/users' });
			expect(chips[0]!.span).toEqual({ start: 0, end: 0, draftRev: 9 });
			expect(texts).toHaveLength(0);
			expect(focused()).toBe(true);
		});
	});

	it('@col: token 的 chip label 为 表.列', () => {
		withSource(() => {
			T.registerDbMentionSource({ registerSource: () => () => {} });
			const { ctx, chips } = makeChipHostCtx('s1');
			T.insertDbMention(ctx, 's1', '@col:c1/mydb/orders/user_id');
			expect(chips[0]!.ref).toMatchObject({ source: 'db', label: 'orders.user_id', clipboardText: '@col:c1/mydb/orders/user_id' });
		});
	});

	it('@row: token 的 chip label 为 表.条件', () => {
		withSource(() => {
			T.registerDbMentionSource({ registerSource: () => () => {} });
			const { ctx, chips } = makeChipHostCtx('s1');
			T.insertDbMention(ctx, 's1', '@row:c1/mydb/orders/id=9');
			expect(chips[0]!.ref).toMatchObject({ source: 'db', ref: '@row:c1/mydb/orders/id=9', label: 'orders.id=9', clipboardText: '@row:c1/mydb/orders/id=9' });
		});
	});

	it('@database: token 的 chip label 为 库名', () => {
		withSource(() => {
			T.registerDbMentionSource({ registerSource: () => () => {} });
			const { ctx, chips } = makeChipHostCtx('s1');
			expect(T.insertDbMention(ctx, 's1', '@database:c1/mydb')).toBe('inserted');
			expect(chips[0]!.ref).toEqual({ source: 'db', ref: '@database:c1/mydb', label: 'mydb', clipboardText: '@database:c1/mydb' });
		});
	});

	it('face 拒插（busy）不回落纯文本：同一相位守卫下纯文本同样被拒，直接返回 busy', () => {
		withSource(() => {
			T.registerDbMentionSource({ registerSource: () => () => {} });
			const { ctx, chips, texts } = makeChipHostCtx('s1', { acceptChip: false });
			expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('busy');
			expect(chips).toHaveLength(1);
			expect(texts).toHaveLength(0);
		});
	});

	it('触发源未注册时即使 face 有 insertReference 也走纯文本（无 codec 的 chip 会挡发送）', () => {
		withSource(() => {
			const { ctx, chips, texts } = makeChipHostCtx('s1');
			expect(T.insertDbMention(ctx, 's1', '@db:c1/mydb/users')).toBe('inserted');
			expect(chips).toHaveLength(0);
			expect(texts[0]).toBe('@db:c1/mydb/users ');
		});
	});
});

describe('DB_MENTION_SOURCE 触发源契约', () => {
	it('trigger @ / name db / candidates 恒空 / codec 剪贴板与序列化均还原记号原文', async () => {
		expect(T.DB_MENTION_SOURCE).toMatchObject({ trigger: '@', name: 'db' });
		await expect(T.DB_MENTION_SOURCE.candidates()).resolves.toEqual([]);
		expect(T.DB_MENTION_SOURCE.onPick()).toBeUndefined();
		expect(T.DB_MENTION_SOURCE.codec.clipboardText('@db:c1/mydb/users')).toBe('@db:c1/mydb/users');
		await expect(T.DB_MENTION_SOURCE.codec.serialize('@col:c1/mydb/orders/user_id', new AbortController().signal)).resolves.toBe('@col:c1/mydb/orders/user_id');
	});

	it('注册成功置位（insertReference 路径可用），撤销后清除；重名抛错时回退 false 且保持未注册', () => {
		withSource(() => {
			let disposed = 0;
			expect(T.registerDbMentionSource({ registerSource: () => () => { disposed += 1; } })).toBe(true);
			const { ctx, chips } = makeChipHostCtx('s1');
			T.insertDbMention(ctx, 's1', '@db:c1/mydb/users');
			expect(chips).toHaveLength(1); // 注册位生效：走 chip 路径
			T.unregisterDbMentionSource();
			expect(disposed).toBe(1);
			const { ctx: ctx2, chips: chips2, texts } = makeChipHostCtx('s1');
			T.insertDbMention(ctx2, 's1', '@db:c1/mydb/users');
			expect(chips2).toHaveLength(0);
			expect(texts[0]).toBe('@db:c1/mydb/users ');
		});
		withSource(() => {
			expect(T.registerDbMentionSource({ registerSource: () => { throw new Error('slash source "@db" is already registered'); } })).toBe(false);
			const { ctx, chips, texts } = makeChipHostCtx('s1');
			T.insertDbMention(ctx, 's1', '@db:c1/mydb/users');
			expect(chips).toHaveLength(0);
			expect(texts[0]).toBe('@db:c1/mydb/users ');
		});
	});
});

/* ---------- BrowsePane 集成：面包屑 @ 按钮 ---------- */

describe('BrowsePane 面包屑 @添加到对话', () => {
	async function selectTable(conn: any, table: any, schema?: any[]) {
		const byUrl = new Map<string, unknown>([
			['databases', ['mydb']],
			['schemas', ['public']],
			['tables', [table]],
			['schema', schema && schema.length ? schema : [{ name: 'id', dataType: 'int', nullable: false }]],
		]);
		fetchImpl = (async (url: string) => {
			const path = String(url);
			let data: unknown = [];
			if (path.includes('/databases')) data = byUrl.get('databases');
			else if (path.includes('/schemas')) data = byUrl.get('schemas');
			else if (path.includes('/tables')) data = byUrl.get('tables');
			else if (path.includes('/search-tables')) data = [];
			else if (path.includes('/schema?')) data = byUrl.get('schema');
			else if (path.includes('/preview')) data = { columns: ['id'], rows: [], truncated: false };
			return { ok: true, text: () => Promise.resolve(JSON.stringify({ ok: true, data })) };
		}) as any;
		reactStub.reset();
		const host = makeHostCtx('s1');
		const props = {
			ctx: host.ctx,
			sessionId: 's1',
			conns: [conn], projectPath: 'E:/proj',
			grants: [{ connId: conn.id, mode: 'ro' }],
			askConfirm: () => Promise.resolve(false),
			active: true, refreshTick: 0,
		};
		const onSelectCalls: any[] = [];
		let pane = reactStub.render(T.BrowsePane, props);
		await flush();
		// stub React 不展开函数组件：取出 Pane 渲染的 BrowseTree 元素，以「不重置 hook 计数」的
		// 嵌套渲染驱动它（槽位续号，不与 Pane 的 state 冲突）；行点击经 onSelect 写回 Pane 的 sel
		const btEl = collect(pane).find((e) => e.type === T.BrowseTree);
		expect(btEl, 'Pane 未渲染 BrowseTree').toBeTruthy();
		const base = reactStub.mark(); // 嵌套渲染基准：后续每轮从同一处续号，树内槽位跨轮稳定
		const drive = async (...want: string[]) => {
			let tree = reactStub.renderNested(T.BrowseTree, btEl!.props, base);
			await flush();
			const head = collect(tree).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-browse-treehead'));
			expect(head, '未找到对象树壳标题行').toBeTruthy();
			head!.props.onClick();
			await flush();
			for (const w of want) {
				tree = reactStub.renderNested(T.BrowseTree, btEl!.props, base);
				const row = collect(tree).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-treerow') && flatText(e).includes(w) && e.props.onClick);
				expect(row, `未找到可展开行「${w}」`).toBeTruthy();
				row!.props.onClick({ currentTarget: {} });
				await flush();
			}
		};
		await drive('mydb', ...(conn.kind === 'postgresql' ? ['public', table.name] : [table.name]));
		// 选中表后重渲染 Pane：sel 生效，openTable（schema+preview）与面包屑按钮就位
		pane = reactStub.render(T.BrowsePane, props);
		await flush();
		// 再渲染一轮：schema/preview 已到位，结构页字段行 @ 按钮就位
		pane = reactStub.render(T.BrowsePane, props);
		await flush();
		return { pane, host, onSelectCalls };
	}

	it('mysql 两层：面包屑库段/表名各一个 @ 按钮，点击分别插入 "@database:c1/mydb " 与 "@db:c1/mydb/t1 "', async () => {
		const { pane, host } = await selectTable({ id: 'c1', name: '主库', kind: 'mysql' }, { name: 't1', type: 'TABLE', comment: '' });
		const crumb = collect(pane).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-browse-crumb'));
		expect(crumb, '未找到面包屑').toBeTruthy();
		const btns = collect(crumb!).filter((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		expect(btns.length, '选中表后面包屑应有库/表两个 @ 按钮').toBe(2);
		// 库段在前（@ 在名前）：首钮插库引用，次钮插表引用
		btns[0]!.props.onClick();
		expect(host.calls[0]!.text).toBe('@database:c1/mydb ');
		expect(host.calls[0]!.focused).toBe(true);
		btns[1]!.props.onClick();
		expect(host.calls[1]!.text).toBe('@db:c1/mydb/t1 ');
		expect(host.calls[1]!.focused).toBe(true);
		// @ 在名称之前（用户指定：@ 在名前，不缀在注释/名称后面）
		const seq = collect(crumb!).map((e) => {
			const cls = typeof e.props.className === 'string' ? e.props.className : '';
			if (cls.includes('dbt-rowactions')) return '@';
			if (e.type === 'strong') return 'name';
			return '';
		}).filter(Boolean);
		expect(seq).toEqual(['@', '@', 'name']);
	});

	it('面包屑：表名旁带类型后缀与注释（更完整布局；普通表无类型后缀）', async () => {
		const { pane } = await selectTable({ id: 'c1', name: '主库', kind: 'mysql' }, { name: 't1', type: 'VIEW', comment: '用户主表' });
		const crumb = collect(pane).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-browse-crumb'))!;
		const typeEl = collect(crumb).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-crumb-type'));
		expect(typeEl, '视图缺类型后缀').toBeTruthy();
		expect(flatText(typeEl!)).toContain('VIEW');
		const commentEl = collect(crumb).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-crumb-comment'));
		expect(commentEl, '面包屑缺表注释').toBeTruthy();
		expect(flatText(commentEl!)).toBe('用户主表');
	});

	it('postgresql 三层：表名 @ 插入带模式的四段记号 "@db:c2/mydb/public/orders "，库段 @ 模式不进记号', async () => {
		const { pane, host } = await selectTable({ id: 'c2', name: '分析库', kind: 'postgresql' }, { name: 'orders', type: 'TABLE', comment: '' });
		const crumb = collect(pane).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-browse-crumb'));
		const btns = collect(crumb!).filter((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		expect(btns.length).toBe(2);
		btns[0]!.props.onClick();
		expect(host.calls[0]!.text).toBe('@database:c2/mydb '); // 库引用只到库粒度，不含模式
		btns[1]!.props.onClick();
		expect(host.calls[1]!.text).toBe('@db:c2/mydb/public/orders ');
	});

	it('未选中表：面包屑无 @ 按钮', () => {
		reactStub.reset();
		fetchImpl = (async () => ({ ok: true, text: () => Promise.resolve(JSON.stringify({ ok: true, data: [] })) })) as any;
		const pane = reactStub.render(T.BrowsePane, {
			ctx: makeHostCtx('s1').ctx, sessionId: 's1',
			conns: [{ id: 'c1', name: '主库', kind: 'mysql' }], projectPath: 'E:/proj',
			grants: [{ connId: 'c1', mode: 'ro' }],
			askConfirm: () => Promise.resolve(false), active: false, refreshTick: 0,
		});
		const crumb = collect(pane).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-browse-crumb'));
		expect(crumb).toBeTruthy();
		const btn = collect(crumb).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		expect(btn, '未选中表不应渲染 @ 按钮').toBeUndefined();
	});

	it('结构页：每个字段行有 @ 按钮，点击插入 "@col:<连接>/<库>/<表>/<列> "', async () => {
		const { pane, host } = await selectTable(
			{ id: 'c1', name: '主库', kind: 'mysql' },
			{ name: 'orders', type: 'TABLE', comment: '' },
			[{ name: 'id', dataType: 'int', nullable: false }, { name: 'user_id', dataType: 'int', nullable: false }, { name: 'amount', dataType: 'int', nullable: true }],
		);
		// 默认视图即结构页：字段名前挂常显 @ 按钮（@ 在名前，不再缀在注释列后）
		const colBtns = collect(pane).filter((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn')
			&& typeof e.props['aria-label'] === 'string' && e.props['aria-label'].includes('字段'));
		expect(colBtns.length, '结构页字段行缺 @ 按钮').toBe(3);
		// 首格文本以 @ 开头：@ 前缀紧贴字段名（列数也回归 6 列——原尾列 @ 已并入名前）
		const row = collect(pane).find((e) => e.type === 'tr' && typeof e.props.onDoubleClick === 'function')!;
		const firstTd = collect(row).find((e) => e.type === 'td')!;
		expect(flatText(firstTd)).toBe('@id');
		expect(collect(row).filter((e) => e.type === 'td')).toHaveLength(6);
		// 点击 user_id 行按钮
		const target = colBtns.find((e) => e.props['aria-label'].includes('user_id'));
		expect(target).toBeTruthy();
		target!.props.onClick();
		expect(host.calls[0]!.text).toBe('@col:c1/mydb/orders/user_id ');
		expect(host.calls[0]!.focused).toBe(true);
	});

	it('结构页（PG 系含模式）：插入四段带模式记号 "@col:c2/mydb/public/orders/id "', async () => {
		const { pane, host } = await selectTable(
			{ id: 'c2', name: '分析库', kind: 'postgresql' },
			{ name: 'orders', type: 'TABLE', comment: '' },
			[{ name: 'id', dataType: 'int4', nullable: false }],
		);
		const colBtns = collect(pane).filter((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn')
			&& typeof e.props['aria-label'] === 'string' && e.props['aria-label'].includes('字段'));
		expect(colBtns.length).toBe(1);
		colBtns[0]!.props.onClick();
		expect(host.calls[0]!.text).toBe('@col:c2/mydb/public/orders/id ');
	});

	it('结构页双击字段行：插入该字段 @col: 引用（主手势）', async () => {
		const { pane, host } = await selectTable(
			{ id: 'c1', name: '主库', kind: 'mysql' },
			{ name: 'orders', type: 'TABLE', comment: '' },
			[{ name: 'id', dataType: 'int', nullable: false }, { name: 'user_id', dataType: 'int', nullable: false }],
		);
		const rows = collect(pane).filter((e) => e.type === 'tr' && typeof e.props.onDoubleClick === 'function');
		expect(rows.length, '结构页字段行缺双击手势').toBe(2);
		rows.find((e) => flatText(e).includes('user_id'))!.props.onDoubleClick();
		expect(host.calls[0]!.text).toBe('@col:c1/mydb/orders/user_id ');
	});

	it('对象树表行 @ 入口：点击插入 @db: 记号且不触发行选中/展开（stopPropagation）', async () => {
		const { pane, host, onSelectCalls } = await selectTable(
			{ id: 'c1', name: '主库', kind: 'mysql' },
			{ name: 'orders', type: 'TABLE', comment: '' },
		);
		// 重渲染树（不重置计数）：表行 extra 里有 @ 入口
		const btEl = collect(pane).find((e) => e.type === T.BrowseTree);
		const base = reactStub.mark();
		const tree = reactStub.renderNested(T.BrowseTree, btEl!.props, base);
		const tableRow = collect(tree).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-treerow') && flatText(e).includes('orders') && e.props.onClick);
		expect(tableRow, '未找到 orders 表行').toBeTruthy();
		const btn = collect(tableRow).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		expect(btn, 'orders 表行缺 @ 入口').toBeTruthy();
		// @ 在表名之前（用户指定）：行内结构顺序 chev → @ 入口 → 表名（注释右对齐在其后）
		const seq = collect(tableRow).map((e) => {
			const cls = typeof e.props.className === 'string' ? e.props.className : '';
			if (cls.includes('dbt-rowactions') || cls.includes('dbt-mention-btn')) return '@';
			if (cls.includes('dbt-treename')) return 'name';
			return '';
		}).filter(Boolean);
		expect(seq.indexOf('@')).toBeLessThan(seq.indexOf('name'));
		let propagated = false;
		btn!.props.onClick({ stopPropagation: () => { propagated = true; } });
		expect(propagated, '@ 按钮未阻断行事件冒泡').toBe(true);
		expect(host.calls).toHaveLength(1);
		expect(host.calls[0]!.text).toBe('@db:c1/mydb/orders ');
	});

	it('对象树库行 @ 入口：点击插入 @database: 记号且不触发库行展开（stopPropagation）', async () => {
		const { pane, host } = await selectTable(
			{ id: 'c1', name: '主库', kind: 'mysql' },
			{ name: 'orders', type: 'TABLE', comment: '' },
		);
		const btEl = collect(pane).find((e) => e.type === T.BrowseTree);
		const base = reactStub.mark();
		const tree = reactStub.renderNested(T.BrowseTree, btEl!.props, base);
		// 库行（level 2 渲染、含库名）：@ 在名前（chev → @ → 库名）
		const dbRow = collect(tree).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-treerow')
			&& flatText(e).includes('mydb') && e.props.onClick && collect(e).some((k) => typeof k.props.className === 'string' && k.props.className.includes('dbt-mention-btn')));
		expect(dbRow, '未找到带 @ 入口的 mydb 库行').toBeTruthy();
		const btn = collect(dbRow).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		const seq = collect(dbRow).map((e) => {
			const cls = typeof e.props.className === 'string' ? e.props.className : '';
			if (cls.includes('dbt-rowactions') || cls.includes('dbt-mention-btn')) return '@';
			if (cls.includes('dbt-treename')) return 'name';
			return '';
		}).filter(Boolean);
		expect(seq.indexOf('@')).toBeLessThan(seq.indexOf('name'));
		let propagated = false;
		btn!.props.onClick({ stopPropagation: () => { propagated = true; } });
		expect(propagated, '库行 @ 按钮未阻断行事件冒泡').toBe(true);
		expect(host.calls[0]!.text).toBe('@database:c1/mydb ');
	});

	it('数据预览列头双击：插入该字段 @col: 引用（数据浏览主手势）', () => {
		reactStub.reset();
		fetchImpl = (async () => ({ ok: true, text: () => Promise.resolve(JSON.stringify({ ok: true, data: [] })) })) as any;
		const inserted: string[] = [];
		const pane = reactStub.render(T.PreviewGrid, {
			preview: { columns: ['id', 'user_id'], rows: [[1, 2]], truncated: false },
			schema: [{ name: 'id', dataType: 'int', nullable: false }],
			kind: 'mysql', editable: false, tableType: 'TABLE', tableName: 'orders',
			dbRef: 'mydb', schemaName: null, connId: 'c1', connName: '主库', grantMode: 'ro',
			projectPath: 'E:/proj', onSaved: () => {}, askConfirm: () => Promise.resolve(false),
			onMentionColumn: (col: string) => inserted.push(col),
		});
		const headers = collect(pane).filter((e) => e.type === 'th' && typeof e.props.onDoubleClick === 'function');
		expect(headers.length, '列头缺双击手势').toBe(2);
		headers.find((e) => flatText(e).includes('user_id'))!.props.onDoubleClick();
		expect(inserted).toEqual(['user_id']);
		// 列头 @ 在列名前（用户指定）：th 文本以 @ 开头（未注入 onFilterColumn 时无漏斗后缀）
		expect(flatText(headers.find((e) => flatText(e).includes('user_id'))!)).toBe('@user_id');
		// 列头 @ 按钮等效且阻断冒泡（防触发排序/筛选等同区手势）
		const thBtns = collect(pane).filter((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		expect(thBtns.length).toBe(2);
		let propagated = false;
		thBtns[1]!.props.onClick({ stopPropagation: () => { propagated = true; } });
		expect(propagated).toBe(true);
		expect(inserted).toEqual(['user_id', 'user_id']);
	});
});

/* ---------- PreviewGrid 行引用入口（点开数据后的行级 @） ---------- */

describe('PreviewGrid 行引用入口', () => {
	const baseProps = {
		preview: { columns: ['id', 'name'], rows: [[1, '张三']], truncated: false },
		schema: [{ name: 'id', dataType: 'int', key: 'PRI' }, { name: 'name', dataType: 'varchar', nullable: true }],
		editable: false, tableType: 'TABLE', tableName: 'users',
		dbRef: 'mydb', schemaName: null, connId: 'c1', connName: '主库', grantMode: 'ro',
		projectPath: 'E:/proj', onSaved: () => {}, askConfirm: () => Promise.resolve(false),
	};

	function openCell(props: any): El[] {
		let pane = reactStub.render(T.PreviewGrid, props);
		const cell = collect(pane).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-cellbtn'));
		expect(cell, '预览缺可点开单元格').toBeTruthy();
		cell!.props.onClick();
		pane = reactStub.render(T.PreviewGrid, props); // sel 槽位跨轮稳定：重渲染即出详情栏
		return collect(pane);
	}

	it('mysql 主键行：详情栏名前 @ 入口，点击回传主键条件（token 组合 = @row:<连接>/<库>/<表>/<条件>）', () => {
		reactStub.reset();
		const condsOut: any[] = [];
		const els = openCell({ ...baseProps, kind: 'mysql', onMentionRow: (c: any) => condsOut.push(c) });
		const detail = els.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-celldetail'));
		expect(detail, '点开单元格后缺详情栏').toBeTruthy();
		const btn = collect(detail!).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		expect(btn, '详情栏缺行 @ 入口').toBeTruthy();
		// @ 在名前（与树行/面包屑/列头 @ 同序）
		const seq = collect(detail!.children[0]).map((e) => {
			const cls = typeof e.props.className === 'string' ? e.props.className : '';
			if (cls.includes('dbt-rowactions')) return '@';
			if (e.type === 'strong') return 'name';
			return '';
		}).filter(Boolean);
		expect(seq).toEqual(['@', 'name']);
		btn!.props.onClick();
		expect(condsOut).toEqual([[{ col: 'id', value: 1 }]]); // 回传该行条件数组
		// BrowsePane 侧组合（同一函数）：连接/库/表 + 回传条件 → 完整记号
		expect(T.buildRowMention('c1', 'mydb', null, 'users', condsOut[0])).toBe('@row:c1/mydb/users/id=1');
	});

	it('复合主键逐列进条件；无主键表不提供行 @ 入口', () => {
		reactStub.reset();
		const condsOut: any[] = [];
		const composite = openCell({
			...baseProps, kind: 'postgresql', schemaName: 'public',
			schema: [{ name: 'org', dataType: 'int', key: 'PRI' }, { name: 'id', dataType: 'int', key: 'PRI' }, { name: 'note', dataType: 'text', nullable: true }],
			preview: { columns: ['org', 'id', 'note'], rows: [[7, 2, 'n']], truncated: false },
			onMentionRow: (c: any) => condsOut.push(c),
		});
		const btn = collect(composite.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-celldetail'))!)
			.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		btn!.props.onClick();
		expect(condsOut).toEqual([[{ col: 'org', value: 7 }, { col: 'id', value: 2 }]]);
		expect(T.buildRowMention('c1', 'mydb', 'public', 'users', condsOut[0])).toBe('@row:c1/mydb/public/users/org=7&id=2');
		// 无主键：详情栏仍打开（看值），但无行 @ 按钮
		reactStub.reset();
		const noPk = openCell({
			...baseProps, kind: 'sqlite',
			schema: [{ name: 'id', dataType: 'int' }, { name: 'name', dataType: 'text', nullable: true }],
			onMentionRow: () => {},
		});
		const detail = noPk.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-celldetail'));
		expect(detail).toBeTruthy();
		expect(collect(detail!).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'))).toBeUndefined();
	});

	it('mongo 行取 _id；redis 不提供行 @ 入口', () => {
		reactStub.reset();
		const condsOut: any[] = [];
		const mongo = openCell({
			...baseProps, kind: 'mongodb', tableName: 'coll',
			preview: { columns: ['_id', 'name'], rows: [['64fa', 'x']], truncated: false },
			schema: [{ name: '_id', dataType: 'ObjectId' }, { name: 'name', dataType: 'string', nullable: true }],
			onMentionRow: (c: any) => condsOut.push(c),
		});
		const mBtn = collect(mongo.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-celldetail'))!)
			.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		mBtn!.props.onClick();
		expect(condsOut).toEqual([[{ col: '_id', value: '64fa' }]]);
		expect(T.buildRowMention('cm', 'mydb', null, 'coll', condsOut[0])).toBe('@row:cm/mydb/coll/_id=64fa');
		// redis：键级已有 @db:，行级无标识 → 无按钮
		reactStub.reset();
		const redis = openCell({
			...baseProps, kind: 'redis', tableName: 'user:1', tableType: 'hash',
			preview: { columns: ['key', 'field', 'value'], rows: [['user:1', 'name', '张三']], truncated: false },
			schema: [],
			onMentionRow: () => {},
		});
		const rDetail = redis.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-celldetail'));
		expect(rDetail).toBeTruthy();
		expect(collect(rDetail!).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'))).toBeUndefined();
	});

	it('主键值被截断/BLOB 时记号不可靠 → 不提供行 @ 入口', () => {
		reactStub.reset();
		const truncated = openCell({
			...baseProps, kind: 'mysql',
			preview: { columns: ['id', 'name'], rows: [['abc…[已截断]', 'x']], truncated: false },
			onMentionRow: () => {},
		});
		const tDetail = truncated.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-celldetail'));
		expect(collect(tDetail!).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'))).toBeUndefined();
		reactStub.reset();
		const blob = openCell({
			...baseProps, kind: 'mysql',
			preview: { columns: ['id', 'name'], rows: [['[BLOB 12 bytes]', 'x']], truncated: false },
			onMentionRow: () => {},
		});
		const bDetail = blob.find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-celldetail'));
		expect(collect(bDetail!).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'))).toBeUndefined();
	});

	it('BrowsePane 接线：预览点开单元格 → 详情栏 @ 插入 "@row:c1/mydb/t1/id=1 "（宿主链路还原完整记号）', async () => {
		const byUrl = new Map<string, unknown>([
			['databases', ['mydb']],
			['tables', [{ name: 't1', type: 'TABLE', comment: '' }]],
			['schema', [{ name: 'id', dataType: 'int', key: 'PRI' }, { name: 'name', dataType: 'varchar', nullable: true }]],
			['preview', { columns: ['id', 'name'], rows: [[1, '张三']], truncated: false }],
		]);
		fetchImpl = (async (url: string) => {
			const path = String(url);
			let data: unknown = [];
			if (path.includes('/databases')) data = byUrl.get('databases');
			else if (path.includes('/tables')) data = byUrl.get('tables');
			else if (path.includes('/search-tables')) data = [];
			else if (path.includes('/schema?')) data = byUrl.get('schema');
			else if (path.includes('/preview')) data = byUrl.get('preview');
			return { ok: true, text: () => Promise.resolve(JSON.stringify({ ok: true, data })) };
		}) as any;
		reactStub.reset();
		const host = makeHostCtx('s1');
		const props = {
			ctx: host.ctx, sessionId: 's1',
			conns: [{ id: 'c1', name: '主库', kind: 'mysql' }], projectPath: 'E:/proj',
			grants: [{ connId: 'c1', mode: 'ro' }],
			askConfirm: () => Promise.resolve(false), active: true, refreshTick: 0,
		};
		let pane = reactStub.render(T.BrowsePane, props);
		await flush();
		const btEl = collect(pane).find((e) => e.type === T.BrowseTree);
		const base = reactStub.mark();
		let tree = reactStub.renderNested(T.BrowseTree, btEl!.props, base);
		await flush();
		collect(tree).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-browse-treehead'))!.props.onClick();
		await flush();
		for (const w of ['mydb', 't1']) {
			tree = reactStub.renderNested(T.BrowseTree, btEl!.props, base);
			const row = collect(tree).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-treerow') && flatText(e).includes(w) && e.props.onClick);
			row!.props.onClick({ currentTarget: {} });
			await flush();
		}
		pane = reactStub.render(T.BrowsePane, props);
		await flush();
		pane = reactStub.render(T.BrowsePane, props); // schema/preview 就位
		await flush();
		// 切到数据预览分段
		const seg = collect(pane).find((e) => e.type === 'button' && e.props.role === 'tab' && flatText(e) === '数据预览');
		expect(seg, '缺结构/数据分段').toBeTruthy();
		seg!.props.onClick();
		pane = reactStub.render(T.BrowsePane, props);
		await flush();
		// 嵌套渲染 PreviewGrid（真实接线 props，含 onMentionRow）
		const gridEl = collect(pane).find((e) => e.type === T.PreviewGrid);
		expect(gridEl, '预览视图缺 PreviewGrid').toBeTruthy();
		expect(typeof gridEl!.props.onMentionRow).toBe('function');
		const gbase = reactStub.mark();
		let grid = reactStub.renderNested(T.PreviewGrid, gridEl!.props, gbase);
		const cell = collect(grid).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-cellbtn'));
		cell!.props.onClick();
		grid = reactStub.renderNested(T.PreviewGrid, gridEl!.props, gbase);
		const detail = collect(grid).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-celldetail'));
		const btn = collect(detail!).find((e) => typeof e.props.className === 'string' && e.props.className.includes('dbt-mention-btn'));
		expect(btn, '接线后详情栏缺行 @ 入口').toBeTruthy();
		btn!.props.onClick();
		expect(host.calls[0]!.text).toBe('@row:c1/mydb/t1/id=1 ');
		expect(host.calls[0]!.focused).toBe(true);
	});
});

/* ---------- apply() 注册 ---------- */

type Seat = { name: string; key: string; comp: any };

function makeApplyCtx(withConversation: boolean, withTriggers = false) {
	const state = {
		seats: [] as Seat[],
		rules: [] as any[],
		disposers: [] as Array<() => void>,
	};
	const ctx: any = {
		sidebarRightTabs: { register: () => () => {} },
		slots: {
			inject(_name: string, cb: () => any) {
				const dispose = cb();
				return typeof dispose === 'function' ? dispose : () => {};
			},
			register(entry: any, comp: any) {
				const seat: Seat = { name: entry.name, key: entry.key, comp };
				state.seats.push(seat);
				return () => {
					const i = state.seats.indexOf(seat);
					if (i >= 0) state.seats.splice(i, 1);
				};
			},
		},
		effect(fn: () => any, _label: string) {
			const dispose = fn();
			if (typeof dispose === 'function') state.disposers.push(dispose);
			return () => {};
		},
	};
	// uiConversation 是可选服务：官方契约（framework/service「Optional: omit inject and query with
	// ctx.get() at the use site」）下用 ctx.get() 在使用点查询——未声明 inject 的服务属性在 vendored
	// cordis 的 Context 代理上裸读取即抛 "cannot get property ... without inject"，桩不挂该属性，
	// 只按 get() 供数，回退到属性读取的写法在这里会直接拿不到服务。
	const conversation = withConversation ? {
		userText: {
			register(rule: any) {
				state.rules.push(rule);
				return () => {
					const i = state.rules.indexOf(rule);
					if (i >= 0) state.rules.splice(i, 1);
				};
			},
		},
	} : undefined;
	const sources: any[] = [];
	const inputTriggers = withTriggers ? {
		registerSource: (src: any) => {
			sources.push(src);
			return () => {
				const i = sources.indexOf(src);
				if (i >= 0) sources.splice(i, 1);
			};
		},
	} : undefined;
	ctx.get = (name: string) => {
		if (name === 'uiConversation') return conversation;
		if (name === 'inputTriggers') return inputTriggers;
		return undefined;
	};
	return { ctx, state, sources };
}

describe('apply() @db:/@col: 表字段引用管线注册', () => {
	it('宿主带 uiConversation：注册 db-mention 规则与 db-database/db-table/db-column/db-row 四个 chip 席位，且随 disposer 撤销', () => {
		const { ctx, state } = makeApplyCtx(true);
		mod.apply(ctx);
		expect(state.rules).toHaveLength(1);
		expect(state.rules[0].id).toBe('db-mention');
		const dbSeat = state.seats.find((s) => s.name === 'conversation.user.text.node' && s.key === 'db-database');
		const tableSeat = state.seats.find((s) => s.name === 'conversation.user.text.node' && s.key === 'db-table');
		const colSeat = state.seats.find((s) => s.name === 'conversation.user.text.node' && s.key === 'db-column');
		const rowSeat = state.seats.find((s) => s.name === 'conversation.user.text.node' && s.key === 'db-row');
		expect(dbSeat, '缺 db-database chip 席位').toBeTruthy();
		expect(tableSeat, '缺 db-table chip 席位').toBeTruthy();
		expect(colSeat, '缺 db-column chip 席位').toBeTruthy();
		expect(rowSeat, '缺 db-row chip 席位').toBeTruthy();
		expect(typeof dbSeat!.comp).toBe('function');
		expect(typeof tableSeat!.comp).toBe('function');
		expect(typeof colSeat!.comp).toBe('function');
		expect(typeof rowSeat!.comp).toBe('function');
		for (const dispose of state.disposers) dispose();
		expect(state.rules).toHaveLength(0);
		expect(state.seats).toHaveLength(0);
	});

	it('旧宿主无 uiConversation：不注册规则与 chip 席位（@db:/@col: 退化为普通文本）', () => {
		const { ctx, state } = makeApplyCtx(false);
		expect(() => mod.apply(ctx)).not.toThrow();
		expect(state.rules).toHaveLength(0);
		expect(state.seats.find((s) => s.name === 'conversation.user.text.node')).toBeUndefined();
	});

	it('宿主带 inputTriggers：注册 db 触发源（引用 chip 序列化 codec），随 disposer 撤销；无 inputTriggers 不注册', () => {
		withSource(() => {
			const { ctx, state, sources } = makeApplyCtx(true, true);
			mod.apply(ctx);
			expect(sources).toHaveLength(1);
			expect(sources[0]).toBe(T.DB_MENTION_SOURCE);
			for (const dispose of state.disposers) dispose();
			expect(sources).toHaveLength(0);
		});
		withSource(() => {
			const { ctx, state, sources } = makeApplyCtx(true, false);
			mod.apply(ctx);
			expect(sources).toHaveLength(0);
			for (const dispose of state.disposers) dispose();
		});
	});
});

describe('@ 入口样式契约（常显名前缀 + 紧凑图标钮）', () => {
	// 源码级断言（对齐 browse-layout.spec 的结构断言风格）：用户反馈「@ 应显示在表名前，
	// 而不是缀在表注释后面」，锁住三条不可回退的 CSS 契约
	it('常显：.dbt-rowactions 默认 inline-flex（@ 名前缀不再悬停浮现，浮现会令行内容横移）', () => {
		expect(src).toContain('.dbt-rowactions{display:inline-flex;flex:none;align-items:center;}');
		expect(src).not.toContain('.dbt-rowactions{display:none');
		expect(src).not.toContain('.dbt-browse-crumb:hover .dbt-rowactions');
	});

	it('紧凑图标钮：24px 命中区 + 14px @ 字形，配色走宿主 alias token（带插件变量回退）', () => {
		expect(src).toContain('.dbt-mention-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;');
		expect(src).toContain('color:var(--dsw-alias-label-tertiary,var(--dbt-text-secondary))');
		expect(src).toContain('color:var(--dsw-alias-label-primary,var(--dbt-text))');
	});

	it('引用 chip：官方引用 chip 同款——business 蓝文字、无边框、@ 标记 + 悬停淡色底（用户指定蓝链接样式）', () => {
		expect(src).toContain('.dbt-mention-chip{display:inline-flex;align-items:baseline;gap:3px;padding:0 4px;border-radius:var(--dsw-radius-sm,4px);');
		expect(src).toContain('color:var(--dsw-alias-state-business-primary,#3b82f6)');
		expect(src).not.toContain('border:1px solid rgba(127,127,127,.45)'); // 旧灰边框已废
		expect(src).toContain('@media (hover: hover){.dbt-mention-chip:hover{background:var(--dsw-alias-state-business-tertiary,#3b82f622);}}');
	});
});
