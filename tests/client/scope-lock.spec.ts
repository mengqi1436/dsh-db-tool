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

  it('锁规则保存：日期窗口（days/from/to 二选一）与抽样规则组装', () => {
    expect(src).toContain('sampleRules.push({ database: db, table: tb })');
    expect(src).toContain('rec.days = Number(draft.days[k])');
  });

  it('i18n 中英双份键齐全（locked 徽标 + scope 编辑器）', () => {
    for (const key of ['scopeSegLabel', 'scopeAll', 'scopeScoped', 'scopeRuleDate', 'scopeRuleSample', 'scopeDateColumn', 'scopeDaysPlaceholder', 'lockedBadge', 'lockedDateBadge', 'lockedSampleBadge', 'lockedPagerHint']) {
      const re = new RegExp('\\b' + key + ':');
      expect(src.split(re).length - 1).toBe(2); // zh + en 各一次
    }
  });
});
