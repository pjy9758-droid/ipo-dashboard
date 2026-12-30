// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act, screen, fireEvent } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import { Roll, RollNumber } from '@/components/RollNumber';
import { StackBar } from '@/components/StackBar';
import { useTween } from '@/components/useTween';
import { Dashboard } from '@/components/Dashboard';
import { YearCompare } from '@/components/YearCompare';
import { AllotCalc } from '@/components/HomeExtras';
import { ListingsBoard } from '@/components/ListingsBoard';
import { yearlyStats } from '@/lib/yearly';
import { rec } from '../helpers/record';

/** 기준을 바꾸면 숫자는 굴러가고 그래프는 새 값까지 움직인다 (사용자 요청, 2026-12-26). 움직이려면 같은 요소가 남아 값만 바뀌어야 한다 */
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const css = (f: string) => readFileSync(`src/${f}`, 'utf8');

describe('RollNumber', () => {
  it('reads as the plain text, and keeps the same digit column while its number changes', () => {
    const { container, rerender } = render(<RollNumber>+60.5%</RollNumber>); expect(container.textContent).toBe('+60.5%');
    const col = () => [...container.querySelectorAll<HTMLElement>('[data-digit]')]; const last = col().at(-1)!; expect(col().map(e => e.style.getPropertyValue('--n'))).toEqual(['6', '0', '5']);
    rerender(<RollNumber>+103.2%</RollNumber>); expect(container.textContent).toBe('+103.2%'); expect(col().at(-1)).toBe(last); expect(last.style.getPropertyValue('--n')).toBe('2');
    expect(container.querySelectorAll('span:not([data-digit])')).toHaveLength(0);   // 기호를 span으로 싸면 '이름표 span' 글자 크기 규칙이 먹어 작아진다
    rerender(<RollNumber>—</RollNumber>); expect(container.textContent).toBe('—');
  });
});
describe('굴러가는 숫자를 넣은 세 곳 (사용자 요청)', () => {
  const T = '2026-12-26', L = (id: string, listing: string, listingType = 'general') => rec({ id, name: id, listingType, reviewOutcome: 'approved', dates: { listing, preReviewFiled: `${listing.slice(0, 4)}-01-05` }, offer: { finalPrice: 100 }, prices: { firstDayClose: 150 } } as never);
  it('no digit is a span, so label rules such as "span::after →" never reach it', () => { const { container } = render(<RollNumber>12</RollNumber>); expect(container.querySelector('span')).toBeNull(); });
  it('메인 단계 숫자', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${T}T03:00:00Z`) }); render(<Dashboard records={[L('가', '2026-12-01'), L('나', '2026-12-02', 'spac')]} meta={{ updatedAt: `${T}T01:00:00Z`, sources: {} } as never} today={T} />);
    const n = () => screen.getByTestId('stage-listed').querySelector('[data-digit]')!, d = n(); expect(screen.getByTestId('stage-listed').querySelector('b')!.textContent).toBe('2곳');
    fireEvent.click(screen.getByRole('button', { name: /^유형/ })); fireEvent.click(screen.getByRole('button', { name: '스팩' })); expect(n()).toBe(d); expect(screen.getByTestId('stage-listed').querySelector('b')!.textContent).toBe('1곳'); vi.useRealTimers();
  });
  it('통계 연도 비교 카드', () => { const two = [L('가', '2025-03-01'), L('나', '2026-03-02')]; render(<YearCompare records={two} years={yearlyStats(two, T)} today={T} />); const c = screen.getByTestId('cmp-listed'); expect(c.querySelectorAll('[data-digit]').length).toBeGreaterThanOrEqual(2); });
  it('배정 계산기 결과', () => { render(<AllotCalc records={[]} today={T} />); fireEvent.change(screen.getByLabelText('공모가'), { target: { value: '10000' } }); fireEvent.change(screen.getByLabelText('경쟁률'), { target: { value: '100' } }); const b = screen.getByTestId('allot-result').querySelector('b')!; expect(b.textContent).toMatch(/^약 [\d.]+주$/); expect(b.querySelector('[data-digit]')).toBeTruthy(); });
});
describe('그래프', () => {
  it('a live stack keeps an empty part so it can grow back, without counting it', () => {
    const P = (a: number, b: number) => <StackBar live caption={false} parts={[{ label: '상단', value: a, tone: 'up1' }, { label: '하단', value: b, tone: 'down1' }]} />;
    const { container, rerender } = render(P(1, 0)); const kids = () => [...container.querySelector('[data-fill]')!.children] as HTMLElement[]; const down = kids()[1];
    expect(down.style.width).toBe('0%'); expect(container.querySelectorAll('[data-seg]')).toHaveLength(1); rerender(P(1, 1)); expect(kids()[1]).toBe(down); expect(down.style.width).toBe('50%');
  });
  it('a line moves through the values in between and ends exactly on the new ones', () => {
    const q: FrameRequestCallback[] = []; vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => q.push(f)); vi.stubGlobal('cancelAnimationFrame', () => {});
    let seen: (number | null)[] = []; const L = ({ v }: { v: (number | null)[] }) => { seen = useTween(v, 100); return null; };
    const { rerender } = render(<L v={[0, 10, null]} />); expect(seen).toEqual([0, 10, null]); rerender(<L v={[100, 10, 5]} />); const run = (t: number) => act(() => { q.shift()!(t); });
    run(0); run(50); expect(seen[0]).toBeGreaterThan(0); expect(seen[0]).toBeLessThan(100); run(100); expect(seen).toEqual([100, 10, 5]);
  });
  it('윈도우에서 애니메이션 효과를 끈 PC에서도 그래프와 숫자는 이어져 움직인다 (사용자 요청, 2026-12-28)', () => {
    expect(css('app/globals.css')).not.toMatch(/prefers-reduced-motion: reduce\) \{ \[data-anim\]/); expect(css('components/rollnumber.module.css')).not.toContain('prefers-reduced-motion'); expect(css('components/useTween.ts')).not.toContain('prefers-reduced-motion');
  });
});
describe('상장기업 리스트', () => {
  const r = (id: string, listing: string, x: object = {}) => rec({ id, name: id, listingType: 'general', dates: { listing }, offer: { finalPrice: 100, priceBandLow: 80, priceBandHigh: 100 }, prices: { firstDayClose: 150, latest: 90 }, ...x } as never);
  it('changes the same bars and digits when the year changes', () => {
    render(<ListingsBoard records={[r('a', '2026-03-02'), r('b', '2025-03-03', { offer: { finalPrice: 80, priceBandLow: 80, priceBandHigh: 100 }, prices: { firstDayClose: 88, latest: 90 } })]} today="2026-12-26" asOf="2026-12-26" />);
    const bar = () => screen.getByTestId('m-3').querySelector<HTMLElement>('[data-anim]')!, dig = () => screen.getByTestId('avg-firstDay').querySelector('[data-digit]:last-of-type')!, b0 = bar(), d0 = dig(); expect(screen.getByTestId('avg-firstDay').textContent).toContain('첫날 수익률 평균+50.0%');
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2025' } }); expect(bar()).toBe(b0); expect(dig()).toBe(d0); expect(screen.getByTestId('m-3').querySelectorAll('[data-part]')).toHaveLength(1);
  });
  it('유형 choices sit on one line on phones', () => { expect(css('components/listings.module.css')).toMatch(/\.typeRow \{[^}]*flex-wrap: nowrap/); });
});
describe('사이트 전체 (사용자 요청, 2026-12-28)', () => {
  it('Roll은 구역 안의 숫자를 모두 굴리고, 링크와 고르기 칸은 그대로 둔다', () => {
    const { container } = render(<Roll><p>딜 {12}건 <b>{'3.5%'}</b></p><a href="/">제34호스팩</a><select aria-label="해"><option>2026년</option></select></Roll>);
    expect(container.querySelector('p')!.textContent).toBe('딜 12건 3.5%'); expect(container.querySelectorAll('p [data-digit]')).toHaveLength(4); expect(container.querySelectorAll('a [data-digit], option [data-digit]')).toHaveLength(0);
  });
  it('값이 바뀌어도 같은 자리의 숫자가 이어진다', () => {
    const V = (n: number) => <Roll><p>딜 {n}건</p></Roll>; const { container, rerender } = render(V(9)), last = () => [...container.querySelectorAll('[data-digit]')].at(-1)!, d = last(); rerender(V(120)); expect(last()).toBe(d); expect(container.textContent).toBe('딜 120건');
  });
  it('좁은 칸에서도 숫자가 중간에 끊기지 않게 낱말마다 묶는다', () => {
    const { container } = render(<Roll><p>상장 {1234}곳, 26.12.28 기준</p></Roll>); const w = [...container.querySelectorAll('[data-word]')]; expect(w.map(e => e.textContent)).toEqual(['1234곳,', '26.12.28']); expect(container.textContent).toBe('상장 1234곳, 26.12.28 기준'); expect(css('components/rollnumber.module.css')).toMatch(/\.w \{[^}]*white-space: nowrap/);
  });
  it('고르는 기준이 있는 화면은 모두 숫자가 굴러간다', () => {
    for (const f of ['Overhang', 'Queue', 'Subscription', 'Weekly', 'Calendar', 'Stats', 'League', 'Compete', 'Holdings', 'Broker', 'Estimates', 'Deals', 'Risks', 'Listings']) expect(css(`components/${f}Board.tsx`), f).toMatch(/<Roll(Number)?>|<FitLine/);
    for (const f of ['Dashboard', 'PerformanceSection', 'PricingGroups', 'YearCompare', 'FitLine']) expect(css(`components/${f}.tsx`), f).toMatch(/<Roll(Number)?>/);
  });
  it('너비로 크기를 보이는 막대는 모두 움직이고, 새로 나타날 때도 0에서 자라난다', () => {
    const bad = readdirSync('src/components').filter(f => f.endsWith('.tsx') && !/Admin|HScroll/.test(f)).flatMap(f => css(`components/${f}`).split('\n').filter(l => /style=\{\{ (width|height|flexGrow): [^}]*(\* 100|share|r\.)/.test(l) && !l.includes('data-anim')).map(l => `${f}: ${l.trim().slice(0, 80)}`));
    expect(bad).toEqual([]); expect(css('app/globals.css')).toMatch(/@starting-style \{ \[data-anim\]/);
  });
  it('통계의 기간별 막대는 연도를 바꿔도 같은 막대가 이어진다', () => { expect(css('components/QuarterPricing.tsx')).not.toContain('key={`${unit}${year}`}'); });
});
