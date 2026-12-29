// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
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
    const kd = within(screen.getByRole('group', { name: '일정 구분' })); fireEvent.click(kd.getByRole('button', { name: '구분 전체' })); expect(bars()).toEqual([]); fireEvent.click(kd.getByRole('button', { name: '상장' }));
    expect(bars()).toEqual(['상장가나']);
    fireEvent.click(kd.getByRole('button', { name: '구분 전체' }));
    fireEvent.click(within(screen.getByRole('group', { name: '시장' })).getByRole('button', { name: '코스닥' }));
    expect(bars()).toEqual(['청약다라']);
    fireEvent.click(within(screen.getByRole('group', { name: '시장' })).getByRole('button', { name: '코스닥' }));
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

describe('휴대폰 달력: 날짜마다 색 점, 누르면 아래에 그날 일정', () => {
  const day = (d: number) => screen.getAllByTestId('cal-day').find(b => b.textContent === String(d) && !b.hasAttribute('data-out'))!;
  const items = () => screen.queryAllByTestId('cal-item').map(li => li.textContent);
  const dots = (d: number) => [...day(d).querySelectorAll('[data-dot]')].map(e => e.getAttribute('data-dot'));
  it('opens on today and lists what runs that day, each linking to the company', () => {
    render(<CalendarBoard records={records} today={T} />);
    expect(day(15).getAttribute('aria-current')).toBe('date'); expect(screen.getByTestId('cal-picked').textContent).toBe('12.15 화오늘1건');
    expect(items()).toEqual(['청약다라12.15~16코스피 삼성']);
    expect(within(screen.getByTestId('cal-list')).getByRole('link', { name: '다라' }).getAttribute('href')).toMatch(/\/company\/b\/?$/);
  });
  it('puts one dot per kind on every day of a span, and a tap shows that day', () => {
    render(<CalendarBoard records={records} today={T} />);
    expect([dots(1), dots(7), dots(8), dots(10), dots(11), dots(18)]).toEqual([['demand'], ['demand'], [], ['subscription'], ['subscription'], ['listing']]);
    fireEvent.click(day(3)); expect(items()).toEqual(['수요예측가나12.1~7코스닥 유진']);
    fireEvent.click(day(8)); expect(screen.getByTestId('cal-list').textContent).toContain('일정 없음');
  });
  it('moves by month, opening on the first day with something, and filters thin the dots', () => {
    render(<CalendarBoard records={records} today={T} />);
    fireEvent.click(screen.getByRole('button', { name: '앞 달 보기' })); expect(items()).toEqual(['상장지난달11.5코스닥']);
    fireEvent.click(screen.getByRole('button', { name: '뒤 달 보기' })); for (const n of ['구분 전체', '상장']) fireEvent.click(within(screen.getByRole('group', { name: '일정 구분' })).getByRole('button', { name: n }));
    expect(dots(10)).toEqual([]); expect(dots(18)).toEqual(['listing']);
  });
  it('when today has nothing, opens on the next day that has', () => {
    render(<CalendarBoard records={[rec({ id: 'n', name: '다음사', dates: { listing: '2026-12-28' } })]} today="2026-12-25" />);
    expect(screen.getByTestId('cal-picked').textContent).toContain('12.28 월'); expect(items()).toEqual(['상장다음사12.28코스닥']);
  });
  it('a search lists every match of the month at once', () => {
    render(<CalendarBoard records={records} today={T} />);
    fireEvent.change(screen.getByLabelText('회사명·주관사 검색'), { target: { value: '가나' } });
    expect(items()).toHaveLength(3); expect(screen.getByTestId('cal-picked').textContent).toBe('검색 결과3건');
  });
});


describe('새 일정 구분', () => {
  it('offers 확약 해제 and 승인 만료 filters and shows the lockup period in the list', () => {
    const x = rec({ id: 'x', name: '확약사', dates: { listing: '2026-11-18' }, results: { lockupRatio: 0.3 } });
    render(<CalendarBoard records={[x]} today="2026-12-10" />);
    for (const n of ['구분 전체', '확약 해제']) fireEvent.click(screen.getByRole('button', { name: n }));
    fireEvent.change(screen.getByLabelText('회사명·주관사 검색'), { target: { value: '확약사' } });
    const items = screen.getAllByTestId('cal-item').map(li => li.textContent);
    expect(items).toEqual([expect.stringContaining('15일'), expect.stringContaining('1개월')]);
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
  it('market and kind are check boxes led by 전체; each turns on and off by itself', () => {
    render(<CalendarBoard records={records} today={T} />);
    const mk = screen.getByRole('group', { name: '시장' });
    expect(within(mk).getAllByRole('button')[0].textContent).toBe('전체');
    const kospi = within(mk).getByRole('button', { name: '코스피' });
    expect(kospi.getAttribute('data-check')).toBe('filter');
    expect(within(screen.getByRole('group', { name: '일정 구분' })).getByRole('button', { name: '상장' }).getAttribute('data-check')).toBe('filter');
    const before = screen.getAllByTestId('cal-bar').length;
    fireEvent.click(kospi); expect(kospi.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(within(mk).getByRole('button', { name: '코스닥' }));
    expect(screen.queryAllByTestId('cal-bar').length).toBe(0);
    fireEvent.click(kospi); fireEvent.click(within(mk).getByRole('button', { name: '코스닥' }));
    expect(screen.getAllByTestId('cal-bar').length).toBe(before);
  });
});

describe('휴대폰 달력: 범례를 눌러 골라 보기', () => {
  const key = () => within(screen.getByRole('group', { name: '일정 골라 보기' })).getAllByRole('checkbox');
  const day = (d: number) => screen.getAllByTestId('cal-day').find(b => b.textContent === String(d) && !b.hasAttribute('data-out'))!;
  const dots = () => new Set([...document.querySelectorAll('[data-dot]')].map(e => e.getAttribute('data-dot')));
  it('fits one line with short names, and a tap keeps only that kind; a second tap brings all back', () => {
    render(<CalendarBoard records={records} today={T} />);
    expect(key().map(b => b.textContent)).toEqual(['청약', '상장', '수요', '납입', '신고', '해제', '만료']);
    expect(key()[5].getAttribute('aria-label')).toBe('확약 해제 일정만 보기');
    const all = dots(); fireEvent.click(key()[1]); expect([...dots()]).toEqual(['listing']); expect(key()[1].getAttribute('aria-checked')).toBe('true');
    fireEvent.click(day(18)); expect(screen.getAllByTestId('cal-item')).toHaveLength(1);
    fireEvent.click(key()[0]); expect(dots()).toEqual(new Set(['listing', 'subscription']));
    fireEvent.click(key()[0]); fireEvent.click(key()[1]); expect(dots()).toEqual(all);
  });
  it('phones have no second picker under the calendar', () => {
    const css = readFileSync('src/components/calendar.module.css', 'utf-8');
    expect(css).toMatch(/\.cal, \.wrap > \[data-noprint\] \{ display: none; \}/); expect(css).not.toMatch(/\[data-noprint\] \{ order/);
  });
});

describe('PC 달력의 +N', () => {
  it('is a button that opens every event of that day under the week, and closes again', () => {
    const rs = Array.from({ length: 7 }, (_, i) => rec({ id: `m${i}`, name: `가나${i}`, listingType: 'general', dates: { subscriptionStart: '2026-12-16', subscriptionEnd: '2026-12-16' } }));
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-15T03:00:00Z')); render(<CalendarBoard records={rs} today="2026-12-15" />); vi.useRealTimers();
    const plus = screen.getByRole('button', { name: '12.16 일정 모두 보기, 3건 더' }); expect(plus.textContent).toBe('+3'); expect(screen.queryByTestId('cal-more')).toBeNull();
    fireEvent.click(plus); expect(plus.getAttribute('aria-expanded')).toBe('true'); expect(within(screen.getByTestId('cal-more')).getAllByRole('link')).toHaveLength(7); expect(screen.getByTestId('cal-more').textContent).toContain('일정 7건');
    fireEvent.click(within(screen.getByTestId('cal-more')).getByRole('button', { name: '닫기' })); expect(screen.queryByTestId('cal-more')).toBeNull();
  });
});

describe('구분 고르기의 글자 앞 (사용자가 찾은 오류, 2026-12-29: 납입 앞 네모, 밑줄이 글자보다 앞에서 시작)', () => {
  it('글자만 있다: 색 없는 빈칸이 밑줄을 앞으로 늘리지 않는다', () => {
    render(<CalendarBoard records={[]} today="2026-12-29" />);
    for (const t of ['신고서제출', '수요예측', '납입', '승인 만료']) expect(screen.getByRole('button', { name: t }).children).toHaveLength(0);
  });
});
