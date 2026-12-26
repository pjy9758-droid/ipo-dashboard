// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act, screen, fireEvent } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { RollNumber } from '@/components/RollNumber';
import { StackBar } from '@/components/StackBar';
import { useTween } from '@/components/useTween';
import { ListingsBoard } from '@/components/ListingsBoard';
import { rec } from '../helpers/record';

/** 기준을 바꾸면 숫자는 굴러가고 그래프는 새 값까지 움직인다 (사용자 요청, 2026-12-26). 움직이려면 같은 요소가 남아 값만 바뀌어야 한다 */
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const css = (f: string) => readFileSync(`src/${f}`, 'utf8');

describe('RollNumber', () => {
  it('reads as the plain text, and keeps the same digit column while its number changes', () => {
    const { container, rerender } = render(<RollNumber>+60.5%</RollNumber>); expect(container.textContent).toBe('+60.5%');
    const col = () => [...container.querySelectorAll<HTMLElement>('[data-digit]')]; const last = col().at(-1)!; expect(col().map(e => e.style.getPropertyValue('--d'))).toEqual(['6', '0', '5']);
    rerender(<RollNumber>+103.2%</RollNumber>); expect(container.textContent).toBe('+103.2%'); expect(col().at(-1)).toBe(last); expect(last.style.getPropertyValue('--d')).toBe('2');
    expect(container.querySelectorAll('span:not([data-digit])')).toHaveLength(0);   // 기호를 span으로 싸면 '이름표 span' 글자 크기 규칙이 먹어 작아진다
    rerender(<RollNumber>—</RollNumber>); expect(container.textContent).toBe('—');
  });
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
  it('is off for readers who asked for less motion', () => { expect(css('app/globals.css')).toMatch(/prefers-reduced-motion: reduce\) \{ \[data-anim\] \{ transition: none/); expect(css('components/rollnumber.module.css')).toMatch(/prefers-reduced-motion: reduce/); });
});
describe('상장기업 리스트', () => {
  const r = (id: string, listing: string, x: object = {}) => rec({ id, name: id, listingType: 'general', dates: { listing }, offer: { finalPrice: 100, priceBandLow: 80, priceBandHigh: 100 }, prices: { firstDayClose: 150, latest: 90 }, ...x } as never);
  it('changes the same bars and digits when the year changes', () => {
    render(<ListingsBoard records={[r('a', '2026-03-02'), r('b', '2025-03-03', { offer: { finalPrice: 80, priceBandLow: 80, priceBandHigh: 100 }, prices: { firstDayClose: 88, latest: 90 } })]} today="2026-12-26" asOf="2026-12-26" />);
    const bar = () => screen.getByTestId('m-3').querySelector<HTMLElement>('[data-anim]')!, dig = () => screen.getByTestId('avg-firstDay').querySelector('[data-digit]:last-of-type')!, b0 = bar(), d0 = dig(); expect(screen.getByTestId('avg-firstDay').textContent).toBe('첫날 수익률 평균+50.0%');
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2025' } }); expect(bar()).toBe(b0); expect(dig()).toBe(d0); expect(screen.getByTestId('m-3').querySelectorAll('[data-part]')).toHaveLength(1);
  });
  it('유형 choices sit on one line on phones', () => { expect(css('components/listings.module.css')).toMatch(/\.typeRow \{[^}]*flex-wrap: nowrap/); });
});
