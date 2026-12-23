import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseMergers, listingDay } from '../../collector/sources/spac-mergers';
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

import { firstDayWith } from '../../collector/sources/spac-mergers';
describe('firstDayWith: 신주가 실제로 상장된 날', () => {
  const shares = (d: string) => (['2021-07-24', '2021-07-25'].includes(d) ? undefined : new Map([['353190', { close: 1, shares: d >= '2021-07-27' ? 31642536 : 4310000 }]]));   // 주말은 빈 표
  it('finds the first trading day on which the share count includes the new shares, in few calls', async () => {
    let n = 0; const t = async (d: string) => { n++; return shares(d); };
    expect(await firstDayWith('353190', '2021-07-13', '2021-09-13', 20000000, t)).toBe('2021-07-27'); expect(n).toBeLessThan(14);
  });
  it('a company that first appears on the board counts from its first day; none if it never happens or had already happened', async () => {
    expect(await firstDayWith('999', '2021-07-13', '2021-09-13', 1, async d => new Map(d >= '2021-08-02' ? [['999', { close: 1, shares: 5 }]] : [['1', { close: 1, shares: 5 }]]))).toBe('2021-08-02');
    expect(await firstDayWith('353190', '2021-07-13', '2021-09-13', 99999999, async d => shares(d))).toBeUndefined();
    expect(await firstDayWith('353190', '2021-07-28', '2021-09-13', 20000000, async d => shares(d))).toBeUndefined();
  });
});
