/**
 * SQL Server 认证配置（离线）：NTLM 显式域账号、host\INSTANCE 命名实例、冲突与非法值。
 *
 * 只验证「ResolvedConnection → 驱动池配置」这一段（测试机没有 SQL Server，也不需要它）：
 * createSqlserverAdapter 会立即 new ConnectionPool，用假驱动把 cfg 抓下来断言即可。
 * 依据 2026-12-11 的工作机探针报告（docs/probe-report.json，不入库）：tedious 在
 * authentication.options 下按 NetBIOS 域算 NTLM，域名必须是 LOGX 而非 UPN LOGX.WORK。
 */
import { describe, expect, it } from 'vitest';
import {
	createSqlserverAdapter,
	type SqlDriver,
	type SqlPool,
	type SqlQueryResult,
	type SqlRequest,
	type SqlTransaction,
} from '../../lib/adapters/sqlserver/index.js';
import type { ResolvedConnection } from '../../lib/adapters/types.js';

class FakeRequest implements SqlRequest {
	constructor(private readonly result: SqlQueryResult) {}
	input(): SqlRequest {
		return this;
	}
	async query(): Promise<SqlQueryResult> {
		return this.result;
	}
}

class FakePool implements SqlPool {
	constructor(readonly config: Record<string, unknown>) {}
	request(): SqlRequest {
		return new FakeRequest({ recordset: [], rowsAffected: [0] });
	}
	async connect(): Promise<unknown> {
		return this;
	}
	async close(): Promise<unknown> {
		return this;
	}
	on(): unknown {
		return this;
	}
}

function fakeDriver(pools: FakePool[]): SqlDriver {
	return {
		ConnectionPool: function (cfg: Record<string, unknown>) {
			const p = new FakePool(cfg ?? {});
			pools.push(p);
			return p;
		},
		Transaction: function (pool: SqlPool) {
			return { request: () => (pool as FakePool).request() } as unknown as SqlTransaction;
		},
		TYPES: {},
	} as unknown as SqlDriver;
}

/** 建适配器并返回抓到的首个池配置（配置错误在创建阶段就会抛出） */
async function cfgOf(conn: ResolvedConnection): Promise<Record<string, unknown>> {
	const pools: FakePool[] = [];
	await createSqlserverAdapter(conn, { driver: fakeDriver(pools) });
	expect(pools).toHaveLength(1);
	return pools[0]!.config;
}

const urlConn = (url: string): ResolvedConnection =>
	({ meta: { id: 'c', kind: 'sqlserver' }, url }) as unknown as ResolvedConnection;

const fieldConn = (fields: Record<string, unknown>): ResolvedConnection =>
	({ meta: { id: 'c', kind: 'sqlserver' }, fields }) as unknown as ResolvedConnection;

const ntlmOf = (cfg: Record<string, unknown>): Record<string, unknown> =>
	cfg.authentication as Record<string, unknown>;

const optionsOf = (cfg: Record<string, unknown>): Record<string, unknown> =>
	cfg.options as Record<string, unknown>;

describe('SQL Server：命名实例写在地址里（host\\INSTANCE）', () => {
	it('分字段：host 拆成 server + options.instanceName，端口不再参与解析', async () => {
		const cfg = await cfgOf(fieldConn({ host: 'srv-mssql-dev\\SQL2019', user: 'sa', password: 'p' }));
		expect(cfg.server).toBe('srv-mssql-dev');
		expect(optionsOf(cfg).instanceName).toBe('SQL2019');
	});

	it('URL：反斜杠写成 %5C 也能拆出实例名', async () => {
		const cfg = await cfgOf(urlConn('sqlserver://sa:p@srv-mssql-dev%5CSQL2019/db'));
		expect(cfg.server).toBe('srv-mssql-dev');
		expect(optionsOf(cfg).instanceName).toBe('SQL2019');
		expect(cfg.database).toBe('db');
	});

	it('URL：未编码的反斜杠不再报 Invalid URL，而是被当作实例名', async () => {
		const cfg = await cfgOf(urlConn('sqlserver://sa:p@srv-mssql-dev\\SQL2019/db'));
		expect(cfg.server).toBe('srv-mssql-dev');
		expect(optionsOf(cfg).instanceName).toBe('SQL2019');
	});

	it('实例写两处：host\\INSTANCE 与 ?instanceName= 同时出现时 fail-closed', async () => {
		await expect(
			cfgOf(urlConn('sqlserver://sa:p@srv%5CSQL2019/db?instanceName=SQL2019')),
		).rejects.toThrow(/重复指定了命名实例/);
	});

	it('非法实例形态（只有一侧）：host\\ 直接报错，不静默连默认实例', async () => {
		await expect(cfgOf(fieldConn({ host: 'srv\\' }))).rejects.toThrow(/命名实例写法非法/);
	});
});

describe('SQL Server：NTLM 显式域账号', () => {
	it('缺省仍是 SQL 登录：user/password 原样下发，不带 authentication', async () => {
		const cfg = await cfgOf(urlConn('sqlserver://sa:secret@h:1433/db'));
		expect(cfg.user).toBe('sa');
		expect(cfg.password).toBe('secret');
		expect(cfg.authentication).toBeUndefined();
		expect(optionsOf(cfg).instanceName).toBeUndefined();
	});

	it('URL：DOMAIN\\user + ?auth=ntlm → authentication.options（域大写、凭据不留在顶层）', async () => {
		const cfg = await cfgOf(urlConn('sqlserver://LOGX%5Caleksandr:secret@h:1433/db?auth=ntlm'));
		expect(ntlmOf(cfg)).toEqual({
			type: 'ntlm',
			options: { domain: 'LOGX', userName: 'aleksandr', password: 'secret' },
		});
		// NTLM 只走 authentication，顶层 user/password 必须清掉，避免两处凭据互相矛盾
		expect(cfg.user).toBeUndefined();
		expect(cfg.password).toBeUndefined();
	});

	it('URL：user@domain 写法，最后一个 @ 之前的整体是用户名', async () => {
		const cfg = await cfgOf(urlConn('sqlserver://aleksandr@logx:secret@h/db?auth=ntlm'));
		expect(ntlmOf(cfg).options).toMatchObject({ domain: 'LOGX', userName: 'aleksandr' });
	});

	it('分字段：auth=ntlm + DOMAIN\\user', async () => {
		const cfg = await cfgOf(
			fieldConn({ host: 'h', user: 'LOGX\\aleksandr', password: 'secret', auth: 'ntlm' }),
		);
		expect(ntlmOf(cfg).options).toMatchObject({ domain: 'LOGX', userName: 'aleksandr' });
	});

	it('显式 domain 覆盖登录名里的域（UPN realm → NetBIOS）', async () => {
		const cfg = await cfgOf(
			urlConn('sqlserver://aleksandr@logx.work:secret@srv%5CSQL2019/db?auth=ntlm&domain=LOGX'),
		);
		expect(ntlmOf(cfg).options).toMatchObject({ domain: 'LOGX', userName: 'aleksandr' });
		expect(optionsOf(cfg).instanceName).toBe('SQL2019');
	});

	it('NTLM 但推不出域：fail-closed 并给出可照做的写法', async () => {
		await expect(
			cfgOf(fieldConn({ host: 'h', user: 'aleksandr', password: 'p', auth: 'ntlm' })),
		).rejects.toThrow(/NTLM 认证需要域名/);
	});

	it('非法认证模式：只接受 sql / ntlm', async () => {
		await expect(cfgOf(fieldConn({ host: 'h', auth: 'kerberos' }))).rejects.toThrow(
			/认证模式取值非法/,
		);
	});
});
