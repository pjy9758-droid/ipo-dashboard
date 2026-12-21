import { describe, it, expect } from 'vitest';
import { trackLabel } from '@/lib/format';
import { rec } from '../helpers/record';

describe('trackLabel', () => {
  it('general listings show their track; other listing types show the type', () => {
    expect(trackLabel(rec({ track: 'tech' }))).toBe('기술특례');
    expect(trackLabel(rec({ track: 'general' }))).toBeUndefined();   // 특례 문구가 없어 짐작한 '일반'은 표시하지 않음
    expect(trackLabel(rec({ track: 'growth' }))).toBe('성장성 추천');
    expect(trackLabel(rec({ listingType: 'spac', track: 'general' }))).toBe('스팩');
    expect(trackLabel(rec({}))).toBeUndefined();
  });
});

describe('valuation method names', () => {
  it('drops the parenthetical note so one method has one name', async () => {
    const { valuationText, canonModel } = await import('@/lib/format');
    expect(canonModel('PER(주가수익비율)')).toBe('PER');
    expect(canonModel(' EV / EBITDA ')).toBe('EV/EBITDA');
    expect(valuationText({ model: 'PER(주가수익비율)', multiple: 12.34 })).toMatchObject({ main: 'PER', sub: '12.3배' });
  });
});

import { gwaWa } from '@/lib/format';
describe('gwaWa (과/와)', () => {
  it('picks 과 after a final consonant and 와 after a vowel', () => {
    expect(gwaWa('디티에스')).toBe('와');
    expect(gwaWa('삼성전자')).toBe('와');
    expect(gwaWa('케이뱅크')).toBe('와');
    expect(gwaWa('엘지씨엔에스')).toBe('와');
    expect(gwaWa('한텍')).toBe('과');
    expect(gwaWa('에이피알')).toBe('과');
  });
  it('falls back to 과(와) when the name ends in a non-Korean letter', () => {
    expect(gwaWa('LG CNS')).toBe('과(와)');
  });
});

import { reasonWithoutName } from '@/lib/format';
describe('reasonWithoutName', () => {
  it('drops a leading "회사명:" the AI repeated', () => {
    expect(reasonWithoutName('엔켐: 이차전지 전해액 제조사', '엔켐')).toBe('이차전지 전해액 제조사');
    expect(reasonWithoutName('엔켐 : 전해액', '엔켐')).toBe('전해액');
    expect(reasonWithoutName('엔켐은 전해액 회사', '엔켐')).toBe('엔켐은 전해액 회사');
    expect(reasonWithoutName('전해액 회사', '엔켐')).toBe('전해액 회사');
  });
});
