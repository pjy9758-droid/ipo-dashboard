// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import { rec } from '../helpers/record';

// 화면은 연 날의 진짜 날짜도 본다: 날짜가 바뀌어도 시험이 같도록 고정
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T03:00:00Z') }); });
afterEach(() => { cleanup(); vi.useRealTimers(); window.history.replaceState(null, '', '/'); });
const rs = [rec({ id: 'a', name: '가나다', dates: { preReviewFiled: '2026-05-12' } }), rec({ id: 'b', name: '라마바', dates: { preReviewFiled: '2026-11-02' } }), rec({ id: 'c', name: '사아자', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-03-02', reviewResult: '2026-12-01' } })];
describe('예비심사 중 목록 끝에 왜 거기까지인지 적는다 (사용자 요청, 2026-12-28)', () => {
  it('가장 오래된 청구일로 까닭을 적고, 다른 탭에는 없다', () => {
    render(<Dashboard records={rs} meta={{ updatedAt: '2026-12-28T00:00:00Z', sources: {} } as never} today="2026-12-28" />);
    fireEvent.click(screen.getAllByRole('tab', { name: /^예비심사 중/ })[0]); expect(screen.getByTestId('review-note').textContent).toBe('심사 결과를 기다리는 회사 전체입니다. 26.5.12 전에 청구한 회사는 모두 결과가 나와 여기에 없습니다.');
    fireEvent.click(screen.getAllByRole('tab', { name: /^공모 대기/ })[0]); expect(screen.queryByTestId('review-note')).toBeNull();
  });
});
describe('심사 결과는 최근 3개월 안에 결과가 나온 회사 모두 (사용자 결정, 2026-12-28)', () => {
  const meta = { updatedAt: '2026-12-28T00:00:00Z', sources: {} } as never, D = (reviewResult: string, x: object = {}) => ({ dates: { preReviewFiled: '2026-05-01', reviewResult, ...x } });
  const all = [rec({ id: 'k1', name: '기다림', reviewOutcome: 'approved', ...D('2026-12-23') }), rec({ id: 'k2', name: '신고함', reviewOutcome: 'approved', postponed: { from: { listing: '2026-12-20' }, to: { listing: '2027-01-20' } } as never, ...D('2026-11-02', { registrationFiled: '2026-12-01' }) }),
    rec({ id: 'k3', name: '상장함', reviewOutcome: 'approved', ...D('2026-09-28', { registrationFiled: '2026-10-05', listing: '2026-12-01' }) }), rec({ id: 'k4', name: '공모철회', reviewOutcome: 'approved', offerWithdrawn: true, ...D('2026-10-15', { registrationFiled: '2026-10-21' }) }),
    rec({ id: 'k5', name: '심사철회', reviewOutcome: 'withdrawn', ...D('2026-12-01') }), rec({ id: 'k6', name: '석달전', reviewOutcome: 'withdrawn', ...D('2026-09-27') }), rec({ id: 'k7', name: '심사중', dates: { preReviewFiled: '2026-12-01' } })];
  const show = (today: string) => { render(<Dashboard records={all} meta={meta} today={today} />); fireEvent.click(screen.getAllByRole('tab', { name: /^심사 결과/ })[0]); return screen.queryAllByTestId('company-row'); };
  const nm = (e: HTMLElement) => e.querySelector('b')!.textContent, pill = (e: HTMLElement) => { const p = e.querySelector('[data-testid=stage]')!; return `${p.getAttribute('data-tone')} ${p.textContent}`; };
  it('신고서를 냈거나 상장한 승인 회사도 남고, 석 달이 지나면 빠진다', () => {
    expect(show('2026-12-28').map(nm)).toEqual(['기다림', '신고함', '공모철회', '상장함', '심사철회']); expect(screen.getByTestId('stage-result').textContent).toMatch(/5곳최근\u00a03개월, 승인\u00a04곳/); expect(screen.getByText('최근 3개월에 나온 결과')).toBeTruthy();
  });
  it('배지는 결과와 그 뒤의 일을 저마다 날짜와 함께 한 줄씩 적는다 (사용자 지적, 2026-12-29: "12.17 이후 신고서 제출"이 두 가지로 읽혔다). 위의 승인 수는 초록 배지 수와 같다', () => {
    const rows = show('2026-12-28'); expect(rows.map(pill)).toEqual(['green 승인 12.23', 'green 승인 11.2신고서 제출 12.1', 'green 승인 10.15공모 철회', 'green 승인 9.28상장 12.1', 'gray 철회 12.1']);
    expect(rows.map(e => e.querySelector('[data-testid=expiry]') != null)).toEqual([true, false, false, false, false]);   // 승인 효력은 아직 공모를 기다리는 곳만
    expect(rows.map(e => e.querySelector('[data-testid=m-key]')!.textContent)).toEqual(['승인 26.12.23청구 26.5.1', '승인 26.11.2청구 26.5.1신고서 제출 26.12.1', '승인 26.10.15청구 26.5.1공모 철회', '승인 26.9.28청구 26.5.1상장 26.12.1', '철회 26.12.1청구 26.5.1']);
  });
  it('해가 바뀌어도 비지 않고, 작년 줄로 나누지 않는다', () => { expect(show('2027-01-04')).toHaveLength(4); expect(screen.queryByTestId('year-divider')).toBeNull(); expect(screen.queryByTestId('year-none')).toBeNull(); });
});
describe('위 숫자의 승인 건수는 아래 목록의 승인과 같다 (사용자가 찾은 오류, 2026-12-28)', () => {
  it('승인 뒤 공모를 철회한 회사도 심사 결과는 승인이다', () => {
    const gone = rec({ id: 'd', name: '차카타', reviewOutcome: 'approved', offerWithdrawn: true, dates: { preReviewFiled: '2026-07-27', reviewResult: '2026-10-15', registrationFiled: '2026-10-21' } });
    render(<Dashboard records={[...rs, gone]} meta={{ updatedAt: '2026-12-28T00:00:00Z', sources: {} } as never} today="2026-12-28" />); const b = screen.getByTestId('stage-result'); expect(b.textContent).toMatch(/2곳최근\u00a03개월, 승인\u00a02곳/);
  });
});
