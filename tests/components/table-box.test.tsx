// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { act, cleanup, render, screen } from '@testing-library/react';
import { TableBox } from '@/components/TableBox';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const size = (tableW: number, boxW: number, boxTop: number) => {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(tableW); vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(boxW);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'THEAD' ? 40 : 1000; });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: boxTop, height: 1000 }) as DOMRect);
};
const draw = () => { document.documentElement.style.setProperty('--stick', '60px'); render(<TableBox><table><thead><tr><th>회사</th></tr></thead><tbody><tr><td>갑</td></tr></tbody></table></TableBox>); return { box: screen.getByTestId('table-box'), head: document.querySelector('thead')! }; };
const scroll = async () => { await act(async () => { window.dispatchEvent(new Event('scroll')); await new Promise(r => requestAnimationFrame(r)); }); };

describe('긴 표: 안쪽 스크롤 없이 머리가 따라온다', () => {
  it('표가 상자에 맞으면 브라우저의 sticky에 맡긴다', async () => { size(800, 800, -300); const { box, head } = draw(); await scroll(); expect(box.dataset.wide).toBeUndefined(); expect(head.style.transform).toBe(''); });
  it('표가 상자보다 넓으면 옆으로만 밀고, 머리는 메뉴 아래까지 내려온다', async () => { size(1200, 900, -300); const { box, head } = draw(); await scroll(); expect(box.dataset.wide).toBe(''); expect(head.style.transform).toBe('translateY(360px)'); });
  it('표가 끝나면 머리도 멈추고, 아직 안 지났으면 제자리다', async () => {
    size(1200, 900, -5000); const a = draw(); await scroll(); expect(a.head.style.transform).toBe('translateY(960px)'); cleanup(); vi.restoreAllMocks();
    size(1200, 900, 200); const b = draw(); await scroll(); expect(b.head.style.transform).toBe('');
  });
  it('폰 메뉴의 실제 높이(94~95px)에 맞춰 붙는다: 낮게 잡으면 머리 윗부분이 메뉴 밑에 묻힌다', () => { expect(readFileSync('src/app/globals.css', 'utf8')).toMatch(/max-width: 960px\) \{ :root \{ --stick: 94px; \} \}/); });
  it('다섯 표가 모두 쓰고, 상자 안에 세로 스크롤을 만드는 규칙이 없다', () => {
    for (const f of ['listings', 'holdings', 'brokers', 'league', 'overhang']) { const css = readFileSync(`src/components/${f}.module.css`, 'utf8'); expect(css, f).not.toContain('max-height: calc(100vh'); expect(css, f).not.toMatch(/\.scroll \{[^}]*overflow/); expect(css, f).toMatch(/position: sticky; top: var\(--stick\)/); }
    for (const f of ['Listings', 'Holdings', 'Broker', 'League', 'Overhang']) expect(readFileSync(`src/components/${f}Board.tsx`, 'utf8'), f).toContain('<TableBox');
  });
});
