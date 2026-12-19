import { describe, it, expect } from 'vitest';
import { applyBriefThemes, type AiBrief } from '@/lib/ai-brief';

const brief = (themes: string[]) => ({ themes } as unknown as AiBrief);
describe('applyBriefThemes', () => {
  it('uses the AI themes for summarised companies and keeps the rest', () => {
    const info = { a: { t: ['반도체 장비'], s: '요약' }, b: { t: ['로봇'] } };
    expect(applyBriefThemes(info, { a: brief(['반도체 소재·부품']), c: brief([]) })).toEqual({
      a: { t: ['반도체 소재·부품'], s: '요약' }, b: { t: ['로봇'] }, c: { t: [] } });
  });
  it('a theme added after the summary was made is kept from the keyword rules', () => {
    const old = { themes: [], at: '2026-12-19' } as unknown as AiBrief;
    const newer = { themes: [], at: '2026-12-21' } as unknown as AiBrief;
    const info = { a: { t: ['신약 개발', '로봇'] }, b: { t: ['신약 개발'] } };
    expect(applyBriefThemes(info, { a: old, b: newer })).toEqual({ a: { t: ['신약 개발'] }, b: { t: [] } });
  });
});

