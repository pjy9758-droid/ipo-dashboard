import { describe, it, expect } from 'vitest';
import { sectorExpertise, sizeShare, approvalRates, durations } from '@/lib/compete';
import { rec } from '../helpers/record';

const R = { from: 2024, to: 2026 };
const L = (id: string, uw: string[], listing: string, p: Parameters<typeof rec>[0] = {}) => rec({ id, name: id, ...p,
  dates: { listing, ...p.dates }, offer: { underwriters: uw, finalPrice: 10_000, amountKrw: 200e8, ...p.offer } });

describe('sectorExpertise', () => {
  it('counts each lead broker\'s listings by sector, busiest broker first, and names its top sector', () => {
    const rs = [L('a', ['NH투자증권'], '2025-01-10'), L('b', ['NH투자증권'], '2025-02-10'), L('c', ['NH투자증권', '삼성증권'], '2025-03-10'),
      L('old', ['NH투자증권'], '2019-01-10')];
    const codes = { a: '21210', b: '21300', c: '26110', old: '21210' };   // 바이오 2, 반도체 1
    const t = sectorExpertise(rs, codes, R);
    expect(t.rows[0]).toMatchObject({ broker: 'NH', total: 3, top: '바이오·헬스케어' });
    expect(t.rows[0].cells['바이오·헬스케어']).toBe(2);
    expect(t.rows[1]).toMatchObject({ broker: '삼성', total: 1, top: '반도체' });
    expect(t.sectors[0]).toBe('바이오·헬스케어');                       // 딜이 많은 섹터부터
  });
});

describe('sizeShare', () => {
  it('ranks brokers inside each size band by deal count with their share', () => {
    const rs = [L('a', ['NH투자증권'], '2025-01-10'), L('b', ['NH투자증권'], '2025-02-10'), L('c', ['삼성증권'], '2025-03-10'),
      L('big', ['KB증권'], '2025-04-10', { offer: { amountKrw: 2_000e8 } })];
    const bands = sizeShare(rs, R);
    expect(bands.map(b => [b.label, b.deals])).toEqual([['300억 이하', 3], ['300억~1,000억', 0], ['1,000억 이상', 1]]);
    expect(bands[0].ranks.slice(0, 2)).toEqual([{ broker: 'NH', n: 2, share: 2 / 3, amount: 400e8, amountShare: 400 / 600 }, { broker: '삼성', n: 1, share: 1 / 3, amount: 200e8, amountShare: 200 / 600 }]);
    expect(bands[0]).toMatchObject({ amount: 600e8, median: 200e8 });
  });
  it('co-lead deals split the amount evenly so amount shares add up to 100%', () => {
    const b = sizeShare([L('a', ['NH투자증권', '삼성증권'], '2025-01-10', { offer: { amountKrw: 100e8 } })], R)[0];
    expect(b.ranks.map(x => [x.broker, x.n, x.amount])).toEqual([['삼성', 1, 50e8], ['NH', 1, 50e8]]);
  });
});

describe('approvalRates', () => {
  it('per listing sponsor: approved, rejected and withdrawn by result date; withdrawals count against the approval rate', () => {
    const P = (id: string, sp: string[], out: 'approved' | 'rejected' | 'withdrawn', d = '2025-06-01') =>
      rec({ id, dates: { preReviewFiled: '2025-01-01', reviewResult: d }, reviewOutcome: out, preReview: { sponsors: sp } });
    const rs = [P('a', ['엔에이치투자증권(주)'], 'approved'), P('b', ['엔에이치투자증권(주)'], 'approved'), P('c', ['엔에이치투자증권(주)'], 'rejected'),
      P('d', ['엔에이치투자증권(주)'], 'withdrawn'), P('old', ['엔에이치투자증권(주)'], 'rejected', '2020-01-01')];
    const nh = approvalRates(rs, R).find(x => x.broker === 'NH')!;
    expect(nh).toMatchObject({ total: 4, approved: 2, rejected: 1, withdrawn: 1 });
    expect(nh.approvalRate).toBeCloseTo(nh.approved / nh.total);   // 철회도 미승인처럼 분모에 (심사 청구 순위와 같은 기준)
    expect(nh.withdrawn).toBeGreaterThan(0);
    expect(nh.withdrawalRate).toBeCloseTo(1 / 4);
  });
});

describe('durations', () => {
  it('median days per step for listings in the range, overall first then each broker', () => {
    const D = (id: string, uw: string, pre: string, res: string, reg: string, listing: string) =>
      L(id, [uw], listing, { dates: { preReviewFiled: pre, reviewResult: res, registrationFiled: reg, listing }, reviewOutcome: 'approved' });
    const rs = [D('a', 'NH투자증권', '2025-01-01', '2025-03-02', '2025-04-01', '2025-05-01'),   // 60, 30, 30, 120
      D('b', 'NH투자증권', '2025-01-01', '2025-05-01', '2025-06-10', '2025-07-20')];            // 120, 40, 40, 200
    const [all, nh] = durations(rs, R);
    expect(all.broker).toBe('전체');
    expect(nh).toMatchObject({ broker: 'NH', n: 2, review: 90, toFiling: 35, toListing: 35, total: 160 });
  });
});

import { themeExpertise } from '@/lib/compete';

describe('themeExpertise', () => {
  it('per theme: deal count and lead brokers by deals; a company can sit in two themes', () => {
    const rs = [L('a', ['NH투자증권'], '2025-01-10'), L('b', ['NH투자증권', '유진투자증권'], '2025-02-10'), L('c', ['삼성증권'], '2025-03-10'),
      L('old', ['삼성증권'], '2019-01-10'), L('none', ['KB증권'], '2025-04-10')];
    const themes = { a: ['로봇'], b: ['로봇', 'AI 반도체'], c: ['AI 반도체'], old: ['로봇'] };
    const t = themeExpertise(rs, themes, R);
    expect(t.covered).toBe(3);            // 테마를 확인한 상장 (none은 수집 전)
    expect(t.listed).toBe(4);
    const robot = t.rows.find(r => r.theme === '로봇')!;
    expect(robot.group).toBe('로봇');
    expect(robot.deals).toBe(2);
    expect(robot.ranks).toMatchObject([{ broker: 'NH', n: 2 }, { broker: '유진', n: 1 }]);
    expect(t.rows.map(r => r.theme)).toEqual(['AI 반도체', '로봇']);   // 딜 많은 순, 같으면 테마 목록 순서
  });
});

describe('no broker gets special treatment', () => {
  it('sector expertise and durations show the top 20 brokers only, 유진 included only by rank', () => {
    const big = ['NH투자증권', '삼성증권', '미래에셋증권', '한국투자증권', 'KB증권', '대신증권', '신한투자증권', '하나증권', '키움증권', '신영증권', 'IBK투자증권',
      '유안타증권', 'DB금융투자', '교보증권', '하이투자증권', '한화투자증권', 'SK증권', '현대차증권', '상상인증권', 'BNK투자증권', '케이프투자증권'];
    const rs = [...big.flatMap((b, i) => Array.from({ length: 25 - i }, (_, k) => L(`${i}-${k}`, [b], '2025-01-10', { dates: { listing: '2025-01-10', preReviewFiled: '2024-06-01' } }))),
      L('eu', ['유진투자증권'], '2025-01-10', { dates: { listing: '2025-01-10', preReviewFiled: '2024-06-01' } })];
    const sec = sectorExpertise(rs, {}, R).rows.map(r => r.broker);
    expect(sec).toHaveLength(20);
    expect(sec).not.toContain('유진');
    const dur = durations(rs, R).map(r => r.broker);
    expect(dur).not.toContain('유진');
  });
});

import { themeMatrix } from '@/lib/compete';
describe('themeMatrix (테마별을 섹터별처럼)', () => {
  const rs = [L('a', ['NH투자증권'], '2025-01-10'), L('b', ['NH투자증권', '유진투자증권'], '2025-02-10'), L('c', ['삼성증권'], '2025-03-10'),
    L('none', ['KB증권'], '2025-04-10')];
  const themes = { a: ['로봇'], b: ['로봇', 'AI 반도체'], c: ['후공정·패키징'] };
  it('전체: columns are theme groups, busiest first; cells hold the companies, oldest first', () => {
    const m = themeMatrix(rs, themes, R, '전체');
    expect(m.cols).toEqual(['로봇', 'AI', '반도체']);
    const nh = m.rows.find(r => r.broker === 'NH')!;
    expect(nh.total).toBe(2);
    expect(nh.cells['로봇'].map(c => c.name)).toEqual(['a', 'b']);
    expect(nh.top).toBe('로봇');
    expect(m.covered).toBe(3);
    expect(m.listed).toBe(4);
  });
  it('a group: columns are that group\'s themes and only brokers with deals there', () => {
    const m = themeMatrix(rs, themes, R, '반도체');
    expect(m.cols).toEqual(['후공정·패키징']);
    expect(m.rows.map(r => r.broker)).toEqual(['삼성']);
  });
});

describe('합계 줄 (섹터별·테마별)', () => {
  it('sectorExpertise gives listings per sector over all brokers, each company once', () => {
    const rs = [L('a', ['NH투자증권'], '2025-01-10'), L('b', ['NH투자증권'], '2025-02-10'), L('c', ['NH투자증권', '삼성증권'], '2025-03-10')];
    const t = sectorExpertise(rs, { a: '21210', b: '21300', c: '26110' }, R);
    expect(t.totals).toMatchObject({ total: 3, cells: { '바이오·헬스케어': 2, '반도체': 1 } });
    expect(t.totals.companies['반도체'][0]).toEqual({ id: 'c', name: 'c', market: 'KOSDAQ', brokers: 'NH·삼성' });
  });
  it('themeMatrix gives companies per column over all brokers, each company once per column', () => {
    const rs = [L('a', ['NH투자증권'], '2025-01-10'), L('b', ['NH투자증권', '유진투자증권'], '2025-02-10'), L('c', ['삼성증권'], '2025-03-10')];
    const m = themeMatrix(rs, { a: ['로봇'], b: ['로봇', 'AI 반도체'], c: ['후공정·패키징'] }, R, '전체');
    expect(m.totals).toMatchObject({ total: 3, cells: { '로봇': 2, 'AI': 1, '반도체': 1 } });
  });
});

describe('themeMatrix: every theme as a column', () => {
  it('with no group, columns are the themes themselves, busiest first', () => {
    const rs = [L('a', ['NH투자증권'], '2025-01-10'), L('b', ['NH투자증권'], '2025-02-10'), L('c', ['삼성증권'], '2025-03-10')];
    const m = themeMatrix(rs, { a: ['로봇'], b: ['로봇', 'AI 반도체'], c: ['후공정·패키징'] }, R);
    expect(m.cols).toEqual(['로봇', 'AI 반도체', '후공정·패키징']);
  });
});


it('테마 확인 수에는 신고서를 읽었어도 테마를 정하지 못한 회사를 넣지 않는다: 표의 전체 줄과 같다', () => {
  const rs = ['a', 'b', 'c'].map(id => rec({ id, name: id, listingType: 'general', dates: { listing: '2025-03-02' }, offer: { underwriters: ['삼성증권'] } as never })); const m = themeMatrix(rs, { a: ['로봇'], b: [] }, { from: 2025, to: 2025 } as never);
  expect([m.covered, m.listed, m.totals.total]).toEqual([1, 3, 1]);
});
