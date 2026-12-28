// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import { rec } from '../helpers/record';

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); });
const rs = [rec({ id: 'a', name: '가나다', dates: { preReviewFiled: '2026-05-12' } }), rec({ id: 'b', name: '라마바', dates: { preReviewFiled: '2026-11-02' } }), rec({ id: 'c', name: '사아자', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-03-02', reviewResult: '2026-12-01' } })];
describe('예비심사 중 목록 끝에 왜 거기까지인지 적는다 (사용자 요청, 2026-12-28)', () => {
  it('가장 오래된 청구일로 까닭을 적고, 다른 탭에는 없다', () => {
    render(<Dashboard records={rs} meta={{ updatedAt: '2026-12-28T00:00:00Z', sources: {} } as never} today="2026-12-28" />);
    fireEvent.click(screen.getAllByRole('tab', { name: /^예비심사 중/ })[0]); expect(screen.getByTestId('review-note').textContent).toBe('심사 결과를 기다리는 회사 전체입니다. 26.5.12 전에 청구한 회사는 모두 결과가 나와 여기에 없습니다.');
    fireEvent.click(screen.getAllByRole('tab', { name: /^공모 대기/ })[0]); expect(screen.queryByTestId('review-note')).toBeNull();
  });
});
describe('위 숫자의 승인 건수는 아래 목록의 승인과 같다 (사용자가 찾은 오류, 2026-12-28)', () => {
  it('승인 뒤 공모를 철회한 회사는 승인으로 세지 않는다', () => {
    const gone = rec({ id: 'd', name: '차카타', reviewOutcome: 'approved', offerWithdrawn: true, dates: { preReviewFiled: '2026-07-27', reviewResult: '2026-10-15', registrationFiled: '2026-10-21' } });
    render(<Dashboard records={[...rs, gone]} meta={{ updatedAt: '2026-12-28T00:00:00Z', sources: {} } as never} today="2026-12-28" />); const b = screen.getByTestId('stage-result'); expect(b.textContent).toMatch(/2곳승인 1곳/);
  });
});
