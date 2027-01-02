import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { auditAccounts, checkEstimates, checkFinancials, finDue, type FinAudit } from '../../collector/sources/fin-audit';
import { loadRecords } from '@/lib/data';
import { rec } from '../helpers/record';

const acc = (fs: string, sj: string, nm: string, end: string, v: string, prev = '', currency = 'KRW') => ({ fs_div: fs, sj_div: sj, account_nm: nm, currency, thstrm_dt: sj === 'BS' ? `${end}.12.31 현재` : `${end}.01.01 ~ ${end}.12.31`, thstrm_amount: v, frmtrm_dt: sj === 'BS' ? `${+end - 1}.12.31 현재` : `${+end - 1}.01.01 ~ ${+end - 1}.12.31`, frmtrm_amount: prev });
const won = (m: number) => (m * 1e6).toLocaleString('en-US');
const A = (v: object, x: object = {}): Record<string, FinAudit> => ({ a: { y: ['2018'], v: { '2017-12': { CFS: v } }, ...x } });
const r = (statements: object[], x: object = {}) => rec({ id: 'a', name: '가', corpCode: '1', listingType: 'general', dates: { preReviewFiled: '2018-03-02', listing: '2018-09-01' }, statements, ...x } as never);
const s17 = { year: 2017, revenue: 1000, operatingIncome: 100, netIncome: -50, equity: 800 };

describe('재무 값의 두 번째 문서: 상장 뒤 사업보고서', () => {
  it('당기와 전기 칸을 결산 연월, 연결과 별도로 나눠 백만원으로 읽는다', () => {
    const a = auditAccounts([acc('CFS', 'IS', '매출액', '2018', won(1200), won(1000)), acc('CFS', 'IS', '영업이익(손실)', '2018', won(-7), won(100)), acc('OFS', 'BS', '자본총계', '2018', won(900), won(790))]);
    expect(a.v).toEqual({ '2018-12': { CFS: { revenue: 1200, operatingIncome: -7 }, OFS: { equity: 900 } }, '2017-12': { CFS: { revenue: 1000, operatingIncome: 100 }, OFS: { equity: 790 } } }); expect(a.fx).toBeUndefined();
  });
  it('외화로 공시하면 통화만 적고 값은 견주지 않는다', () => { const a = auditAccounts([acc('CFS', 'IS', '매출액', '2018', '24,723,776', '1', 'USD')]); expect(a).toEqual({ v: {}, fx: 'USD' }); });
});
describe('checkFinancials', () => {
  const run = (st: object[], a: Record<string, FinAudit>, x = {}) => checkFinancials([r(st, x)], a);
  it('같으면 아무 말이 없고, 연결과 별도 가운데 하나와 같아도 된다', () => {
    expect(run([s17], A({ revenue: 1004, operatingIncome: 100, netIncome: -50, equity: 800 }))).toEqual([]);
    expect(run([s17], { a: { y: ['2018'], v: { '2017-12': { CFS: { revenue: 5000 }, OFS: { revenue: 1000 } } } } })).toEqual([]);
  });
  it('부호, 단위, 해가 틀린 티가 나면 비우고, 그저 다르면 알리기만 한다 (회사가 상장 뒤 정정했을 수 있다)', () => {
    expect(run([{ ...s17, netIncome: 50 }], A({ netIncome: -50 }))).toEqual([{ name: '가', id: 'a', hide: 'financials', what: '2017년 순이익 50백만원, 사업보고서 -50백만원 (부호가 반대)' }]);
    expect(run([s17], A({ revenue: 1_000_000 }))[0]).toMatchObject({ hide: 'financials', what: expect.stringContaining('단위가 1,000배') });
    expect(run([s17], { a: { y: ['2018'], v: { '2017-12': { CFS: { revenue: 1500 } }, '2016-12': { CFS: { revenue: 1000, operatingIncome: 100 } } } } })[0]).toMatchObject({ hide: 'financials', what: expect.stringContaining('2016년 값과 같음') });
    expect(run([s17], { a: { y: ['2018'], v: { '2017-12': { CFS: { revenue: 1500 } }, '2016-12': { CFS: { revenue: 1000 } } } } })[0].hide).toBeUndefined();   // 한 칸은 우연일 수 있다
    const p = run([s17], A({ revenue: 700 })); expect(p[0].what).toBe('2017년 매출액 1,000백만원, 사업보고서 700백만원'); expect(p[0].hide).toBeUndefined();
  });
  it('사업보고서가 아직 없어도 스스로 앞뒤가 안 맞으면 비운다', () => {
    expect(run([{ ...s17, year: 2018 }], {})[0]).toMatchObject({ hide: 'financials', what: expect.stringContaining('상장한 해') });
    expect(run([{ ...s17, operatingIncome: 2000 }], {})[0]).toMatchObject({ hide: 'financials', what: expect.stringContaining('매출액보다 큼') });
    // 모트렉스: 신고서가 2016년 칸에 1분기 실적을 적었다
    expect(run([{ year: 2018, interim: true, revenue: 1100 }, s17, { year: 2016, revenue: 3000 }], {})[0]).toMatchObject({ hide: 'financials', what: expect.stringContaining('분기 실적') });
  });
  it('원문을 보고 확인해 둔 해는 다시 묻지 않는다', () => expect(run([s17], A({ revenue: 700 }, { ok: { 2017: '상장 뒤 정정' } }))).toEqual([]));
});
it('상장한 해와 그 앞해의 사업보고서가 나온 회사만 받는다', () => {
  const R = [r([s17])]; expect(finDue(R, {}, '2018-10-01').map(x => x.year)).toEqual(['2017']); expect(finDue(R, {}, '2019-04-02').map(x => x.year)).toEqual(['2017', '2018']);
  expect(finDue(R, A({}), '2019-04-02').map(x => x.year)).toEqual(['2017']);
});
it('추정 실적: 사업보고서와 다른 실제 값, 매출보다 큰 추정 영업이익을 잡는다', () => {
  const e = (est: object, actual: object) => ({ a: { rcept: '', at: '', statement: '연결', used: [], est, ok: true, actual } }) as never;
  expect(checkEstimates([r([s17])], e({ 2017: { rev: 900, op: 10, net: 1 } }, { 2017: { rev: 25, op: 1, net: 1, fs: '연결' } }), A({ revenue: 1000 }))[0].what).toContain('실제 매출 25백만원');
  expect(checkEstimates([r([s17])], e({ 2017: { rev: 900, op: 1000, net: 1 } }, {}), {})[0].what).toContain('추정 영업이익');
  expect(checkEstimates([r([s17])], e({ 2017: { rev: 900, op: 10, net: 1 } }, { 2017: { rev: 1000, op: 1, net: 1, fs: '연결' } }), A({ revenue: 1000 }))).toEqual([]);
});
describe.skipIf(process.env.SKIP_DATA_CHECK)('저장된 자료', () => {
  const audit = JSON.parse(readFileSync('data/fin-audit.json', 'utf-8')), R = loadRecords({ held: false });
  it('상장사 재무에 사업보고서와 어긋나는 값이 없다', () => expect(checkFinancials(R, audit)).toEqual([]));
  it('추정 실적 검증에 어긋나는 값이 없다', () => expect(checkEstimates(R, JSON.parse(readFileSync('data/estimates.json', 'utf-8')).byId, audit)).toEqual([]));
});
