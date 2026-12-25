// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import { LeagueBoard } from '@/components/LeagueBoard';
import { BrokerBoard } from '@/components/BrokerBoard';
import { ListingsBoard } from '@/components/ListingsBoard';
import { QuarterPricing } from '@/components/QuarterPricing';
import { guideStats } from '@/lib/guide';
import { rec } from '../helpers/record';

/** 연초(1~3월): 건수는 올해 그대로, 목록은 작년 회사를 이어서, 연도 하나로 여는 화면은 작년으로 (사용자 결정, 2026-12-24) */
const L = (id: string, listing: string, x: object = {}) => rec({ id, name: id, listingType: 'general', reviewOutcome: 'approved', dates: { listing, subscriptionStart: listing, subscriptionEnd: listing }, offer: { finalPrice: 10000, underwriters: ['삼성증권(주)'], syndicate: [{ name: '삼성증권', role: '대표', amount: 1e10 }] }, prices: { firstDayClose: 9000 }, ...x } as never);
const V = (id: string, reviewResult: string, reviewOutcome: string) => rec({ id, name: id, listingType: 'general', reviewOutcome, dates: { preReviewFiled: '2026-05-01', reviewResult } } as never);
const old = [L('작년하나', '2026-12-24'), L('작년둘', '2026-11-02'), L('재작년', '2025-12-30'), V('작년철회', '2026-12-03', 'withdrawn'), V('재작년철회', '2025-12-03', 'withdrawn')];
const meta = { updatedAt: '2027-01-04T01:00:00Z', sources: {} } as never;
const at = (d: string) => { vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${d}T03:00:00Z`) }); };
beforeEach(() => { sessionStorage.clear(); history.replaceState(null, '', '/'); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('메인 목록', () => {
  const show = (rs: object[], d = '2027-01-04') => { at(d); render(<Dashboard records={rs as never} meta={meta} today={d} />); };
  const names = () => screen.getAllByTestId('company-row').map(r => r.querySelector('b')!.textContent);
  const tab = (re: RegExp) => screen.getByRole('tab', { name: re });
  it('opens on 상장 even with nothing listed yet, counts this year only, and goes on with last year under its year', () => {
    show(old); expect(tab(/^상장\s*0/).getAttribute('aria-selected')).toBe('true');
    expect(names()).toEqual(['작년하나', '작년둘']); expect(screen.getByTestId('year-divider').textContent).toBe('2026년 상장 2곳'); expect(screen.getByTestId('year-none').textContent).toBe('2027년에 상장한 회사 아직 없음');
  });
  it('puts this year first, numbering each year from 1', () => {
    show([...old, L('올해하나', '2027-01-04')]); expect(tab(/^상장\s*1$/)).toBeTruthy(); expect(names()).toEqual(['올해하나', '작년하나', '작년둘']);
    expect(screen.queryByTestId('year-none')).toBeNull(); const list = screen.getByTestId('company-list'); expect([...list.children].map(x => (x as HTMLElement).dataset.testid)).toEqual(['company-row', 'year-divider', 'company-row', 'company-row']);
    expect(screen.getAllByTestId('company-row').map(r => r.querySelector('span')!.textContent)).toEqual(['1', '1', '2']);
  });
  it('does the same for 심사 결과', () => { show(old); fireEvent.click(tab(/^심사 결과\s*0/)); expect(names()).toEqual(['작년철회']); expect(screen.getByTestId('year-divider').textContent).toBe('2026년 심사 결과 1곳'); expect(screen.getByTestId('year-none').textContent).toBe('2027년에 나온 심사 결과 아직 없음'); });
  it('위 숫자 줄: while this year is still 0, last year’s count sits under it and opens just those companies', () => {
    show(old); const cell = (k: string) => screen.getByTestId(`stage-${k}`).parentElement!, last = (k: string) => within(cell(k)).queryByTestId('last-year');
    expect(cell('listed').textContent).toBe('상장0곳2026년 2곳'); expect(cell('result').textContent).toBe('심사 결과0곳2026년 1곳');   // '1월 0곳'은 되풀이라 자리를 내준다
    expect(last('review')).toBeNull(); expect(last('listed')!.tagName).toBe('BUTTON');
    fireEvent.click(last('result')!); expect(names()).toEqual(['작년철회']); expect(document.body.textContent).toContain('2026년 심사 결과 1곳'); expect(screen.queryByTestId('year-none')).toBeNull();
    fireEvent.click(last('listed')!); expect(names()).toEqual(['작년하나', '작년둘']);
  });
  it('위 숫자 줄: gone once this year has one, and from April', () => {
    show([...old, L('올해하나', '2027-01-04')]); expect(screen.getByTestId('stage-listed').textContent).toBe('상장1곳1월 1곳'); expect(screen.getAllByTestId('last-year')).toHaveLength(1); cleanup();
    show(old, '2027-04-01'); expect(screen.queryByTestId('last-year')).toBeNull(); expect(screen.getByTestId('stage-listed').textContent).toBe('상장0곳4월 0곳');
  });
  it('stops at the end of March, and other tabs never go back a year', () => {
    show([...old, L('올해하나', '2027-01-04')], '2027-04-01'); expect(names()).toEqual(['올해하나']); expect(screen.queryByTestId('year-divider')).toBeNull(); cleanup();
    show(old); fireEvent.click(tab(/^예비심사 중/)); expect(screen.queryByTestId('year-divider')).toBeNull();
  });
  it('the market numbers are last year’s, and say so', () => { show(old); const f = screen.getByTestId('facts'); expect(f.textContent).toContain('2026.01 – 2026.12'); expect(f.textContent).toContain('상장2곳'); cleanup(); show([...old, L('올해하나', '2027-01-04')], '2027-04-01'); expect(screen.getByTestId('facts').textContent).toContain('2027.01 – 2027.04'); });
});
describe('연도 하나로 여는 화면', () => {
  it('open on last year until the end of March', () => {
    const T = '2027-01-04', y = (n: string) => (screen.getByLabelText(n) as HTMLSelectElement).value;
    render(<LeagueBoard records={old} today={T} asOf={T} />); expect(y('상장 연도')).toBe('2026'); cleanup();
    render(<BrokerBoard records={old} today={T} asOf={T} />); expect([y('비교 연도 1'), y('비교 연도 2')]).toEqual(['2025', '2026']); cleanup();
    render(<QuarterPricing rows={old} today={T} />); fireEvent.click(screen.getByRole('button', { name: '월별' })); expect(y('연도')).toBe('2026'); cleanup();
    render(<LeagueBoard records={old} today="2027-04-01" asOf={T} />); expect(y('상장 연도')).toBe('2027');
  });
  it('the listed-company list shows both years together, and either one alone', () => {
    const T = '2027-01-04', rs = [...old, L('올해하나', '2027-01-04')]; render(<ListingsBoard records={rs} today={T} asOf={T} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2026~2027년 상장 3곳'); expect(screen.getAllByTestId('listing-row')).toHaveLength(3);
    const pick = screen.getByLabelText('상장 연도'); fireEvent.change(pick, { target: { value: '2027' } }); expect(screen.getAllByTestId('listing-row')).toHaveLength(1);
    fireEvent.change(pick, { target: { value: 'recent' } }); expect(screen.getAllByTestId('listing-row')).toHaveLength(3); cleanup();
    render(<ListingsBoard records={rs} today="2027-04-01" asOf={T} />); expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2027년 상장 1곳'); expect(within(screen.getByLabelText('상장 연도')).queryByText('2026~2027년')).toBeNull();
  });
  it('the guide quotes last year', () => { const g = guideStats(old, '2027-01-04'); expect([g.year, g.listed]).toEqual([2026, 2]); });
});
