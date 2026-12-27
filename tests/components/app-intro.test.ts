import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { INTRO_SCRIPT } from '@/lib/app-intro';

const css = readFileSync('src/app/globals.css', 'utf-8'), layout = readFileSync('src/app/layout.tsx', 'utf-8');
/** 스크립트를 흉내 낸 창에서 돌린다: 앱으로 연 창인지, 이 창에서 이미 보였는지 */
const run = (app: boolean, store: Record<string, string> | null = {}, ios = false) => {
  const data: Record<string, string> = {};
  const win = { matchMedia: () => ({ matches: app }), navigator: { standalone: ios }, document: { documentElement: { dataset: data } }, setTimeout: () => 0,
    get sessionStorage() { if (!store) throw new Error('막힘'); return { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } }; } };
  new Function('window', 'matchMedia', 'navigator', 'document', 'sessionStorage', 'setTimeout', `with(window){${INTRO_SCRIPT}}`)(win, win.matchMedia, win.navigator, win.document, undefined, win.setTimeout);
  return 'intro' in data;
};
describe('홈 화면 앱으로 열 때 로고가 스윽 나타나기 (사용자 결정, 2026-12-27)', () => {
  it('앱으로 켤 때 한 번만, 브라우저로 열면 나오지 않는다', () => {
    const store = {}; expect(run(true, store)).toBe(true); expect(run(true, store)).toBe(false);
    expect(run(false)).toBe(false); expect(run(false, {}, true)).toBe(true);
  });
  it('저장소가 막힌 폰에서는 화면마다 되풀이되지 않게 아예 띄우지 않는다', () => { expect(run(true, null)).toBe(false); });
  it('본문보다 먼저 그려지고, 누르기를 막지 않으며, 1초 안에 저절로 사라진다', () => {
    expect(layout.indexOf('INTRO_SCRIPT }')).toBeLessThan(layout.indexOf('{children}')); expect(layout).toMatch(/<html lang="ko" suppressHydrationWarning>/);
    expect(layout).toMatch(/className="appIntro" aria-hidden="true"/);
    expect(css).toMatch(/\.appIntro \{ display: none; \}/); expect(css).toMatch(/html\[data-intro\] \.appIntro \{[^}]*pointer-events: none;[^}]*animation: introOut \.22s ease-out \.68s forwards;/);
    expect(css).toMatch(/@keyframes introOut \{ to \{ opacity: 0; visibility: hidden; \} \}/);
  });
  it('움직임을 줄인 폰에서는 떠오르지 않고 서서히 보이기만 한다', () => { expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ html\[data-intro\] \.appIntro span \{ animation-name: introFade; \} \}/); });
});
