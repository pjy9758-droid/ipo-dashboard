import { describe, it, expect } from 'vitest';
import { classifyDisclosure, searchDisclosures, DISCLOSURE_KINDS } from '@/lib/disclosures';

describe('classifyDisclosure', () => {
  it('sorts report names into DART disclosure kinds', () => {
    expect(classifyDisclosure({ title: '분기보고서 (2026.09)' })).toBe('정기공시');
    expect(classifyDisclosure({ title: '[기재정정]사업보고서 (2025.12)' })).toBe('정기공시');
    expect(classifyDisclosure({ title: '주요사항보고서(유상증자결정)' })).toBe('주요사항보고');
    expect(classifyDisclosure({ title: '[발행조건확정]증권신고서(지분증권)' })).toBe('발행공시');
    expect(classifyDisclosure({ title: '증권발행실적보고서' })).toBe('발행공시');
    expect(classifyDisclosure({ title: '임원ㆍ주요주주특정증권등소유상황보고서' })).toBe('지분공시');
    expect(classifyDisclosure({ title: '주식등의대량보유상황보고서(일반)' })).toBe('지분공시');
    expect(classifyDisclosure({ title: '감사보고서 (2025.12)' })).toBe('외부감사관련');
    expect(classifyDisclosure({ title: '단일판매ㆍ공급계약체결', filer: '코스닥시장본부' })).toBe('거래소공시');
    expect(classifyDisclosure({ title: '대규모기업집단현황공시', rm: '공' })).toBe('공정위공시');
    expect(classifyDisclosure({ title: '주주명부폐쇄기간또는기준일설정' })).toBe('기타공시');
  });
  it('a filing DART marks as the exchange’s own (비고 유·코·넥·채) is 거래소공시, whatever its name', () => {
    for (const [title, rm] of [['단일판매ㆍ공급계약체결', '코'], ['주주명부폐쇄기간또는기준일설정', '유'], ['감사보고서제출', '코정'], ['증권발행결과(자율공시)', '넥']]) expect(classifyDisclosure({ title, filer: '다비오', rm })).toBe('거래소공시');
    expect(classifyDisclosure({ title: '주주총회소집공고', filer: '다비오' })).toBe('기타공시');
    expect(classifyDisclosure({ title: '감사보고서 (2025.12)', rm: '연' })).toBe('외부감사관련');
  });
  it('report names that belong to one kind win over the mark and over the exchange as a shareholder', () => {
    expect(classifyDisclosure({ title: '주요사항보고서(유상증자결정)', rm: '코' })).toBe('주요사항보고');
    expect(classifyDisclosure({ title: '[첨부정정][기재정정]주요사항보고서(전환사채권발행결정)' })).toBe('주요사항보고');
    expect(classifyDisclosure({ title: '주식등의대량보유상황보고서(일반)', filer: '한국거래소' })).toBe('지분공시');
  });
  it('kinds follow DART order', () => {
    expect(DISCLOSURE_KINDS).toEqual(['정기공시', '주요사항보고', '발행공시', '지분공시', '기타공시', '외부감사관련', '거래소공시', '공정위공시']);
  });
});

describe('searchDisclosures', () => {
  const rows = [
    { recordId: 'a', company: '빅웨이브로보틱스', rceptNo: '20261214900462', date: '2026-12-14', title: '주주명부폐쇄기간또는기준일설정' },
    { recordId: 'a', company: '빅웨이브로보틱스', rceptNo: '20260918000412', date: '2026-09-18', title: '증권발행실적보고서' },
    { recordId: 'b', company: '스트라드비젼', rceptNo: '20260617000168', date: '2026-06-17', title: '[발행조건확정]증권신고서(지분증권)' },
  ];
  it('newest first; filters by company name (spaces and case ignored) and kinds', () => {
    expect(searchDisclosures(rows, '', []).map(x => x.rceptNo)).toEqual(['20261214900462', '20260918000412', '20260617000168']);
    expect(searchDisclosures(rows, '빅웨이브 로보', []).length).toBe(2);
    expect(searchDisclosures(rows, '', ['발행공시']).map(x => x.company)).toEqual(['빅웨이브로보틱스', '스트라드비젼']);
    expect(searchDisclosures(rows, '스트라드', ['기타공시'])).toEqual([]);
  });
});

import { historyCompanies } from '@/lib/disclosures';
describe('historyCompanies (공시 검색에서 찾을 수 있는 회사)', () => {
  it('uses the IPO record name, else the name kept in the index; skips empty ones; 가나다 순', () => {
    const idx = { a: { through: '2026-12-21', n: 3 }, c00126380: { through: '2026-12-21', n: 900, name: '삼성전자' }, z: { through: '2026-12-21', n: 0, name: '빈회사' }, q: { through: '2026-12-21', n: 2 } };
    expect(historyCompanies(idx, new Map([['a', '가나바이오']]))).toEqual([
      { id: 'a', name: '가나바이오', n: 3 }, { id: 'c00126380', name: '삼성전자', n: 900 }]);
  });
});
