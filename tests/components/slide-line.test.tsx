// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { SlideLine } from '@/components/SlideLine';

/** 고른 탭 밑줄: 다른 탭을 고르면 이전 자리에서 새 자리로 미끄러진다 (사용자 요청, 2026-12-26) */
const X: Record<string, number> = { a: 0, b: 100, c: 220 };
const moves: Keyframe[][] = [], ends: (() => void)[] = [];
beforeEach(() => {
  moves.length = 0; ends.length = 0;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { const x = X[this.id] ?? 0; return { left: x, top: 0, width: 50, height: 30, right: x + 50, bottom: 30 } as DOMRect; });
  HTMLElement.prototype.animate = function (k: Keyframe[]) { moves.push(k); return { set onfinish(f: () => void) { ends.push(f); } } as unknown as Animation; } as never;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); delete (HTMLElement.prototype as Partial<HTMLElement>).animate; });
const Tabs = ({ on, memo }: { on?: string; memo?: string }) => <div data-testid="box">{['a', 'b', 'c'].map(k => <button key={k} id={k} role="tab" aria-selected={k === on}>{k}</button>)}<SlideLine memo={memo} /></div>;
const line = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-slide]')!;

describe('SlideLine', () => {
  it('sits under the chosen tab without moving at first, then slides to the next one', () => {
    const { container, rerender } = render(<Tabs on="a" />); expect([line(container).style.left, line(container).style.top, line(container).style.width]).toEqual(['0px', '28px', '50px']); expect(moves).toHaveLength(0);
    rerender(<Tabs on="c" />); expect(line(container).style.left).toBe('220px'); expect(moves).toHaveLength(1); expect([moves[0][0].left, moves[0][1].left]).toEqual(['0px', '220px']);
    rerender(<Tabs on="c" />); expect(moves).toHaveLength(1);
  });
  it('hides when nothing is chosen, and does not slide back in from nowhere', () => {
    const { container, rerender } = render(<Tabs on="a" />); rerender(<Tabs />); expect(line(container).hidden).toBe(true); rerender(<Tabs on="b" />); expect(line(container).hidden).toBe(false); expect(moves).toHaveLength(0);
  });
  it('on a new page of the same menu it starts from where the last page left it; another menu does not', () => {
    render(<Tabs on="a" memo="일정" />); cleanup(); render(<Tabs on="b" memo="일정" />); expect(moves).toHaveLength(1); expect(moves[0][0].left).toBe('0px'); cleanup();
    render(<Tabs on="c" memo="통계" />); expect(moves).toHaveLength(1);
  });
  it('can follow another mark and sit below the letters', () => {
    const { container } = render(<div><a id="b"><span id="c" data-top-on="">일정</span></a><SlideLine on="[data-top-on]" gap={5} /></div>); expect([line(container).style.left, line(container).style.top]).toEqual(['220px', '33px']);
  });
  it('누른 메뉴에 회색 불이 들어왔다 사라지고, 화면이 바뀌어도 남아서 끝까지 꺼진다', () => {
    const { container, unmount } = render(<Tabs on="a" />); fireEvent.click(container.querySelector('#c')!);
    const f = document.querySelector<HTMLElement>('body > [data-press]')!; expect(f).toBeTruthy(); expect(container.contains(f)).toBe(false); expect(parseFloat(f.style.left)).toBeLessThan(220); expect(parseFloat(f.style.width)).toBeGreaterThan(50);
    const o = moves.find(k => 'opacity' in k[0])!; expect([o[0].opacity, o.at(-1)!.opacity]).toEqual([0, 0]); expect(Math.max(...o.map(x => Number(x.opacity)))).toBe(1);
    unmount(); expect(document.querySelector('[data-press]')).toBeTruthy(); ends.forEach(e => e()); expect(document.querySelector('[data-press]')).toBeNull();
  });
  it('the logo does not light up', () => { const { container } = render(<nav><a data-no-press="" id="b">로고</a><div><a id="c">일정</a><SlideLine /></div></nav>); fireEvent.click(container.querySelector('#b')!); expect(document.querySelector('[data-press]')).toBeNull(); });
  it('윈도우에서 애니메이션 효과를 끈 PC에서도 미끄러진다 (사용자 요청, 2026-12-28)', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true })); const { container, rerender } = render(<Tabs on="a" />); rerender(<Tabs on="b" />); expect(line(container).style.left).toBe('100px'); expect(moves).toHaveLength(1);
  });
});

describe('하나만 고르는 선택지의 빨간 줄', () => {
  it('slides to the newly pressed choice, and ignores the pick-many buttons', () => {
    const G = ({ on }: { on: string }) => <div>{['a', 'b', 'c'].map(k => <button key={k} id={k} type="button" aria-pressed={on === k}>{k}</button>)}<SlideLine pick /></div>;
    const { container, rerender } = render(<G on="a" />); expect(line(container).dataset.slide).toBe('pick'); expect(moves).toHaveLength(0);
    rerender(<G on="c" />); expect(line(container).style.left).toBe('220px'); expect(moves).toHaveLength(1);
    cleanup(); const many = render(<div><button id="a" type="button" data-check="filter" aria-pressed="true">일반</button><SlideLine pick /></div>); expect(line(many.container).hidden).toBe(true);
  });
  it('every pick-one group carries the line', () => {
    for (const [f, n] of [['CompeteBoard', 3], ['LeagueBoard', 1], ['ListingsBoard', 1], ['OverhangBoard', 1], ['PerformanceSection', 2], ['QuarterPricing', 1], ['StatsBoard', 2], ['YearCompare', 1], ['DisclosureSearch', 1], ['RisksBoard', 1]] as const)
      expect([f, (readFileSync(`src/components/${f}.tsx`, 'utf8').match(/<SlideLine pick/g) ?? []).length]).toEqual([f, n]);
    expect(readFileSync('src/app/globals.css', 'utf8')).toMatch(/\[data-slid\]:has\(> \[data-slide="pick"\]\) button\[aria-pressed="true"\]:not\(\[data-check\]\) \{ border-bottom-color: transparent !important; \}/);
  });
});
