import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseMergers, listingDay, partnerDecision } from '../../collector/sources/spac-mergers';
const F = JSON.parse(readFileSync('tests/fixtures/dart/spac-mergers.json', 'utf-8'));
const one = (n: string) => parseMergers(F[n].corp, F[n].mg)[0];

describe('parseMergers: 스팩합병 증권신고서', () => {
  it('SPAC survives: partner, price per share, exchange ratio, company value and dates', () => {
    expect(one('이노인스트루먼트')).toEqual({ co: '이노인스트루먼트', spac: '엔에이치기업인수목적5호', keep: 'spac', corpCode: '01065679', rcept: '20170221000166', coPrice: 135616, spacPrice: 1985, ratio: 68.320403,
      value: 184437760000, newShares: 92915748, board: '2016-11-18', meeting: '2017-03-21', merged: '2017-04-24', auditor: '인덕회계법인' });
  });
  it('the company survives (소멸합병): the price is its own, the ratio is what one SPAC share gets', () => {
    expect(one('사피엔반도체')).toMatchObject({ co: '사피엔반도체', spac: '하나머스트7호기업인수목적', keep: 'co', coPrice: 15330, spacPrice: 2000, ratio: 0.1304648, newShares: 561520, merged: '2024-01-24' });
  });
  it('a filing that states only the ratio still gives the survivor price, and the other one is worked out from the ratio', () => {
    expect(one('비스토스')).toMatchObject({ keep: 'co', coPrice: 1860, spacPrice: 2000, ratio: 1.0752688 });
  });
  it('common and preferred shares are added up', () => { expect(one('휴럼')).toMatchObject({ coPrice: 12300, spacPrice: 2000, newShares: 23372521 + 3960015 }); });
  it('mergers without a SPAC are ignored', () => {
    const g = structuredClone(F['사피엔반도체'].mg); for (const x of g.group[2].list) x.cmpnm = '(주)아무회사'; expect(parseMergers('1', g)).toEqual([]);
  });
  it('listing day of the new shares comes from the merger decision that names the same partner', () => {
    expect(listingDay('이노인스트루먼트', F['이노인스트루먼트'].dec)).toBe('2017-05-08');
    expect(listingDay('휴럼', F['휴럼'].dec)).toBe('2021-07-27'); expect(listingDay('다른회사', F['휴럼'].dec)).toBeUndefined();
  });
});

import { parseKindMerger } from '../../collector/sources/spac-mergers';
describe('parseKindMerger: KIND 스팩합병 상세', () => {
  const k = (n: string) => parseKindMerger(readFileSync(`tests/fixtures/kind/spac-merger-${n}.html`, 'utf-8'));
  it('SPAC survives: the day the merger shares were listed, and the overview of the company, not of the SPAC', () => {
    expect(k('20161104000026')).toEqual({ listing: '2017-05-08', profile: { ceo: '진쑨', address: '인천광역시 연수구 송도미래로 30 송도스마트밸리 E동 2206호', companyType: '이노비즈', founded: '2007-02-14', employees: 59, largestHolder: '조봉일', largestHolderPct: 65, faceValue: 500, auditor: '삼일회계법인' }, industry: '통신 및 방송 장비 제조업' });
  });
  it('the company survives', () => { expect(k('20251112001225')).toMatchObject({ listing: '2026-06-10', profile: { ceo: '민남홍', homepage: 'www.semi-ts.com', largestHolder: '민남홍' }, industry: '특수 목적용 기계 제조업' }); });
  it('a page of another shape is an error, not an empty result', () => { expect(() => parseKindMerger('<html></html>')).toThrow(); });
  it('reads a filing that misspells 기업인수목적', () => {
    const g = structuredClone(F['이노인스트루먼트'].mg); for (const x of g.group[2].list) x.cmpnm = x.cmpnm.replace('기업인수목적', '기업인주목적');
    expect(parseMergers('1', g)[0].spac).toBe('엔에이치기업인수목적5호');
  });
});

import { parseDecision } from '../../collector/sources/spac-mergers';
describe('parseDecision: 증권신고서 주요정보가 없는 곳은 회사합병 결정에서', () => {
  const D = JSON.parse(readFileSync('tests/fixtures/dart/spac-merger-decisions.json', 'utf-8'));
  it('SPAC survives', () => {
    expect(parseDecision('01166109', D['예선테크'][0])).toEqual({ co: '예선테크', spac: '케이비제10호기업인수목적', keep: 'spac', corpCode: '01166109', rcept: '20190626000392', coPrice: 8100, spacPrice: 2000, ratio: 4.05,
      newShares: 26000440, board: '2019-04-03', meeting: '2019-07-25', merged: '2019-09-03', listing: '2019-09-11', auditor: '한미회계법인' });
  });
  it('the company survives, though the SPAC filed it', () => {
    expect(parseDecision('01286476', D['알에프시스템즈'][0])).toMatchObject({ co: '알에프시스템즈', spac: '교보12호기업인수목적', keep: 'co', corpCode: '01286476', coPrice: 6107, spacPrice: 2000, ratio: 0.327493, merged: '2024-10-29' });
  });
  it('a merger without a SPAC is left out', () => { expect(parseDecision('1', { ...D['예선테크'][0], mg_mth: '갑㈜가 을㈜를 흡수합병' })).toBeUndefined(); });
});

import { READ_BY_HAND } from '../../collector/sources/spac-mergers';
describe('원문에서 옮긴 유니맥스정보시스템', () => {
  it('price, ratio, new shares and value agree with each other', () => {
    const m = READ_BY_HAND[0]; expect(m.co).toBe('유니맥스정보시스템');
    expect(m.coPrice! / m.spacPrice!).toBeCloseTo(m.ratio!, 6); expect(Math.floor((m.value! / m.coPrice!) * m.ratio!)).toBe(m.newShares);
  });
});

describe('partnerDecision: 합병 결정 공시의 상대 회사 실적과 신주 상장일', () => {
  const D = JSON.parse(readFileSync('tests/fixtures/dart/spac-merger-decisions.json', 'utf-8')), all = (Array.isArray(D) ? D : Object.values(D)).flat() as Record<string, string>[];
  it('매출, 순이익, 자기자본을 백만원으로, 상장일과 함께 읽는다. 정정본이 있으면 최신 것', () => {
    const x = all.find(y => /예선테크/.test(y.mgptncmp_cmpnm))!;
    expect(partnerDecision('예선테크', [x])).toEqual({ listing: '2019-09-11', last: { revenue: 29336, netIncome: 1993, equity: 11585 } });
    expect(partnerDecision('예선테크', [x, { ...x, rcept_no: '20190701000001', mgsc_nstklstprd: '2019년 09월 20일' }])!.listing).toBe('2019-09-20');
  });
  it('적자는 음수, 적지 않은 값은 비운다. 다른 회사의 결정은 쓰지 않는다', () => {
    const x = { rcept_no: '1', mgptncmp_cmpnm: '주식회사 가나', rbsnfdtl_sl: '1,000,000,000', rbsnfdtl_nic: '(2,500,000,000)', rbsnfdtl_teqt: '-', mgsc_nstklstprd: '-' };
    expect(partnerDecision('가나', [x])).toEqual({ last: { revenue: 1000, netIncome: -2500 } }); expect(partnerDecision('가나', [{ ...x, rbsnfdtl_nic: '-2,500,000,000' }])!.last!.netIncome).toBe(-2500);
    expect(partnerDecision('다라', [x])).toBeUndefined();
  });
});
