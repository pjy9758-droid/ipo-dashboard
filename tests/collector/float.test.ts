import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tableGrid, parseLockAllotment, statedShares } from '../../collector/sources/float';
const fx = (f: string) => readFileSync(`tests/fixtures/dart/${f}`, 'utf-8');

describe('일부 주주만 적은 표를 전체로 읽지 않는다 (2027-01-01: 위지윅스튜디오, 티엘비, 스마트레이더시스템, 배럴)', () => {
  const t = (rows: string[][]) => `<TABLE>${rows.map(r => `<TR>${r.map(c => `<TD>${c}</TD>`).join('')}</TR>`).join('')}</TABLE>`;
  const part = t([['구분', '주주명', '보유주식수', '매각제한물량', '매각제한기간', '유통가능물량'], ['벤처금융', 'A', '1,687,320', '879,806', '상장 후 1개월', '807,514'], ['합계', '', '1,687,320', '879,806', '', '807,514']]);
  it('본문의 상장예정주식수보다 훨씬 작은 표는 버린다', () => { expect(floatInfo([part])?.total).toBe(1687320); expect(floatInfo([part], 8798060)).toBeUndefined(); });
  it('본문에서 가장 자주 적힌 상장예정주식수를 읽는다', () => {
    expect(statedShares('<P>당사의 상장예정주식수 8,798,060주 중 47.71%</P><P>상장예정주식수는 8,798,060주</P><P>상장예정주식수 7,000,000주</P>')).toBe(8798060); expect(statedShares('<P>없음</P>')).toBeUndefined();
  });
});

describe('tableGrid', () => {
  it('spreads merged cells so every row has every column', () => {
    expect(tableGrid('<TABLE><TR><TH ROWSPAN=2>주주</TH><TH COLSPAN=2>제한</TH></TR><TR><TH>주식수</TH><TH>비율</TH></TR><TR><TD>가</TD><TD>1,000</TD><TD>1%</TD></TR></TABLE>'))
      .toEqual([['주주', '제한', '제한'], ['주주', '주식수', '비율'], ['가', '1,000', '1%']]);
  });
});
describe('기관 확약 기간별 배정 (증권발행실적보고서)', () => {
  it('reads the shares allotted under each lock-up period', () => {
    expect(parseLockAllotment(fx('issuance-lisens-20260324000387.xml'))).toEqual({ total: 1050000, free: 61347, lock: { '15d': 227288, '1m': 190808, '3m': 319192, '6m': 251365 } });
  });
  it('does not take the demand-forecast bid table for the allotment', () => {
    expect(parseLockAllotment(fx('lockup-split-20261030000396.xml'))).toBeUndefined();
  });
});
import { readFloatSchedule, readFloatTable, lockMonths, floatInfo } from '../../collector/sources/float';
const ff = (f: string) => readFileSync(`tests/fixtures/float/${f}`, 'utf-8');

describe('기간별 유통가능 표', () => {
  it('reads a cumulative table and the total', () => {
    expect(readFloatSchedule(ff('schedule-cis.xml'))).toEqual({ total: 30916595, steps: [{ m: 0, n: 11658971 }, { m: 1, n: 19535265 }, { m: 3, n: 20518228 }, { m: 4, n: 20518228 }, { m: 6, n: 23173228 }, { m: 12, n: 23547321 }, { m: 36, n: 30916595 }] });
  });
  it('adds up a table that lists only what is newly released', () => {
    const s = readFloatSchedule(ff('schedule-step.xml'))!;
    expect(s.steps.slice(0, 3)).toEqual([{ m: 0, n: 2146145 }, { m: 0.5, n: 2788667 }, { m: 1, n: 3358289 }]); expect(s.steps.at(-1)!.n).toBe(s.total);
  });
  it('reads a table lying on its side', () => {
    const s = readFloatSchedule(ff('schedule-flat.xml'))!; expect(s.total).toBe(3534040); expect(s.steps.map(x => x.m)).toEqual([0, 1, 3, 6, 12, 24, 60]); expect(s.steps[1].n).toBe(1605588);
  });
  it('is not fooled by a holder table', () => { expect(readFloatSchedule(ff('holders-baropharm.xml'))).toBeUndefined(); });
});
describe('주주별 매각제한 표', () => {
  it('lock periods in many wordings', () => {
    expect(['30개월', '상장일로부터 2년 6개월', '1년', '상장 후 15일', '예탁일로부터 1년', '6월'].map(lockMonths)).toEqual([30, 30, 12, 0.5, 12, 6]);
    expect(['-', '주1)', '1개월/3개월', ''].map(lockMonths)).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('sums by period without counting merged cells twice, and says whose shares they are', () => {
    const t = readFloatTable(ff('holders-baropharm.xml'))!;
    expect(t.total).toBe(11965617); expect(t.free).toBe(3629716); expect(t.free + t.lock.reduce((a, x) => a + x.n, 0)).toBe(t.total);
    expect(Object.keys(t.lock.find(x => x.m === 30)!.who)).toEqual(['최대주주 등']); expect(t.lock.find(x => x.m === 3)!.who['주관사']).toBe(53400); for (const x of t.lock) expect(Object.values(x.who).reduce((a, n) => a + n, 0)).toBe(x.n);
  });
  it('gives up when more than a tenth of the locked shares have no single period', () => { expect(readFloatTable(ff('holders-hb.xml'))).toBeUndefined(); });
});
describe('floatInfo', () => {
  it('takes the period table first and who from the holder table of the same filing', () => {
    expect(floatInfo([ff('holders-baropharm.xml')])!.steps[0]).toEqual({ m: 0, n: 3629716 });
    expect(floatInfo([ff('schedule-cis.xml')])!.steps[1]).toEqual({ m: 1, n: 19535265 });
    expect(floatInfo(['<TABLE><TR><TD>가</TD></TR></TABLE>'])).toBeUndefined();
  });
});
describe('두 표가 다를 때', () => {
  it('uses the holder table when the period table leaves shares out', () => {
    const v = floatInfo([ff('schedule-air.xml'), ff('holders-air.xml')])!;
    expect(v.src).toBe('holders'); expect(v.steps.at(-1)).toEqual({ m: 24, n: v.total }); expect(v.steps.find(x => x.m === 12)!.n).toBe(6523477); expect(v.left).toBeUndefined();
    expect(v.who!['12']['자기주식']).toBe(1373250);
  });
  it('keeps the period table, and says what is left, when there is nothing better', () => {
    const v = floatInfo([ff('schedule-air.xml')])!; expect(v.src).toBe('period'); expect(v.left).toBeGreaterThan(1300000);
  });
  it('reads the column after voluntary lock-ups when there is one', () => {
    expect(readFloatSchedule(ff('schedule-voluntary.xml'))!.steps.slice(0, 2)).toEqual([{ m: 0, n: 20442097 }, { m: 1, n: 26075572 }]);
  });
});
describe('확약 기간을 주나 날로 적은 표', () => {
  it('reads 2주일 as 15일 and 30일 as 1개월', () => {
    expect(parseLockAllotment(ff('lock-weeks.xml'))!.lock).toEqual({ '6m': 467206, '3m': 556882, '1m': 178437, '15d': 27046 });
    expect(parseLockAllotment(ff('lock-days.xml'))!.lock).toEqual({ '6m': 297588, '3m': 317596, '1m': 230774, '15d': 17907 });
  });
});
describe('정정 전·후 표가 같이 실린 신고서', () => {
  it('takes the corrected (last) table even when the offering shrank', () => { expect(floatInfo([ff('holders-before.xml'), ff('holders-after.xml')])!.steps[0].n).toBe(5659400); });
});
describe('옛 신고서의 표', () => {
  it('reads tables split into 유통제한 and 유통가능 blocks with one share column', () => {
    const e = readFloatTable(ff('block-ecopro.xml'))!; expect([e.total, e.free, e.unknown]).toEqual([19850000, 7954723, 145277]); expect(e.lock.map(x => [x.m, x.n])).toEqual([[6, 2230000], [12, 600000], [24, 8920000]]);
    const s = readFloatTable(ff('block-settle.xml'))!; expect([s.total, s.free, s.unknown]).toEqual([9267000, 4976786, undefined]); expect(s.lock.map(x => [x.m, x.n])).toEqual([[1, 508232], [6, 3781982]]);
  });
  it('reads 매도금지물량 columns', () => { const c = readFloatTable(ff('holders-chunlab.xml'))!; expect([c.total, c.free]).toEqual([3808948, 1494123]); expect(c.lock.map(x => x.m)).toEqual([1, 3, 12]); });
});
describe('주주 표가 여럿일 때', () => {
  it('prefers the one whose day-one shares agree with the period table', () => {
    const other = ff('holders-air.xml').replaceAll('2,871,650', '2,071,650').replaceAll('1,200,000', '400,000').replaceAll('8,174,789', '8,174,789').replaceAll('5,303,139', '6,103,139').replaceAll('36,000', '836,000');
    expect(readFloatTable(other)!.free).toBe(2071650);
    expect(floatInfo([ff('schedule-air.xml'), ff('holders-air.xml'), other])!).toMatchObject({ src: 'holders', steps: [{ m: 0, n: 2871650 }, {}, {}, {}, {}] });
  });
});
