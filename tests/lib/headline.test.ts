import { describe, it, expect } from 'vitest';
import { boardWeek, nextWeek, weekSchedule, upcomingEvents, todayHeadline } from '@/lib/headline';
import { rec } from '../helpers/record';

describe('weekSchedule', () => {
  const rs = [
    rec({ id: 'ga', name: '가', dates: { demandForecastStart: '2026-12-15', demandForecastEnd: '2026-12-16' } }),
    rec({ id: 'na', name: '나', dates: { subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18', listing: '2026-12-24' } }),
    rec({ id: 'da', name: '다', dates: { listing: '2026-12-18' } }),
  ];
  it('today (Monday) through Friday, events on their start days', () => {
    const w = weekSchedule(rs, '2026-12-14');
    expect(w.map(d => d.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
    expect(w[1].events).toEqual([{ id: 'ga', name: '가', kind: '수요예측' }]);
    expect(w[3].events).toEqual([{ id: 'na', name: '나', kind: '청약' }]);
    expect(w[4].events).toEqual([{ id: 'da', name: '다', kind: '상장' }]);
  });
  it('mid-week still shows the whole week from Monday, past days included', () => {
    const w = weekSchedule(rs, '2026-12-17');
    expect(w.map(d => d.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
    expect(w[1].events).toEqual([{ id: 'ga', name: '가', kind: '수요예측' }]);
  });
  it('on a weekend still shows the week that is ending, like the counts of new filings (월~일이 한 주)', () => {
    for (const d of ['2026-12-12', '2026-12-13']) expect(weekSchedule(rs, d).map(x => x.date), d).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
    expect(weekSchedule(rs, '2026-12-14')[0].date).toBe('2026-12-14');
  });
  it('through Saturday 다음 주 is the coming Monday, not the week after it', () => {
    const l = [rec({ id: 'mon', name: '월상장', dates: { listing: '2026-12-28' } }), rec({ id: 'far', name: '다다음', dates: { listing: '2027-01-05' } })];
    for (const d of ['2026-12-25', '2026-12-26']) expect(nextWeek(l, d).find(x => x[0] === '상장')![1], d).toEqual(['mon']);
  });
  it('upcoming events after today, sorted', () => {
    expect(upcomingEvents(rs, '2026-12-17')[0]).toEqual({ date: '2026-12-17', id: 'na', name: '나', kind: '청약' });
  });
});

describe('todayHeadline: 줄 맨 앞에 쉼표가 오지 않게', () => {
  it('no part starts with a comma; the comma rides on the end of the part before it', () => {
    const rs = [rec({ id: 'a', name: 'a', dates: { listing: '2026-12-21' } }), rec({ id: 'b', name: 'b', dates: { listing: '2026-12-22' } }),
      rec({ id: 'c', name: 'c', dates: { listing: '2026-12-23' } }), rec({ id: 'd', name: 'd', dates: { listing: '2026-12-24' } })];
    const parts = todayHeadline(rs, '2026-12-21', 14);
    expect(parts.every(p => !p.text.startsWith(','))).toBe(true);
    expect(parts.map(p => p.text + (p.after ?? '')).join('')).toBe('오늘 1곳 상장, 이번 주 4곳 상장, 14곳은 공모를 기다리는 중');
  });
});

describe('todayHeadline: 숫자 조각은 눌러서 회사를 볼 수 있게', () => {
  it('event parts carry the companies behind them; the waiting part is marked', () => {
    const rs = [rec({ id: 'a', name: 'a', dates: { listing: '2026-12-21' } }), rec({ id: 'b', name: 'b', dates: { listing: '2026-12-22' } }),
      rec({ id: 'c', name: 'c', dates: { listing: '2026-12-23' } })];
    const parts = todayHeadline(rs, '2026-12-21', 14);
    expect(parts.find(p => p.text === '1곳 상장')!.ids).toEqual(['a']);
    expect(parts.find(p => p.text === '3곳 상장')!.ids).toEqual(['a', 'b', 'c']);   // 이번 주 전체, 오늘 포함
    expect(parts.find(p => p.text.startsWith('14곳'))!.waiting).toBe(true);
  });
});

describe('머리 문장: 이번 주는 월~금 전체', () => {
  const l = (id: string, listing: string) => rec({ id, name: id, dates: { listing } });
  const say = (rs: ReturnType<typeof l>[]) => todayHeadline(rs, '2026-12-22', 0).map(p => p.text + (p.after ?? '')).join('');
  const week = [l('월', '2026-12-21'), l('화', '2026-12-22'), l('수', '2026-12-23'), l('목', '2026-12-24')];
  it('counts days already past and today, and links to all of them', () => {
    expect(say(week)).toBe('오늘 1곳 상장, 이번 주 4곳 상장, 공모를 기다리는 곳은 없음');
    expect(todayHeadline(week, '2026-12-22', 0).filter(p => p.ids).at(-1)!.ids).toEqual(['월', '화', '수', '목']);
  });
  it('does not repeat the week when today is all there is, and keeps a week whose events are over', () => {
    expect(say([week[1]])).toBe('오늘 1곳 상장, 공모를 기다리는 곳은 없음');
    expect(say([week[0]])).toBe('이번 주 1곳 상장, 공모를 기다리는 곳은 없음');
  });
});

describe('일정이 없는 주', () => {
  it('is cut at the comma too, so phones can break the line there', () => {
    const cut = (n: number) => todayHeadline([], '2027-01-04', n).map(p => p.text + (p.after ?? ''));
    expect(cut(11)).toEqual(['이번 주 공모 일정은 없고,', ' ', '11곳은', ' 공모를 기다리는 중']); expect(cut(0)).toEqual(['이번 주 공모 일정은 없고,', ' 공모를 기다리는 곳도 없음']);
    expect(todayHeadline([], '2027-01-04', 11).find(p => p.waiting)!.text).toBe('11곳은');
  });
});

describe('한 주는 일요일에 시작한다: 일요일의 이번 주는 다가오는 월~금 (사용자 결정, 2026-12-27)', () => {
  const r = (id: string, dates: object, extra: object = {}) => ({ id, name: id, listingType: 'general', dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-07-01', ...dates }, offer: {}, reviewOutcome: 'approved', prices: {}, results: {} , ...extra }) as unknown as Parameters<typeof boardWeek>[0][number];
  const rs = [r('지난', { listing: '2026-12-24' }), r('올', { listing: '2026-12-29' }), r('철회', { subscriptionStart: '2026-12-30' }, { reviewOutcome: 'withdrawn' }), r('뒤', { demandForecastStart: '2027-01-04' })];
  it('토요일까지는 끝나는 주, 일요일부터 새 주', () => {
    expect(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map(d => { return boardWeek(rs, d).days[0].date; }))
      .toEqual(['2026-12-21', '2026-12-21', '2026-12-28', '2026-12-28']);
  });
  it('일요일에는 철회한 회사를 빼고, 큰 문장도 새 주로 말한다', () => {
    expect(boardWeek(rs, '2026-12-27').days.flatMap(d => d.events.map(e => e.id))).toEqual(['올']);
    const say = (l: typeof rs, d: string) => todayHeadline(l, d, 4).map(p => p.text + (p.after ?? '')).join('');
    expect(say(rs, '2026-12-26')).toMatch(/^이번 주 1곳 상장, 4곳은/); expect(say(rs, '2026-12-27')).toMatch(/^이번 주 1곳 상장, 4곳은/); expect(todayHeadline(rs, '2026-12-27', 4).find(p => p.ids)!.ids).toEqual(['올']);
    expect(say([rs[3]], '2026-12-27')).toMatch(/^이번 주 공모 일정은 없고, 4곳은/);
    expect(nextWeek(rs, '2026-12-27').find(x => x[0] === '수요예측')![1]).toEqual(['뒤']); expect(nextWeek(rs, '2026-12-26').find(x => x[0] === '상장')![1]).toEqual(['올']);
  });
  it('그 주가 비면 그 뒤의 첫 일정을 알려 준다', () => {
    expect(boardWeek([rs[0], rs[3]], '2026-12-27').later).toMatchObject({ id: '뒤', date: '2027-01-04', kind: '수요예측' });
    expect(boardWeek(rs, '2026-12-27').later).toBeUndefined(); expect(boardWeek([rs[3]], '2026-12-28').later).toMatchObject({ id: '뒤' });
  });
});
