import { readFileSync } from 'node:fs';
import { loadRecords } from '@/lib/data';
import { describe, it, expect } from 'vitest';
import { checkValues, crossCheck } from '../../collector/sources/crosscheck';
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
  it('10년치 모두 배정 합, 날짜 순서, 희망가가 맞는다', () => expect(checkValues(loadRecords(), '2016-01-01')).toEqual([]));
});
