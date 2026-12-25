import { describe, it, expect } from 'vitest';
import { checkIssues, issueExcerpt, updateIssues, ISSUES_V } from '../../collector/sources/listing-issues';
import { rec } from '../helpers/record';

const L = (...x: string[]) => ['1. 사업위험', '가. 경기 변동 위험', '경기가 나빠질 수 있습니다.', '2. 회사위험', ...x];
describe('issueExcerpt: 신고서에서 상장 과정의 이슈가 적힌 위험만', () => {
  it('keeps the whole section for duplicate listing and for undertakings given to the exchange, and drops the rest', () => {
    const t = issueExcerpt(L('가. 모-자회사 중복상장 관련 위험', '모회사가 상장사입니다.', '모회사는 주주간담회를 열었습니다.', '나. 재고 관련 위험', '재고가 늘 수 있습니다.', '다. 확약사항 이행 관련 위험', '상장예비심사 과정에서 확약서를 한국거래소에 제출하였습니다.', '(1) 특수관계 회사를 폐업합니다.'))!;
    for (const x of ['중복상장', '주주간담회', '확약서', '폐업']) expect(t).toContain(x);
    expect(t).not.toContain('재고'); expect(t).not.toContain('경기');
  });
  it('is undefined when nothing of the kind is written; a six-month approval notice or a technology grade is not an issue', () => {
    expect(issueExcerpt(L('가. 상장 요건 미충족 위험', '상장예비심사결과를 통보받은 날부터 6개월 안에 신규상장신청을 하여야 합니다.', '나. 기술평가 관련 위험', '한국거래소가 지정한 기관에서 A 등급을 통보받았습니다.'))).toBeUndefined();
  });
});
describe('checkIssues: 원문에 없는 말은 버린다', () => {
  const src = '당사는 오스텍과의 매입거래를 종료하고, 폐업을 완수할 것을 확약하였습니다.';
  it('keeps an issue only if its quote is in the filing, whatever the spacing', () => {
    const ok = { issue: '특수관계 회사와의 거래', action: '거래를 끝내고 폐업을 약속', done: false, quote: '폐업을 완수할  것을 확약하였습니다' };
    expect(checkIssues([ok, { ...ok, quote: '모든 문제를 해결하였습니다' }, { ...ok, quote: '확약' }], src)).toEqual([{ t: ok.issue, a: ok.action, d: false }]);
  });
});
describe('updateIssues', () => {
  const g = (id: string, listing: string, x = {}) => rec({ id, name: id, corpCode: id, dates: { listing }, ...x });
  const lines = (id: string) => (id === 'n' ? L('가. 재고 관련 위험', '재고') : L('가. 중복상장 관련 위험', '모회사는 주주간담회를 개최하였습니다.'));
  const ask = async () => ({ issues: [{ issue: '중복상장', action: '주주간담회 개최', done: true, quote: '모회사는 주주간담회를 개최하였습니다' }], usd: 0.03 });
  it('asks the model only where the filing has something, remembers empty ones, and skips old, SPAC and already read companies', async () => {
    const asked: string[] = [];
    const out = await updateIssues([g('a', '2026-01-01'), g('n', '2026-01-02'), g('old', '2024-01-01'), g('s', '2026-01-01', { listingType: 'spac' }), g('z', '2026-01-01')], { v: ISSUES_V, byId: { z: { no: 'z', list: [] } } }, c => c, async no => lines(no), async (r) => { asked.push(r.id); return ask(); }, { limit: 9, usd: 1 });
    expect(asked).toEqual(['a']); expect(out.byId).toEqual({ z: { no: 'z', list: [] }, a: { no: 'a', list: [{ t: '중복상장', a: '주주간담회 개최', d: true }] }, n: { no: 'n', list: [] } });
  });
  it('stops asking at the cost cap and leaves those companies for the next run', async () => {
    const out = await updateIssues(['a', 'b', 'c'].map(i => g(i, '2026-01-01')), { v: ISSUES_V, byId: {} }, c => c, async no => lines(no), ask, { limit: 9, usd: 0.05 });
    expect(Object.keys(out.byId)).toHaveLength(2); expect(out.usd).toBeCloseTo(0.06);
  });
  it('hands over what is read so far after every company, and stops when the time is up', async () => {
    const saved: number[] = []; let t = 0;
    await updateIssues(['a', 'b', 'c'].map(i => g(i, '2026-01-01')), { v: ISSUES_V, byId: {} }, c => c, async no => lines(no), ask, { limit: 9, usd: 1, until: 2, now: () => t++, save: f => saved.push(Object.keys(f.byId).length) });
    expect(saved).toEqual([1, 2]);
  });
  it('a failed answer is not remembered', async () => {
    const out = await updateIssues([g('a', '2026-01-01')], { v: ISSUES_V, byId: {} }, c => c, async no => lines(no), async () => { throw new Error('x'); }, { limit: 9, usd: 1 });
    expect(out.byId).toEqual({});
  });
});
