import { describe, it, expect } from 'vitest';
import { nameAnchor, relatedDeals, EMPTY_DEAL_FILTER } from '@/lib/pitch';
import { rec } from '../helpers/record';
const T = '2026-12-23', L = (id: string, listing: string, industry?: string) => rec({ id, name: id, dates: { listing }, financials: industry ? { industry } : undefined });
const mds = L('엠디에스코리아', '2026-12-23', '기타 식품 제조업');
const rs = [mds, L('푸드나무', '2018-10-04', '통신 판매업'), L('에스앤디', '2021-09-01', '기타 식품 제조업'), L('반도체사', '2025-01-01', '전자부품 제조업'), L('바이오사', '2025-02-01')];
const info = { 엠디에스코리아: { t: ['K-푸드'] }, 푸드나무: { t: ['K-푸드'] }, 반도체사: { t: ['반도체 소재'] } };

describe('nameAnchor: 검색어가 회사 이름인가', () => {
  it('takes the exact name, or the only company whose name starts with it', () => {
    expect(nameAnchor(rs, '엠디에스코리아')?.id).toBe('엠디에스코리아'); expect(nameAnchor(rs, ' 엠디에스 ')?.id).toBe('엠디에스코리아');
    expect(nameAnchor([L('아티스트컴퍼니', '2020-01-01')], '아티스트')).toBeUndefined();   // 테마 낱말은 업종 검색이다
    for (const q of ['', '식품', '의약', '엠']) expect(nameAnchor(rs, q)).toBeUndefined();
  });
  it('of two records with one name takes the listed one', () => {
    expect(nameAnchor([rec({ id: 'old', name: '가나다', dates: { preReviewFiled: '2020-01-01' } }), L('x', '2024-01-01'), { ...L('new', '2023-01-01'), name: '가나다' }], '가나다')?.id).toBe('new');
  });
});

describe('relatedDeals: 비슷한 회사들', () => {
  const go = (f = {}, ai: { id: string; reason: string }[] = []) => relatedDeals(rs, mds, { ...EMPTY_DEAL_FILTER, from: 2024, q: '엠디에스코리아', ...f }, T, info, ai).map(x => `${x.r.id}:${x.why}`);
  it('AI picks first, then the same theme, then the same industry, over every year, without the company itself', () => {
    expect(go()).toEqual(['푸드나무:같은 테마 K-푸드', '에스앤디:같은 업종 기타 식품 제조업']);
    expect(go({}, [{ id: '에스앤디', reason: '소스를 만드는 식품 회사' }])).toEqual(['에스앤디:소스를 만드는 식품 회사', '푸드나무:같은 테마 K-푸드']);
  });
  it('when fewer than five are found, recent deals of the same sector follow, up to ten in all', () => {
    const many = Array.from({ length: 14 }, (_, i) => L(`IT${i}`, `2024-01-${String(i + 10)}`)), a = L('플리토', '2019-07-17');
    const sec = Object.fromEntries([...many, a].map(r => [r.id, 'IT·소프트웨어']));
    const out = relatedDeals([a, mds, ...many], a, EMPTY_DEAL_FILTER, T, {}, [], sec);
    expect(out).toHaveLength(10); expect(out[0]).toEqual({ r: many[13], why: '같은 분야 IT·소프트웨어' });
  });
  it('the other filters still hold', () => { expect(go({ markets: ['KOSPI'] })).toEqual([]); });
});
