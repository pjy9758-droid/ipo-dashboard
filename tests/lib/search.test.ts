import { describe, it, expect } from 'vitest';
import { buildSearchIndex, searchCompanies } from '@/lib/search';
import { rec } from '../helpers/record';

const T = '2026-12-18';
const rs = [
  rec({ id: 'el', name: '엘리스', market: 'KOSDAQ', dates: { listing: '2026-10-20' }, offer: { underwriters: ['미래에셋증권'] } }),
  rec({ id: 'ell', name: '엘리스그룹', market: 'KOSDAQ', dates: { preReviewFiled: '2026-11-02' }, offer: { underwriters: ['한국투자증권'] } }),
  rec({ id: 'yu', name: '유캐스트', market: 'KOSDAQ', dates: { listing: '2026-11-30' }, offer: { underwriters: ['유진투자증권(주)'] } }),
  rec({ id: 'old', name: '스마트엘리스', market: 'KOSPI', dates: { listing: '2019-05-02' }, offer: { underwriters: ['NH투자증권'] } }),
];

describe('buildSearchIndex', () => {
  it('keeps what a search result needs: name, market, stage, key date and lead brokers', () => {
    const ix = buildSearchIndex(rs, T);
    expect(ix.find(x => x.id === 'el')).toEqual({ id: 'el', n: '엘리스', m: '코스닥', s: '상장', d: '2026-10-20', b: ['미래'] });
    expect(ix.find(x => x.id === 'ell')).toMatchObject({ s: '예비심사 중', d: '2026-11-02' });
  });
});

describe('searchCompanies', () => {
  const ix = buildSearchIndex(rs, T);
  it('puts names that start with the query first, then names that contain it, newest first', () => {
    expect(searchCompanies(ix, '엘리스').map(x => x.id)).toEqual(['ell', 'el', 'old']);
  });
  it('ignores spaces and letter case', () => {
    expect(searchCompanies(ix, ' 유 캐스트 ').map(x => x.id)).toEqual(['yu']);
  });
  it('finds companies by lead broker after name matches', () => {
    expect(searchCompanies(ix, '유진').map(x => x.id)).toEqual(['yu']);
  });
  it('증권사는 정식 이름으로도, 옛 이름으로도 찾는다', () => {
    for (const [q, id] of [['한국투자증권', 'ell'], ['한국투자', 'ell'], ['미래에셋증권', 'el'], ['NH투자증권', 'old'], ['엔에이치투자증권', 'old'], ['유진투자증권(주)', 'yu']]) expect(searchCompanies(ix, q).map(x => x.id), q).toEqual([id]);
    expect(searchCompanies(ix, '삼성증권')).toEqual([]); expect(searchCompanies(ix, '투자증권')).toEqual([]);
  });
  it('puts SPACs after real companies so a broker search shows its deals first', () => {
    const ix2 = buildSearchIndex([...rs,
      rec({ id: 'sp', name: '유진스팩10호', listingType: 'spac', dates: { listing: '2026-12-10' }, offer: { underwriters: ['유진투자증권'] } })], T);
    expect(searchCompanies(ix2, '유진').map(x => x.id)).toEqual(['yu', 'sp']);
    expect(searchCompanies(ix2, '유진스팩').map(x => x.id)).toEqual(['sp']);
  });
  it('returns nothing for an empty query and at most the limit', () => {
    expect(searchCompanies(ix, '  ')).toEqual([]);
    expect(searchCompanies(ix, '엘', 2)).toHaveLength(2);
  });
});

describe('옛 이름으로 찾기', () => {
  it('finds a renamed company by its former name', () => {
    const ix = buildSearchIndex([rec({ id: 'h', name: '하이브', formerNames: ['빅히트'], dates: { listing: '2020-10-15' } } as never)], '2026-12-22');
    expect(searchCompanies(ix, '빅히트').map(x => x.n)).toEqual(['하이브']);
    expect(ix[0].f).toEqual(['빅히트']);
  });
});
