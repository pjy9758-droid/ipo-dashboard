import { describe, it, expect } from 'vitest';
import { normalizeName, classifyListingType, makeRecordId } from '../../collector/normalize';

describe('normalizeName', () => {
  it('ignores ㈜, 주식회사 and spaces', () =>
    expect(normalizeName('㈜에이비씨 ')).toBe(normalizeName('주식회사 에이비씨')));
  it('ignores (주) and letter case', () => expect(normalizeName('(주)ABC')).toBe(normalizeName('abc')));
  it('treats 기업인수목적 and 스팩 as the same word (DART vs KIND)', () =>
    expect(normalizeName('비엔케이제4호기업인수목적')).toBe(normalizeName('비엔케이제4호스팩')));
  it('keeps different companies apart', () =>
    expect(normalizeName('에이비씨')).not.toBe(normalizeName('에이비씨디')));
});

describe('classifyListingType', () => {
  it('재상장 (분할·합병 등) from the KIND 상장유형 칸', () => expect(classifyListingType('카카오', '재상장')).toBe('relisting'));
  it('spac by name', () => expect(classifyListingType('엔에이치스팩30호')).toBe('spac'));
  it('spac by 기업인수목적', () => expect(classifyListingType('하나기업인수목적10호')).toBe('spac'));
  it('reit by name', () => expect(classifyListingType('제이알글로벌리츠')).toBe('reit'));
  it('reit by 부동산투자회사', () => expect(classifyListingType('케이비부동산투자회사')).toBe('reit'));
  it('transfer from KIND hint', () => expect(classifyListingType('에이비씨', '이전상장')).toBe('transfer'));
  it('spac merger from KIND hint', () => {
    expect(classifyListingType('에이비씨', '스팩 소멸합병')).toBe('spac_merger');
    expect(classifyListingType('에이비씨', '스팩 존속합병')).toBe('spac_merger');
  });
  it('spac merger hint wins over spac-like name', () =>
    expect(classifyListingType('엔에이치스팩30호', '스팩 존속합병')).toBe('spac_merger'));
  it('general otherwise', () => {
    expect(classifyListingType('에이비씨', '신규상장')).toBe('general');
  });
});

describe('makeRecordId', () => {
  it('joins key and compact date', () => expect(makeRecordId('00566418', '2026-06-01')).toBe('00566418-20260601'));
});
