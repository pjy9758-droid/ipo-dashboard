import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyHeld, bulkPriceTells, changedValues, guardValues, judge, type Confirmed } from '@/lib/guard';
import { loadRecords } from '@/lib/data';
import { rec } from '../helpers/record';

const one = (over: object = {}) => rec({ id: 'a', name: '가', listingType: 'general', dates: { registrationFiled: '2025-01-02', listing: '2025-03-20' },
  offer: { underwriters: [], finalPrice: 10000, amountKrw: 1e10, priceBandLow: 9000, priceBandHigh: 11000 }, results: { institutionalCompetition: 951.5, lockupRatio: .1974, retailCompetition: 1397.2 },
  prices: { firstDayClose: 24000, month1: 42000, latest: 18000, latestDate: '2026-12-30' }, ...over });

describe('applyHeld: 이상한 값만 비우기', () => {
  it('걸린 칸만 비우고 나머지는 그대로 둔다', () => {
    const r = applyHeld([one()], { a: { retail: { why: '검산과 다름' } } })[0];
    expect(r.results).toEqual({ institutionalCompetition: 951.5, lockupRatio: .1974 }); expect(r.offer.finalPrice).toBe(10000);
  });
  it('앞서 확인한 값이 있으면 그 값을 보여 준다', () => {
    const r = applyHeld([one()], { a: { ic: { why: '바뀜', keep: [900] }, first: { why: '바뀜', keep: [1] } } })[0];
    expect(r.results.institutionalCompetition).toBe(900); expect(r.prices.firstDayClose).toBe(20000);   // 수익률 +100%로 적어 둔다
  });
  it('수수료가 걸리면 인수인별 금액은 두고 수수료만 비운다', () => {
    const r = applyHeld([one({ offer: { underwriters: [], finalPrice: 10000, amountKrw: 1e10, syndicate: [{ name: 'A', shares: 1e6, amount: 1e10, fee: 3e8 }] } })], { a: { fee: { why: 'x' } } })[0];
    expect(r.offer.syndicate).toEqual([{ name: 'A', shares: 1e6, amount: 1e10 }]);
  });
  it('걸린 것이 없으면 같은 기록을 돌려준다', () => { const r = one(); expect(applyHeld([r], {})[0]).toBe(r); });
});

describe('changedValues: 확인된 값이 갑자기 바뀌면', () => {
  const seen: Confirmed = { a: guardValues(one()) }, T = '2027-01-01';
  it('그대로면 조용하다', () => expect(changedValues([one()], seen, T)).toEqual([]));
  it('바뀐 값과 사라진 값을 잡고 앞 값을 돌려준다', () => {
    const x = changedValues([one({ results: { institutionalCompetition: 1, lockupRatio: .1974 } })], seen, T);
    expect(x.map(p => [p.field, p.keep])).toEqual([['ic', [951.5]], ['retail', [1397.2]]]);
    expect(x[0].what).toBe('기관경쟁률이 951.5에서 1로 바뀜'); expect(x[1].what).toBe('일반경쟁률 1,397.2이 사라짐');
  });
  it('액면분할처럼 주가와 공모가가 함께 조정되면 수익률이 같으니 걸리지 않는다', () =>
    expect(changedValues([one({ prices: { adjOfferPrice: 2000, firstDayClose: 4800, month1: 8400, latest: 3600 } })], seen, T)).toEqual([]));
  it('상장한 지 두 달이 안 된 회사는 값이 아직 정해지는 중이라 보지 않는다', () =>
    expect(changedValues([one({ dates: { listing: '2026-12-20' }, results: {} })], seen, T)).toEqual([]));
});

describe('bulkPriceTells: 휴장일에 받은 주가', () => {
  const many = (same: number) => Array.from({ length: 40 }, (_, i) => one({ id: `x${i}`, prices: { firstDayClose: 24000, latest: i < same ? 24000 : 18000 } }));
  it('현재가가 첫날 종가와 똑같은 회사가 무더기면 그 현재가를 비운다', () => { const x = bulkPriceTells(many(30), '2027-01-01'); expect(x).toHaveLength(30); expect(x[0].field).toBe('latest'); });
  it('한두 곳은 우연이다', () => expect(bulkPriceTells(many(2), '2027-01-01')).toEqual([]));
});

describe('judge: 무엇을 비우고 무엇을 확인된 값으로 적을지', () => {
  const T = '2027-01-01';
  it('어긋난 칸은 비우고, 확인된 값으로 적지 않는다', () => {
    const x = judge([one()], [{ id: 'a', name: '가', what: '일반경쟁률 어긋남', hide: 'retail' }, { name: '나', what: '날짜 어긋남' }], {}, T);
    expect(x.held).toEqual({ a: { retail: { why: '일반경쟁률 어긋남' } } }); expect(x.confirmed.a.retail).toBeUndefined(); expect(x.confirmed.a.ic).toEqual([951.5]);
    expect(x.problems.map(p => p.what)).toEqual(['일반경쟁률 어긋남 (확인될 때까지 비움)', '날짜 어긋남']);
  });
  it('갑자기 바뀐 값은 앞 값을 지키고, 적어 둔 값도 그대로 둔다', () => {
    const x = judge([one({ results: { institutionalCompetition: 1, lockupRatio: .1974, retailCompetition: 1397.2 } })], [], { a: guardValues(one()) }, T);
    expect(x.held).toEqual({ a: { ic: { why: '기관경쟁률이 951.5에서 1로 바뀜', keep: [951.5] } } }); expect(x.confirmed.a.ic).toEqual([951.5]);
    expect(x.problems.map(p => p.what)).toEqual(['기관경쟁률이 951.5에서 1로 바뀜 (앞 값을 그대로 보여 줌)']);
  });
  it('상장 두 달이 안 된 회사는 아직 적지 않는다', () => expect(judge([one({ dates: { listing: '2026-12-20' } })], [], {}, T).confirmed).toEqual({}));
});

it.skipIf(process.env.SKIP_DATA_CHECK)('화면의 값이 모두 확인해 둔 값과 같다 (일부러 고쳤으면 npm run confirm)', () => {
  const seen = JSON.parse(readFileSync('data/confirmed.json', 'utf-8')) as Confirmed;
  expect(changedValues(loadRecords({ held: false }), seen, '2027-01-02').map(x => `${x.name}: ${x.what}`)).toEqual([]);
});
