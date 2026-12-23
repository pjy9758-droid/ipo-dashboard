// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within, act } from '@testing-library/react';
import { CalendarBoard } from '@/components/CalendarBoard';
import { SiteNav } from '@/components/SiteNav';
import { rec } from '../helpers/record';

afterEach(cleanup);
const T = '2026-12-15';
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-15T03:00:00Z')); });
afterEach(() => { vi.useRealTimers(); });
const records = [
  rec({ id: 'a', name: '가나', market: 'KOSDAQ', offer: { underwriters: ['유진투자증권(주)'] },
    dates: { demandForecastStart: '2026-12-01', demandForecastEnd: '2026-12-07', subscriptionStart: '2026-12-10', subscriptionEnd: '2026-12-11', listing: '2026-12-18' } }),
  rec({ id: 'b', name: '다라', market: 'KOSPI', offer: { underwriters: ['삼성증권'] }, dates: { subscriptionStart: '2026-12-15', subscriptionEnd: '2026-12-16' } }),
  rec({ id: 'c', name: '지난달', market: 'KOSDAQ', dates: { listing: '2026-11-05' } }),
];
const bars = () => screen.queryAllByTestId('cal-bar').map(b => b.textContent);

describe('CalendarBoard', () => {
  it('shows this month with event bars linking to the company', () => {
    render(<CalendarBoard records={records} today={T} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2026년 12월');
    expect(bars()).toContain('수요가나');
    expect(bars()).toContain('상장가나');
    expect(bars()).not.toContain('상장지난달');
    const bar = screen.getAllByTestId('cal-bar').find(b => b.textContent === '청약다라')!;
    expect(bar.getAttribute('href')).toMatch(/\/company\/b\/?$/);
  });
  it('counts what is in progress today and what is coming', () => {
    render(<CalendarBoard records={records} today={T} />);
    expect(screen.getByTestId('cal-now').textContent).toContain('1');      // 다라 청약 중
    expect(screen.getByTestId('cal-next').textContent).toContain('1');     // 가나 상장 18일
  });
  it('filters by event kind, market and search; moves between months', () => {
    render(<CalendarBoard records={records} today={T} />);
    fireEvent.click(within(screen.getByRole('group', { name: '일정 구분' })).getByRole('button', { name: '상장' }));
    expect(bars()).toEqual(['상장가나']);
    fireEvent.click(within(screen.getByRole('group', { name: '일정 구분' })).getByRole('button', { name: '상장' }));
    fireEvent.click(within(screen.getByRole('group', { name: '시장' })).getByRole('button', { name: '코스피' }));
    expect(bars()).toEqual(['청약다라']);
    fireEvent.click(within(screen.getByRole('group', { name: '시장' })).getByRole('button', { name: '코스피' }));
    fireEvent.change(screen.getByLabelText('회사명·주관사 검색'), { target: { value: '유진' } });
    expect(bars().every(b => b!.endsWith('가나'))).toBe(true);
    fireEvent.change(screen.getByLabelText('회사명·주관사 검색'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '이전 달' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2026년 11월');
    expect(bars()).toContain('상장지난달');
  });
  it('nav has 공모 캘린더', () => {
    render(<SiteNav current="calendar" />);
    expect(screen.getAllByRole('link', { name: '공모 캘린더' })[0].getAttribute('href')).toMatch(/^\/calendar\/?$/);
  });
});

describe('휴대폰용 날짜별 목록', () => {
  it('lists this month\'s events by start date, today marked, linking to the company', () => {
    render(<CalendarBoard records={records} today={T} />);
    const list = screen.getByTestId('cal-list');
    fireEvent.click(screen.getByRole('button', { name: /지난 일정 \d+건 보기/ }));
    const items = within(list).getAllByTestId('cal-item').map(li => li.textContent);
    expect(items).toEqual([
      '12.1 화수요예측가나 ~12.7코스닥 유진',
      '12.10 목청약가나 ~12.11코스닥 유진',
      '12.15 화청약다라 ~12.16코스피 삼성',
      '12.18 금상장가나코스닥 유진',
    ]);
    expect(within(list).getAllByTestId('cal-item')[2].hasAttribute('data-today')).toBe(true);
    expect(within(list).getByRole('link', { name: /다라/ }).getAttribute('href')).toMatch(/\/company\/b\/?$/);
  });
});


describe('새 일정 구분', () => {
  it('offers 확약 해제 and 승인 만료 filters and shows the lockup period in the list', () => {
    const x = rec({ id: 'x', name: '확약사', dates: { listing: '2026-11-18' }, results: { lockupRatio: 0.3 } });
    render(<CalendarBoard records={[x]} today="2026-12-10" />);
    fireEvent.click(screen.getByRole('button', { name: '확약 해제' }));
    fireEvent.click(screen.getByRole('button', { name: /지난 일정 \d+건 보기/ }));
    const items = screen.getAllByTestId('cal-item').map(li => li.textContent);
    expect(items).toEqual([expect.stringContaining('확약 해제 15일'), expect.stringContaining('확약 해제 1개월')]);
    expect(screen.getByRole('button', { name: '승인 만료' })).toBeTruthy();
  });
});

describe('캘린더의 오늘은 자정(KST)에 바로 넘어감', () => {
  afterEach(() => { vi.useRealTimers(); cleanup(); });
  it('marks the browser\'s today and rolls over at midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date('2026-12-16T14:59:00Z'));          // KST 12.16 23:59 (빌드는 12.15)
    render(<CalendarBoard records={[]} today="2026-12-15" />);
    const marked = () => document.querySelector('[data-cal-today]')?.textContent;
    expect(marked()).toBe('16');
    await act(async () => { await vi.advanceTimersByTimeAsync(2 * 60 * 1000); });
    expect(marked()).toBe('17');
  });
});

describe('달력 고르기 양식 (상장 리스트와 같은 체크 상자)', () => {
  it('market and kind are check boxes with no 전체 button; several can be picked; none means all', () => {
    render(<CalendarBoard records={records} today={T} />);
    const mk = screen.getByRole('group', { name: '시장' });
    expect(within(mk).queryByRole('button', { name: '전체' })).toBeNull();
    const kospi = within(mk).getByRole('button', { name: '코스피' });
    expect(kospi.getAttribute('data-check')).toBe('filter');
    expect(within(screen.getByRole('group', { name: '일정 구분' })).getByRole('button', { name: '상장' }).getAttribute('data-check')).toBe('filter');
    const before = screen.getAllByTestId('cal-bar').length;
    fireEvent.click(kospi);
    fireEvent.click(within(mk).getByRole('button', { name: '코스닥' }));
    expect(screen.getAllByTestId('cal-bar').length).toBe(before);
    fireEvent.click(kospi); fireEvent.click(within(mk).getByRole('button', { name: '코스닥' }));
    expect(screen.getAllByTestId('cal-bar').length).toBe(before);
  });
});


describe('휴대폰 목록은 오늘부터', () => {
  const T2 = '2026-12-23';
  const c = (id: string, name: string, listing: string) => rec({ id, name, dates: { listing } });
  const rs = [c('p', '지난사', '2026-12-04'), c('t', '오늘사', '2026-12-23'), c('n', '다음사', '2026-12-28')];
  const names = () => within(screen.getByTestId('cal-list')).queryAllByTestId('cal-item').map(li => li.querySelector('a')!.textContent);
  it('folds what is over this month behind a button that opens it', () => {
    render(<CalendarBoard records={rs} today={T2} />);
    expect(names()).not.toContain('지난사'); expect(names()).toEqual(expect.arrayContaining(['오늘사', '다음사']));
    const b = within(screen.getByTestId('cal-list')).getByRole('button', { name: /지난 일정 \d+건 보기/ });
    fireEvent.click(b); expect(names()[0]).toBe('지난사');
    fireEvent.click(within(screen.getByTestId('cal-list')).getByRole('button', { name: '지난 일정 접기' })); expect(names()).not.toContain('지난사');
  });
  it('shows everything for another month and while searching', () => {
    render(<CalendarBoard records={rs} today={T2} />);
    fireEvent.change(screen.getByLabelText('회사명·주관사 검색'), { target: { value: '지난사' } });
    expect(names()).toContain('지난사');
    cleanup(); render(<CalendarBoard records={[c('o', '지난달사', '2026-11-20')]} today={T2} />);
    fireEvent.click(screen.getByRole('button', { name: '이전 달' })); expect(names()).toContain('지난달사');
  });
  it('says so when nothing is left this month', () => {
    render(<CalendarBoard records={[c('p', '지난사', '2026-12-04')]} today="2026-12-31" />);
    expect(screen.getByTestId('cal-list').textContent).toContain('이번 달 남은 일정 없음');
  });
});
