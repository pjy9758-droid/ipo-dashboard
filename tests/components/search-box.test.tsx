// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { SearchBox } from '@/components/SearchBox';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const index = [
  { id: 'el', n: '엘리스', m: '코스닥', s: '상장', d: '2026-10-20', b: ['미래'] },
  { id: 'yu', n: '유캐스트', m: '코스닥', s: '상장', d: '2026-11-30', b: ['유진'] },
];

describe('SearchBox', () => {
  it('loads the index once on focus and lists matching companies linking to their pages', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => index }));
    vi.stubGlobal('fetch', fetchMock);
    render(<SearchBox />);
    const box = screen.getByRole('combobox', { name: '회사·주관사 검색' });
    fireEvent.focus(box); fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '엘리' } });
    const opt = await screen.findByRole('option', { name: /엘리스/ });
    expect(opt.textContent).toContain('상장'); expect(opt.textContent).toContain('미래');
    expect(opt.querySelector('a')!.getAttribute('href')).toMatch(/\/company\/el\/?$/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('moves with the arrow keys and opens the chosen company with Enter', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => index })));
    render(<SearchBox />);
    const box = screen.getByRole('combobox', { name: '회사·주관사 검색' });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '스' } });
    await screen.findAllByRole('option');
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this.getAttribute('href')!); });
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(clicked).toEqual([expect.stringMatching(/^\/company\/yu\/?$/)]));
  });
  it('says so when nothing matches', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => index })));
    render(<SearchBox />);
    const box = screen.getByRole('combobox', { name: '회사·주관사 검색' });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '없는회사' } });
    expect(await screen.findByText('찾는 회사가 없습니다')).toBeTruthy();
  });
});

describe('휴대폰 돋보기', () => {
  it('opens the search over the whole first row with the cursor in it, and closes again', () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => index })));
    const { container } = render(<SearchBox />); const wrap = container.firstElementChild!;
    expect(wrap.getAttribute('data-wide')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '검색 열기' }));
    const box = screen.getByRole('combobox', { name: '회사·주관사 검색' });
    expect(wrap.getAttribute('data-wide')).toBe('1'); expect(document.activeElement).toBe(box);
    fireEvent.change(box, { target: { value: '엘리' } }); fireEvent.click(screen.getByRole('button', { name: '검색 닫기' }));
    expect(wrap.getAttribute('data-wide')).toBeNull(); expect((box as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: '검색 열기' })); fireEvent.keyDown(box, { key: 'Escape' }); expect(wrap.getAttribute('data-wide')).toBeNull();
  });
  it('has one X only, keeps the bar height, and shows each result on two lines', () => {
    const css = readFileSync('src/components/searchbox.module.css', 'utf8');
    expect(css).toMatch(/::-webkit-search-cancel-button \{ display: none; \}/); expect(css).toMatch(/\.list a > span \{ display: flex;/); expect(css).not.toMatch(/\.list span \{ display: block/);
    expect(readFileSync('src/components/sitenav.module.css', 'utf8')).toMatch(/\.searchDesk \{ order: 2;[^}]*min-height: 38px/);
  });
  it('the magnifier and the close button are for phones only', () => {
    const css = readFileSync('src/components/searchbox.module.css', 'utf8');
    expect(css).toMatch(/^\.icon \{ display: none; \}/m); expect(css).toMatch(/@media \(max-width: 960px\) \{[^@]*\.wrap:not\(\[data-wide\]\) \.input \{ display: none; \}/);
  });
});
