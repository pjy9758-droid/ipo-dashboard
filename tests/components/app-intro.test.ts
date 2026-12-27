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
describe('홈 화면 앱으로 열 때 로고가 왼쪽 글자부터 나타나기 (사용자 결정, 2026-12-27)', () => {
  it('앱으로 켤 때 한 번만, 브라우저로 열면 나오지 않는다', () => {
    const store = {}; expect(run(true, store)).toBe(true); expect(run(true, store)).toBe(false);
    expect(run(false)).toBe(false); expect(run(false, {}, true)).toBe(true);
  });
  it('저장소가 막힌 폰에서는 화면마다 되풀이되지 않게 아예 띄우지 않는다', () => { expect(run(true, null)).toBe(false); });
  it('본문보다 먼저 그려지고, 누르기를 막지 않으며, 1초 안에 저절로 사라진다', () => {
    expect(layout.indexOf('INTRO_SCRIPT }')).toBeLessThan(layout.indexOf('{children}')); expect(layout).toMatch(/<html lang="ko" suppressHydrationWarning>/);
    expect(layout).toMatch(/className="appIntro" aria-hidden="true"/);
    expect(css).toMatch(/\.appIntro \{ display: none; \}/); expect(css).toMatch(/html\[data-intro\] \.appIntro \{[^}]*pointer-events: none;[^}]*animation: introOut \.18s ease-out \.74s forwards;/);
    expect(css).toMatch(/@keyframes introOut \{ to \{ opacity: 0; visibility: hidden; \} \}/);
  });
  it('빈 화면에서 아홉 글자가 왼쪽부터 같은 간격으로, 흐려지거나 떠오르지 않고 바로 나타난다', () => {
    expect(layout).toContain("[...'ipoipoipo'].map((c, i) =>"); expect(layout).toMatch(/animationDelay: `\$\{120 \+ i \* 45\}ms`/);
    expect(css).toMatch(/\.appIntro i \{[^}]*animation: introPop 1ms linear both; \}/); expect(css).toMatch(/@keyframes introPop \{ from \{ visibility: hidden; \} to \{ visibility: visible; \} \}/); expect(css).not.toMatch(/introRise|introFade/);
    expect(120 + 8 * 45).toBeLessThan(740 - 200);   // 다 나온 뒤 읽을 틈
  });
});
