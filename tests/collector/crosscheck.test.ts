import { readFileSync } from 'node:fs';
import { loadRecords } from '@/lib/data';
import { describe, it, expect } from 'vitest';
import { checkDemand, checkFees, checkFloat, checkPrices, checkValuation, checkBids, checkRetail, checkReports, checkValues, crossCheck, isIpoFiling } from '../../collector/sources/crosscheck';
import { rec } from '../helpers/record';

describe('crossCheck (DART, 거래소 목록과 맞대기)', () => {
  const row = (rceptNo: string, name: string, reportName = '증권신고서(지분증권)', corpCls = 'E') => ({ corpCode: name, name, rceptNo, reportName, corpCls, filed: `${rceptNo.slice(0, 4)}-${rceptNo.slice(4, 6)}-${rceptNo.slice(6, 8)}` });
  const ok = (id: string, name: string, dates: object, x: object = {}) => rec({ id, name, listingType: 'general', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-06-01', reviewResult: '2026-10-01', ...dates }, ...x } as never);
  const F = '2025-01-01';
  it('finds an approved company whose filing is in DART but not on the site', () => {
    const x = crossCheck([ok('a', '빠진사', {}), ok('b', '있는사', { registrationFiled: '2026-11-02' })], [row('20261124000001', '빠진사'), row('20261102000001', '있는사')], [], F);
    expect(x.problems).toEqual([{ name: '빠진사', what: '신고서 2026-11-24 제출(DART), 사이트에는 없음' }]); expect(x.filings).toBe(2);
  });
  it('does not complain about withdrawn filings, companies not under review, or filings before the request', () => {
    expect(crossCheck([ok('a', '철회사', {}), ok('c', '전사', {})], [row('20261101000001', '철회사'), row('20261110000001', '철회사', '철회신고서'), row('20261101000002', '남의사'), row('20260101000001', '전사')], [], F).problems).toEqual([]);
  });
  it('a rights issue after listing is not a missing filing', () => {
    expect(crossCheck([ok('a', '상장사', { registrationFiled: '2026-10-05', listing: '2026-11-20' })], [row('20261005000001', '상장사'), row('20261201000001', '상장사', '증권신고서(지분증권)', 'K')], [], F).problems).toEqual([]);
  });
  it('finds a listed company missing from the site, or with a listing day more than a week off', () => {
    const corps = [{ name: '새상장', code: '000001', listed: '2026-11-11' }, { name: '다른날', code: '000002', listed: '2026-11-11' }, { name: '같은날', code: '000003', listed: '2026-11-11' }, { name: '옛상장', code: '000004', listed: '2020-01-01' }];
    const x = crossCheck([ok('d', '다른날', { registrationFiled: '2026-10-05', listing: '2026-10-11' }), ok('e', '옛이름', { registrationFiled: '2026-10-05', listing: '2026-11-13' }, { stockCode: '000003' })], [], corps, F);
    expect(x.problems.map(p => p.name)).toEqual(['새상장', '다른날']); expect(x.listings).toBe(3);
  });
});

describe('사이트에 없는 회사의 신고서 (사용자 요청, 2027-01-01)', () => {
  const row = (rceptNo: string, name: string, reportName = '증권신고서(지분증권)', corpCls = 'E') => ({ corpCode: name, name, rceptNo, reportName, corpCls, filed: `${rceptNo.slice(0, 4)}-${rceptNo.slice(4, 6)}-${rceptNo.slice(6, 8)}` });
  it('비상장 회사가 낸 진행 중인 신고서만 본문을 볼 후보로 고른다: 상장사, 철회, 끝난 공모, 사이트에 있는 회사는 뺀다', () => {
    const rows = [row('20261231000001', '새회사'), row('20261231000002', '새회사', '[기재정정]증권신고서(지분증권)'), row('20261201000001', '상장사', '증권신고서(지분증권)', 'K'), row('20261201000002', '거둔회사'), row('20261205000002', '거둔회사', '철회신고서'),
      row('20261101000003', '끝난회사'), row('20261201000003', '끝난회사', '증권발행실적보고서'), row('20261201000004', '(주)있는회사')];
    expect(crossCheck([rec({ id: 'a', name: '있는회사', dates: { preReviewFiled: '2026-06-01', registrationFiled: '2026-12-01' } } as never)], rows, [], '2025-01-01').unknown).toEqual([{ name: '새회사', filed: '2026-12-31', rceptNo: '20261231000002' }]);
  });
  it('상장을 위한 공모인지는 본문으로 가린다', () => {
    expect(isIpoFiling('<P>코스닥시장 상장예비심사 결과</P><P>수요예측을 실시</P>')).toBe(true); expect(isIpoFiling('<P>주주배정 후 실권주 일반공모</P>')).toBe(false); expect(isIpoFiling('<P>수요예측은 하지 않습니다</P>')).toBe(false);
  });
});

describe('기관경쟁률과 확약 비율 (사용자 요청, 2027-01-01)', () => {
  const r = (ic: number | undefined, lock?: number) => rec({ id: 'd', name: '수요사', corpCode: '01', dates: { registrationFiled: '2026-10-07', listing: '2026-12-24' }, offer: { shares: 2_000_000, allotment: { institution: { pct: [75, 75], shares: [1_500_000, 1_500_000] } } }, results: { institutionalCompetition: ic, lockupRatio: lock } } as never);
  const rows = [{ corpCode: '01', name: '수요사', rceptNo: '20261201000001', filed: '2026-12-01', institutionalCompetition: 1000, lockupRatio: .2 }], a = { 20261201000001: { qty: 1_500_000_000, comp: 1000, lock: .2 } };
  const what = (x: ReturnType<typeof r>, audits: object = a) => checkDemand([x], rows, {}, audits as never).problems.map(p => p.what).join();
  it('같으면 지나가고, 다르면 두 값을 다 적는다', () => {
    expect(what(r(1000, .2))).toBe(''); expect(what(r(100, .2))).toContain('기관경쟁률 사이트 100대 1, 신고서 표 1,000대 1'); expect(what(r(1000, .1187))).toBe('확약 비율 사이트 11.87%, 신고서 표로 다시 세면 20.00%');
    expect(what(r(undefined, .2))).toBe('기관경쟁률이 신고서 표에는 있는데(1,000대 1) 사이트에는 없음');
    expect(what(r(1000))).toBe('확약 비율이 신고서 표에는 있는데(20.00%) 사이트에는 없음');
  });
  it('신청수량 ÷ 경쟁률이 기관 배정이나 공모주식수와 동떨어지면 알린다', () => expect(what(r(1000, .2), { 20261201000001: { qty: 150_000_000, comp: 1000, lock: .2 } })).toBe('기관 신청수량 150,000,000주 ÷ 경쟁률 1,000이 기관 배정 주식수와 다름'));
  it('아직 검산하지 않은 신고서를 알려 준다', () => expect(checkDemand([r(1000, .2)], rows, {}, {}).unread).toEqual(['20261201000001']));
});

describe('증권발행실적보고서와 맞대기 (사용자 요청, 2027-01-01)', () => {
  const r = () => rec({ id: 'g', name: '좋은회사', dates: { subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15', payment: '2026-12-17', listing: '2026-12-24' }, offer: { finalPrice: 8000, amountKrw: 14_080_000_000, shares: 1_760_000, allotment: { institution: { pct: [75, 75], shares: [1_320_000, 1_320_000] }, retail: { pct: [25, 25], shares: [440_000, 440_000] } } } });
  const f = { i: '1', s: ['2026-12-14', '2026-12-15'], p: '2026-12-17', u: [['가증권', 1_760_000, 14_080_000_000]], a: { institution: [1_320_000, 75], retail: [440_000, 25] } } as never;
  const what = (g: (x: ReturnType<typeof r>) => void, file: object = f) => { const x = r(); g(x); return checkReports([x], { g: file } as never).map(p => p.what).join(); };
  it('같으면 지나가고, 보고서가 없는 회사는 보지 않는다', () => { expect(what(() => {})).toBe(''); expect(checkReports([r()], {})).toEqual([]); });
  it('공모가, 공모금액, 청약일, 납입일, 배정 주식수가 다르면 둘 다 적어 알린다', () => {
    expect(what(x => { x.offer.finalPrice = 9000; })).toBe('공모가 사이트 9,000원, 발행실적보고서 8,000원');
    expect(what(x => { x.offer.amountKrw = 20_000_000_000; })).toBe('공모금액 사이트 200억원, 발행실적보고서 140.8억원');
    expect(what(x => { x.offer.amountKrw = 13_900_000_000; })).toBe('공모금액 사이트 139억원, 발행실적보고서 140.8억원');
    expect(what(x => { x.dates.subscriptionEnd = '2026-12-16'; })).toBe('청약일 사이트 2026-12-14~2026-12-16, 발행실적보고서 2026-12-14~2026-12-15');
    expect(what(x => { x.dates.payment = '2026-12-18'; })).toBe('납입일 사이트 2026-12-18, 발행실적보고서 2026-12-17');
    expect(what(x => { x.offer.allotment!.retail!.shares = [4_400_000, 4_400_000]; })).toBe('배정 주식수가 비율과 다름 (일반 4,400,000주, 25%)');
  });
  it('보고서가 단위를 1,000배나 10배로 잘못 적은 것은 사이트 잘못이 아니다', () => { expect(what(() => {}, { ...(f as object), u: [['가', 1_760_000, 14_080_000]] })).toBe(''); expect(what(() => {}, { ...(f as object), u: [['가', 1_760_000, 140_800_000_000]] })).toBe(''); });
});

describe('값 검사', () => {
  const good = () => rec({ id: 'g', name: '좋은회사', dates: { registrationFiled: '2026-10-07', demandForecastStart: '2026-12-03', demandForecastEnd: '2026-12-09', subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15', listing: '2026-12-24' },
    offer: { finalPrice: 8000, amountKrw: 14_080_000_000, shares: 2_200_000, priceBandLow: 9700, priceBandHigh: 12200, allotment: { institution: { pct: [75, 75], shares: [1_320_000, 1_320_000] }, retail: { pct: [25, 25], shares: [440_000, 440_000] } } } });
  const what = (f: (r: ReturnType<typeof good>) => void) => { const r = good(); f(r); return checkValues([r], '2026-01-01').map(p => p.what).join(); };
  it('멀쩡한 회사는 지나간다', () => expect(what(() => {})).toBe(''));
  it('배정 합, 공모금액, 날짜 순서, 겹친 기록을 잡는다', () => {
    expect(what(r => { delete r.offer.allotment!.retail; r.offer.allotment!.institution = { pct: [25, 25], shares: [440000, 440000] }; })).toMatch(/배정/);
    expect(what(r => { r.offer.amountKrw = 14_080_000; })).toMatch(/공모금액/);
    expect(what(r => { r.dates.demandForecastStart = '2026-10-01'; })).toMatch(/날짜/);
    expect(what(r => { r.offer.priceBandLow = 97000; })).toMatch(/희망가/);
    expect(checkValues([good(), { ...good(), id: 'h' }], '2026-01-01').map(p => p.what).join()).toMatch(/두 번/);
  });
  it('범위로 적힌 배정은 그 안에 100%가 들면 맞고, 공모를 거둔 회사는 보지 않는다', () => {
    const wide = (r: ReturnType<typeof good>) => { r.offer.allotment = { employee: { pct: [20, 20], shares: [1, 1] }, institution: { pct: [55, 75], shares: [1, 1] }, retail: { pct: [25, 30], shares: [1, 1] } }; };
    expect(what(wide)).toBe('');
    expect(what(r => { r.offer.priceBandLow = 97000; r.offerWithdrawn = true; })).toBe('');
  });
  it('기간 밖의 옛 회사는 보지 않는다', () => expect(checkValues([{ ...good(), offer: { ...good().offer, amountKrw: 1 } }], '2027-01-01')).toEqual([]));
});

describe('배포 단계', () => {
  it('자료 한 곳의 값이 어긋나도 배포는 막지 않는다 (알림은 수집의 교차검증이 보낸다, 2026-12-31 이나인페이로 하루 막힘)', () => {
    const y = readFileSync('.github/workflows/update.yml', 'utf-8'); expect(y).toMatch(/npx vitest run --retry=2\n\s+env: \{ SKIP_DATA_CHECK: '1' \}/);
    for (const f of ['tests/collector/crosscheck.test.ts', 'tests/lib/broker-names.test.ts']) expect(readFileSync(f, 'utf-8'), f).toContain('skipIf(process.env.SKIP_DATA_CHECK)');
  });
});

// 새로 모은 자료를 보는 시험이라 배포에서는 건너뛴다
describe.skipIf(process.env.SKIP_DATA_CHECK)('저장된 자료의 앞뒤', () => {
  it('10년치 모두 기관경쟁률과 확약 비율이 검산과 맞는다', () => { const j = (f: string) => JSON.parse(readFileSync(`data/${f}.json`, 'utf-8')); expect(checkDemand(loadRecords(), j('raw').results, j('final-terms').byId, j('demand-audit')).problems).toEqual([]); });
  it('10년치 모두 발행실적보고서와 맞는다', () => expect(checkReports(loadRecords(), JSON.parse(readFileSync('data/final-terms.json', 'utf-8')).byId)).toEqual([]));
  it('10년치 모두 배정 합, 날짜 순서, 희망가가 맞는다', () => expect(checkValues(loadRecords(), '2016-01-01')).toEqual([]));
});

describe('checkRetail (발행실적보고서와 일반경쟁률)', () => {
  const one = (retail?: number) => rec({ id: 'a', name: '가', corpCode: '1', listingType: 'general', dates: { registrationFiled: '2026-01-02', listing: '2026-02-10' }, results: retail === undefined ? {} : { retailCompetition: retail } });
  const no = '20260205000001', run = (v: number | undefined, a: object) => checkRetail([one(v)], [], { a: { i: no } }, { [no]: a }).problems.map(p => p.what);
  it('보고서를 다시 센 값과 같으면 조용하다', () => expect(run(546.14, { comp: 546.136 })).toEqual([]));
  it('다르면 두 값을 함께 알린다', () => expect(run(1, { comp: 546.14 })).toEqual(['일반경쟁률 사이트 1대 1, 발행실적보고서로 다시 세면 546.14대 1']));
  it('보고서로는 알 수 없는데 사이트에 값이 있으면 알린다', () => expect(run(1, { why: '깎임' })).toEqual(['일반경쟁률 1대 1이 사이트에 있는데 발행실적보고서로는 알 수 없음(깎임)']));
  it('보고서에는 있는데 사이트에 없으면 알린다', () => expect(run(undefined, { comp: 20.36 })).toEqual(['일반경쟁률이 발행실적보고서에는 있는데(20.36대 1) 사이트에는 없음']));
  it('보고서 안에서 숫자끼리 안 맞으면 알린다', () => expect(run(10, { comp: 10, weak: true })).toEqual(['일반경쟁률 10대 1: 발행실적보고서의 청약수량이 청약금액, 합계와 모두 안 맞음']));
  it('상장 뒤에 낸 정정 보고서도 찾고, 다른 공모의 보고서와 스팩합병은 섞지 않는다', () => {
    const late = { corpCode: '1', name: '가', rceptNo: '20260720000001', filed: '2026-07-20', retailCompetition: 20 }, far = { ...late, rceptNo: '20280101000001', filed: '2028-01-01' };
    expect(checkRetail([one(20)], [late, far], {}, { [late.rceptNo]: { comp: 20 }, [far.rceptNo]: { comp: 99 } })).toEqual({ problems: [], unread: [] });
    expect(checkRetail([{ ...one(), listingType: 'spac_merger' }], [late], {}, { [late.rceptNo]: { comp: 20 } }).problems).toEqual([]);
  });
  it('아직 세지 않은 보고서는 번호를 돌려준다', () => expect(checkRetail([one(5)], [], { a: { i: no } }, {}).unread).toEqual([no]));
  it.skipIf(process.env.SKIP_DATA_CHECK)('10년치 모두 일반경쟁률이 검산과 맞는다', () => {
    const j = (f: string) => JSON.parse(readFileSync(`data/${f}.json`, 'utf-8'));
    expect(checkRetail(loadRecords(), j('raw').results, j('final-terms').byId, j('retail-audit'))).toEqual({ problems: [], unread: [] });
  });
});

describe('checkFees (인수수수료)', () => {
  const r = (fee?: number) => rec({ id: 'a', name: '가', listingType: 'general', dates: { listing: '2026-10-01' }, offer: { underwriters: [], finalPrice: 10000, amountKrw: 2e10, syndicate: [{ name: 'A', shares: 2e6, amount: 2e10, fee }] } } as never);
  it('요율이 말이 안 되면 비우고, 못 읽었으면 알린다', () => {
    expect(checkFees([r(8e8)], { a: { list: [[2e6, 2e10, 8e8]], no: '1' } })).toEqual([]);
    expect(checkFees([r(3e9)], { a: { list: [[2e6, 2e10, 3e9]], no: '1' } })[0]).toMatchObject({ id: 'a', hide: 'fee' });
    expect(checkFees([r()], { a: { none: true, no: '1' } })[0].what).toBe('인수수수료를 확정 신고서에서 읽지 못함');
  });
  it('문서의 다른 자리에서 같은 금액을 못 찾으면 알리기만 한다', () => { const x = checkFees([r(8e8)], { a: { list: [[2e6, 2e10, 8e8]], no: '1', once: true } }); expect(x).toHaveLength(1); expect(x[0].hide).toBeUndefined(); });
});

describe('checkFloat (유통물량과 거래소 상장주식 수)', () => {
  const r = rec({ id: 'a', name: '가' } as never), f = (total: number, ...n: number[]) => ({ a: { no: '1', total, steps: n.map((x, i) => ({ m: i, n: x })), src: 'holders' as const } }), s = { a: { f: 1, o: 0, t: 8798060, no: '1' } };
  it('거래소 주식 수보다 작은 표는 막고, 우선주를 더한 조금 큰 표는 둔다', () => {
    expect(checkFloat([r], f(1687320, 807514, 1687320), s)[0]).toMatchObject({ id: 'a', hide: 'float', what: '유통물량 표의 총 1,687,320주, 거래소 상장주식 8,798,060주' }); expect(checkFloat([r], f(9400000, 4197189, 9400000), s)).toEqual([]);
  });
  it('누적이 줄어들면 막는다', () => expect(checkFloat([r], f(8798060, 5e6, 4e6), s)).toHaveLength(1));
});
it.skipIf(process.env.SKIP_DATA_CHECK)('저장된 유통물량이 모두 거래소 상장주식 수와 맞는다', () => {
  const j = (x: string) => JSON.parse(readFileSync(`data/${x}.json`, 'utf-8')).byId; expect(checkFloat(loadRecords({ held: false }), j('float'), j('offer-split'))).toEqual([]);
});

describe('checkPrices (KIND 주가와 거래소 공식 종가)', () => {
  const T = '2026-12-30', r = (prices: object, listing = '2026-12-10') => rec({ id: 'a', name: '가', dates: { listing }, offer: { underwriters: [], finalPrice: 22000 }, prices } as never), long = (x: object) => ({ latest: T, now: { a: 1 }, byId: {}, close: { a: 31000 }, traded: { a: T }, ...x });
  it('같은 날 현재가가 거래소 종가와 다르면 막고, 같거나 거래가 멈춘 회사면 둔다', () => {
    expect(checkPrices([r({ latest: 302, latestDate: T })], long({}))[0]).toMatchObject({ id: 'a', hide: 'latest', what: '현재가 302원, 거래소 종가 31,000원 (26.12.30)' });
    expect(checkPrices([r({ latest: 31000, latestDate: T })], long({}))).toEqual([]); expect(checkPrices([r({ latest: 302, latestDate: '2025-03-21' })], long({ traded: { a: '2025-03-21' } }))).toEqual([]);
  });
  it('수십 곳이 한꺼번에 어긋나면 값이 아니라 종가표의 탈이다: 비우지 않고 한 줄로 알린다', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ ...r({ latest: 302, latestDate: T }), id: `m${i}`, name: `회사${i}` })), l = long({ close: Object.fromEntries(many.map(x => [x.id, 31000])), traded: Object.fromEntries(many.map(x => [x.id, T])) });
    const p = checkPrices(many, l); expect(p).toHaveLength(1); expect(p[0].hide).toBeUndefined(); expect(p[0].id).toBeUndefined(); expect(p[0]).toMatchObject({ name: '현재가', what: '60곳이 한꺼번에 거래소 종가표와 다름: 종가표 확인 필요 (값은 그대로 둠)' });
  });
  it('첫날 수익률이 거래소 첫날 종가로 셈한 것과 다르면 막는다 (분할로 함께 조정된 값은 둔다)', () => {
    expect(checkPrices([r({ firstDayClose: 44017 })], long({ first: { a: 88000 } }))[0]).toMatchObject({ hide: 'first', what: '첫날 수익률 +100%, 거래소 종가로는 +300%' });
    expect(checkPrices([r({ firstDayClose: 44017, adjOfferPrice: 11004 })], long({ first: { a: 88000 } }))).toEqual([]);
  });
});
it.skipIf(process.env.SKIP_DATA_CHECK)('저장된 현재가가 모두 거래소 종가와 같다', () => { expect(checkPrices(loadRecords({ held: false }), JSON.parse(readFileSync('data/long-prices.json', 'utf-8')))).toEqual([]); });

it('거둔 첫 신고서의 기록은, 같은 회사가 다시 낸 신고서의 일반경쟁률을 빠진 값으로 알리지 않는다 (츌립앤사이언스)', () => {
  const r = (id: string, filed: string, more: object) => rec({ id, name: '가', corpCode: '1', dates: { registrationFiled: filed }, ...more } as never), rows = [{ corpCode: '1', name: '가', rceptNo: '20200914000368', filed: '2020-09-14', retailCompetition: 1251.29 }], audits = { '20200914000368': { comp: 1251.29 } } as never;
  const old = r('a', '2020-02-21', {}), done = r('b', '2020-08-10', { dates: { registrationFiled: '2020-08-10', listing: '2020-09-16' }, results: { retailCompetition: 1251.29 } });
  expect(checkRetail([old, done], rows, {}, audits).problems).toEqual([]); expect(checkRetail([old], rows, {}, audits).problems).toHaveLength(1);
});

describe('checkValuation (평가가액, 할인율, 희망가)', () => {
  const r = (o: object, d: object = { listing: '2026-12-10' }) => rec({ id: 'a', name: '가', dates: d, offer: { underwriters: [], priceBandLow: 5400, priceBandHigh: 6600, ...o } } as never);
  it('할인율이 평가가액과 희망가로 셈한 값과 크게 다르면 막고, 신고서의 반올림만큼은 둔다', () => {
    expect(checkValuation([r({ valuation: { model: 'PER', perShare: 12069, discount: [25.4, 37.9] } })], '2026-01-01')[0]).toMatchObject({ id: 'a', hide: 'valuation', what: '할인율 25.4~37.9%, 평가가액 12,069원과 희망가로는 45.3~55.3%' });
    expect(checkValuation([r({ valuation: { model: 'PER', perShare: 7797, discount: [15.4, 30.7] } }), r({ valuation: { model: 'PER', perShare: 7797, discount: [17, 32] } }), r({ valuation: { model: 'PER' } })], '2026-01-01')).toEqual([]);
  });
  it('희망가 하단만 있으면 알린다', () => expect(checkValuation([r({ priceBandHigh: undefined })], '2026-01-01')[0]).toEqual({ name: '가', what: '희망공모가 상단이 없음 (하단 5,400원)' }));
});
it.skipIf(process.env.SKIP_DATA_CHECK)('저장된 할인율이 모두 평가가액, 희망가와 맞고 희망가가 짝이 맞는다', () => expect(checkValuation(loadRecords({ held: false }), '2016-01-01')).toEqual([]));

describe('checkBids (신청가격 분포)', () => {
  const r = (b: object) => rec({ id: 'a', name: '가', dates: { listing: '2026-12-10' }, results: { bids: { above: 0, top: 0, within: 0, bottom: 0, below: 0, ...b } } } as never);
  it('모두 0이거나 기관 수보다 클 수 없는 수(수량을 건수로 읽음)면 막는다', () => {
    expect(checkBids([r({})], '2026-01-01')).toEqual([{ name: '가', id: 'a', hide: 'bids', what: '신청가격 분포가 모두 0건' }]);
    expect(checkBids([r({ within: 4102000 })], '2026-01-01')[0]).toMatchObject({ hide: 'bids', what: '신청가격 분포 합이 4,102,000건' }); expect(checkBids([r({ above: 2100, top: 57 })], '2026-01-01')).toEqual([]);
  });
});
it.skipIf(process.env.SKIP_DATA_CHECK)('저장된 신청가격 분포에 이상한 수가 없다', () => expect(checkBids(loadRecords({ held: false }), '2016-01-01')).toEqual([]));
