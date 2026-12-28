// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { BrokerBoard } from '@/components/BrokerBoard';
import { rec } from '../helpers/record';

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); });
const r = (id: string, filed: string, result: string | undefined, sponsor = '미래에셋증권(주)') => rec({ id, name: id, market: 'KOSDAQ', preReview: { sponsors: [sponsor], ...(result ? { result } : {}) }, dates: { preReviewFiled: filed } });
const rs = [r('가가', '2026-03-02', '심사승인'), r('나나', '2026-04-02', '심사철회'), r('다다', '2019-05-02', '심사미승인'), r('라라', '2019-06-02', '심사승인'), r('마마', '2026-11-02', undefined), r('바바', '2019-01-02', '심사승인', 'KB증권(주)')];
const open = () => { render(<BrokerBoard records={rs} today="2026-12-28" asOf="2026-12-28" />); fireEvent.click(within(screen.getByTestId('row-미래')).getByRole('button', { name: '미래 심사 이력 보기' })); return within(screen.getByTestId('history-미래')); };
const names = (h: ReturnType<typeof open>) => h.getAllByRole('link').map(a => a.textContent);

describe('증권사 이름을 누르면 과거 심사 결과 (사용자 요청, 2026-12-28)', () => {
  it('모든 해를 모은 합계와 연도별 줄, 회사 목록을 보인다', () => {
    const h = open(); expect(screen.getByTestId('history-미래').textContent!.replace(/\u00a0/g, ' ')).toContain('2016년 이후 청구 5건, 승인 2, 미승인 1, 철회 1, 대기 1, 승인율 50%');
    expect(h.getByRole('button', { name: '2019년 2건 보기' }).textContent).toContain('승인 1, 미승인 1'); expect(names(h)).toEqual(['가가', '라라', '나나', '다다', '마마']);
  });
  it('연도와 결과를 누르면 그 회사만, 다시 누르면 전체', () => {
    const h = open(); fireEvent.click(h.getByRole('button', { name: '2019년 2건 보기' })); expect(names(h)).toEqual(['라라', '다다']);
    fireEvent.click(h.getByRole('button', { name: '미승인 1' })); expect(names(h)).toEqual(['다다']); fireEvent.click(h.getByRole('button', { name: '모든 연도 보기' })); expect(names(h)).toEqual(['가가', '라라', '나나', '다다', '마마']); expect(h.queryByRole('button', { name: '모든 연도 보기' })).toBeNull();
  });
  it('승인과 미승인, 철회를 묶음으로 나누고, 한 해를 고르면 묶음마다 1월부터 (사용자 요청, 2026-12-28)', () => {
    const more = [...rs, r('사사', '2026-01-05', '심사승인'), r('아아', '2026-02-05', '심사미승인')]; render(<BrokerBoard records={more} today="2026-12-28" asOf="2026-12-28" />); fireEvent.click(screen.getByRole('button', { name: '미래 심사 이력 보기' }));
    const h = within(screen.getByTestId('history-미래')), groups = () => h.getAllByTestId('history-group').map(g => [g.querySelector('h4')?.textContent, [...g.querySelectorAll('a')].map(x => x.textContent)]);
    expect(groups()).toEqual([['승인', ['가가', '사사', '라라']], ['미승인, 철회', ['나나', '아아', '다다']], ['대기', ['마마']]]);
    fireEvent.click(h.getByRole('button', { name: /^2026년/ })); expect(groups()).toEqual([['승인', ['사사', '가가']], ['미승인, 철회', ['아아', '나나']], ['대기', ['마마']]]);
    fireEvent.click(h.getByRole('button', { name: '승인 2' })); expect(groups()).toEqual([[undefined, ['사사', '가가']]]);   // 하나만 고르면 위 단추가 곧 제목
  });
  it('연도를 고르면 전체 숫자도 그 해 건수다 (사용자가 찾은 오류, 2026-12-28)', () => {
    const h = open(), res = () => within(h.getByRole('group', { name: '심사 결과' })).getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent); expect(res()).toEqual(['전체 5', '승인 2', '미승인 1', '철회 1', '대기 1']);
    fireEvent.click(h.getByRole('button', { name: '2019년 2건 보기' })); expect(res()).toEqual(['2019년 전체 2', '승인 1', '미승인 1', '철회 0', '대기 0', '모든 연도 보기']); expect(h.getByRole('button', { name: '2019년 전체 2' }).getAttribute('aria-pressed')).toBe('true');
  });
  it('이름을 다시 누르면 접히고, 다른 증권사를 누르면 옮겨 간다', () => {
    open(); fireEvent.click(within(screen.getByTestId('row-KB')).getByRole('button', { name: 'KB 심사 이력 보기' })); expect(screen.queryByTestId('history-미래')).toBeNull(); expect(screen.getByTestId('history-KB')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'KB 심사 이력 보기' })); expect(screen.queryByTestId('history-KB')).toBeNull();
  });
  it('상세는 하나만 열린다: 청구 건수와 증권사 이름 중 나중에 누른 것만 (사용자 요청, 2026-12-28)', () => {
    open(); const row = within(screen.getByTestId('row-미래')); fireEvent.click(row.getByRole('button', { name: '26년 청구 3건 종목 보기' })); expect(screen.getByTestId('picks-미래')).toBeTruthy(); expect(screen.queryByTestId('history-미래')).toBeNull();
    fireEvent.click(row.getByRole('button', { name: '미래 심사 이력 보기' })); expect(screen.queryByTestId('picks-미래')).toBeNull(); expect(screen.getByTestId('history-미래')).toBeTruthy();
  });
  it('빈 곳을 누르면 닫히고, 상세 안이나 필터를 누르면 그대로다', () => {
    const h = open(); fireEvent.click(screen.getByTestId('history-미래').querySelector('p')!); expect(h).toBeTruthy(); fireEvent.click(screen.getByLabelText('강조할 증권사')); expect(screen.getByTestId('history-미래')).toBeTruthy();
    fireEvent.click(screen.getByRole('heading', { level: 1 })); expect(screen.queryByTestId('history-미래')).toBeNull();
    fireEvent.click(within(screen.getByTestId('row-미래')).getByRole('button', { name: '26년 청구 3건 종목 보기' })); fireEvent.click(document.body); expect(screen.queryByTestId('picks-미래')).toBeNull();
  });
});
