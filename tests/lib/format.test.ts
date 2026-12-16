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
