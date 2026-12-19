import { describe, it, expect } from 'vitest';
import { applyBriefThemes, type AiBrief } from '@/lib/ai-brief';

const brief = (themes: string[]) => ({ themes } as unknown as AiBrief);
describe('applyBriefThemes', () => {
  it('uses the AI themes for summarised companies and keeps the rest', () => {
    const info = { a: { t: ['반도체 장비'], s: '요약' }, b: { t: ['로봇'] } };
    expect(applyBriefThemes(info, { a: brief(['반도체 소재·부품']), c: brief([]) })).toEqual({
      a: { t: ['반도체 소재·부품'], s: '요약' }, b: { t: ['로봇'] }, c: { t: [] } });
  });
});
