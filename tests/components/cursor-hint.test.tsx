// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CursorHint } from '@/components/CursorHint';

let mouse = true;
beforeEach(() => { mouse = true; vi.stubGlobal('matchMedia', () => ({ matches: mouse })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const page = () => render(<><nav><a href="/company/n/">메뉴</a></nav><a href="/company/a/"><b>가나</b></a><button data-cursor="목록 보기">47</button><a href="https://x.kr" target="_blank" rel="noreferrer">기사</a><p>글</p><CursorHint /></>);
const over = (t: string) => { fireEvent(screen.getByText(t), new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 80 })); return screen.queryByTestId('cursor-hint')?.textContent ?? ''; };
describe('커서 꼬리표 (PC)', () => {
  it('says what a click does, and is gone over plain text and the menu', () => {
    page(); expect([over('가나'), over('47'), over('기사'), over('글'), over('메뉴')]).toEqual(['기업 보기 →', '목록 보기 →', '원문 보기 ↗', '', '']);
  });
  it('goes away on scroll and when the mouse leaves', () => {
    page(); expect(over('가나')).not.toBe(''); fireEvent.scroll(window); expect(screen.queryByTestId('cursor-hint')).toBeNull();
    expect(over('가나')).not.toBe(''); fireEvent(document.documentElement, new MouseEvent('pointerleave')); expect(screen.queryByTestId('cursor-hint')).toBeNull();
  });
  it('never shows without a mouse (phones), takes no clicks and is hidden from screen readers', () => {
    page(); over('가나'); expect(screen.getByTestId('cursor-hint').getAttribute('aria-hidden')).toBe('true'); cleanup();
    mouse = false; page(); expect(over('가나')).toBe('');
    expect(readFileSync('src/components/cursorhint.module.css', 'utf8')).toMatch(/pointer-events: none/);
    expect(readFileSync('src/app/layout.tsx', 'utf8')).toContain('<CursorHint />');
  });
  it('정렬 단추와 펼침 단추에는 따로 적지 않아도 뜬다. 글자가 이미 보기·접기라고 말하는 단추는 되풀이하지 않는다', () => {
    const text = (el: Element) => { fireEvent.pointerMove(el, { clientX: 10, clientY: 10 }); return screen.queryByTestId('cursor-hint')?.textContent ?? ''; };
    render(<><table><thead><tr><th><button>공모금액</button></th></tr></thead></table><button aria-expanded="false">12건</button><button aria-expanded="true">9건</button><button aria-expanded="false">8건 모두 보기</button><input aria-expanded="false" aria-label="찾기" /><button data-cursor="이 연도 보기">2025</button><CursorHint /></>);
    expect(['공모금액', '12건', '9건', '8건 모두 보기', '2025'].map(n => text(screen.getByRole('button', { name: n })))).toEqual(['정렬하기', '목록 보기 →', '접기', '', '이 연도 보기 →']);
    expect(text(screen.getByLabelText('찾기'))).toBe('');
  });
});
