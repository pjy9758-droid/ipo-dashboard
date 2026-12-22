// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { FreshPage } from '@/components/FreshPage';

let now = 0, hidden = false, asked = 0;
const see = (h: boolean) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')); }, wait = () => new Promise(r => setTimeout(r, 15));
const server = (build: string) => vi.stubGlobal('fetch', async (u: string) => { asked++; expect(u).toMatch(/version\.json\?/); return new Response(JSON.stringify({ build })); });
beforeEach(() => { now = 1e12; asked = 0; hidden = false; sessionStorage.clear(); vi.spyOn(Date, 'now').mockImplementation(() => now); vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => (hidden ? 'hidden' : 'visible')); });
afterEach(() => { cleanup(); document.body.innerHTML = ''; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('열려 있던 옛 화면은 저절로 새것으로', () => {
  it('reloads when the page just opened is an old copy, but only once per new version', async () => {
    server('2'); const go = vi.fn(); render(<FreshPage build="1" reload={go} path="/" />); await wait(); expect(go).toHaveBeenCalledTimes(1);
    cleanup(); render(<FreshPage build="1" reload={go} path="/" />); await wait(); expect(go).toHaveBeenCalledTimes(1);   // 그래도 옛것이면 되풀이하지 않는다
  });
  it('stays when it is the newest, or the server does not answer', async () => {
    const go = vi.fn(); server('1'); render(<FreshPage build="1" reload={go} path="/" />); await wait(); cleanup();
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); }); render(<FreshPage build="1" reload={go} path="/" />); await wait(); expect(go).not.toHaveBeenCalled();
  });
  it('checks again on coming back after five minutes away, not after a short look elsewhere', async () => {
    server('1'); const go = vi.fn(); render(<FreshPage build="1" reload={go} path="/" />); await wait(); server('2');
    see(true); now += 60_000; see(false); await wait(); expect(go).not.toHaveBeenCalled();
    see(true); now += 6 * 60_000; see(false); await wait(); expect(go).toHaveBeenCalledTimes(1);
  });
  it('never throws away what someone is doing: a game, typed text, an AI answer, the admin page', async () => {
    const go = vi.fn(), back = async () => { see(true); now += 6 * 60_000; see(false); await wait(); };
    for (const path of ['/ask/', '/admin/']) { server('1'); render(<FreshPage build="1" reload={go} path={path} />); await wait(); server('2'); await back(); cleanup(); }
    for (const html of ['<div role="dialog"></div>', '<textarea></textarea>']) { document.body.innerHTML = html; const t = document.querySelector('textarea'); if (t) t.value = '쓰던 제보'; server('1'); render(<FreshPage build="1" reload={go} path="/" />); await wait(); server('2'); await back(); cleanup(); }
    expect(go).not.toHaveBeenCalled();
  });
  it('is on every page, and the build writes its number where the page asks', () => {
    expect(readFileSync('src/app/layout.tsx', 'utf-8')).toContain('<FreshPage />'); expect(readFileSync('src/app/version.json/route.ts', 'utf-8')).toContain('NEXT_PUBLIC_BUILD'); expect(readFileSync('next.config.ts', 'utf-8')).toContain('GITHUB_RUN_ID');
  });
});
