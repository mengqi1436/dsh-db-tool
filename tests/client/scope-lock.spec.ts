/**
 * 数据锁客户端契约：浏览分页的锁内表门控、授权卡片范围编辑器、i18n 中英双份。
 * 与 preview-pager.spec 同款源码结构断言 + 渲染桩覆盖分页门控分支。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '../../client/client.js'), 'utf8');

describe('数据锁 UI 源码契约', () => {
  it('锁内表分页门控：sel.table.locked 驱动 footer 与字段筛选显隐', () => {
    expect(src).toContain('sel.table.locked');
    expect(src).toContain('locked !== "sample"'); // 抽样表禁用字段筛选（日期/cap 表可筛选）
    expect(src).toContain('lockedPagerHint');
    // cap 表（范围内无规则表）徽标走 lockedBadge 分支（与日期/抽样三态并列）
    expect(src).toContain('locked === "sample" ? "lockedSampleBadge" : "lockedBadge"');
  });

  it('范围编辑器：PUT /grants 携 dataScope；all 显式清锁；Redis 拦截提示', () => {
    expect(src).toContain('dataScope: { level: "all" }');
    expect(src).toContain('mode, dataScope }');
    expect(src).toContain('scopeRedisUnsupported');
    expect(src).toContain('scopeEditHint');
  });

  it('三级读取范围：库/模式(schema)/表逐级 全部数据/部分数据 chips；表条目显式携带 mode', () => {
    // 库/模式/表三层均渲染 full/partial 双 chip，setMode 互斥清规则
    expect(src).toContain('setMode("dbMode", db, true)');
    expect(src).toContain('setMode("sMode", sk, true)');
    expect(src).toContain('setMode("tblMode", k, true)');
    // 保存组装：schema 键 = "db.schema"；表条目 { name, mode }；full 才落 databaseModes/schemaModes
    expect(src).toContain('tables[db + "." + s] = list');
    expect(src).toContain('mode: draft.tblMode[k] === "full" ? "full" : "partial"');
    expect(src).toContain('if (draft.dbMode[db] === "full") databaseModes[db] = "full"');
    expect(src).toContain('schemaModes[db + "." + s] = "full"');
    // 模式层（schema）仅三层命名 kind 展开
    expect(src).toContain('HAS_SCHEMAS[conn.kind] === true');
  });

  it('锁规则保存：日期窗口（days/from/to 二选一）与抽样规则组装', () => {
    expect(src).toContain('sampleRules.push({ database: db, table: tb })');
    expect(src).toContain('rec.days = Number(draft.days[k])');
  });

  it('i18n 中英双份键齐全（locked 徽标 + scope 编辑器 + 三级读取范围）', () => {
    for (const key of ['scopeSegLabel', 'scopeAll', 'scopeScoped', 'scopeRuleDate', 'scopeRuleSample', 'scopeDateColumn', 'scopeDaysPlaceholder', 'lockedBadge', 'lockedDateBadge', 'lockedSampleBadge', 'lockedPagerHint', 'scopeModeFull', 'scopeModePartial', 'scopeSchemaLabel', 'scopeSchemaHint']) {
      const re = new RegExp('\\b' + key + ':');
      expect(src.split(re).length - 1).toBe(2); // zh + en 各一次
    }
  });

  it('范围编辑器布局契约：展开卡片独占整行（:has 提升网格跨列），chips 用真实主题 token 且 aria-pressed', () => {
    // 展开态 promote：授权卡占满卡片网格整行，编辑器内容不再挤在 200px 窄卡里
    expect(src).toContain('.dbt-conncards>.dbt-conncard:has(.dbt-scope-open){grid-column:1/-1;}');
    expect(src).toContain('className: open ? "dbt-scope-open" : undefined');
    // 展开体为内嵌面板（surface-strong 圆角），不再是裸 borderTop 分隔
    expect(src).toContain('background: "var(--dbt-surface-strong)", borderRadius: "var(--dbt-radius-ctrl)", padding: 8');
    // chips 为 toggle 按钮（aria-pressed），配色走真实主题 token
    expect(src).toContain('"aria-pressed": active');
    expect(src).toContain('"var(--dbt-accent, #4f8ef7)"');
    // 不存在的 token 全量清除（恒走 fallback、不随主题的旧写法）
    expect(src.includes('--dbt-primary')).toBe(false);
    expect(src.includes('--dbt-border')).toBe(false);
  });
});
