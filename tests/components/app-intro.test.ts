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
describe('홈 화면 앱으로 열 때 폰이 띄운 작은 ipo에서 ipoipoipo로 이어지기 (사용자 결정, 2026-12-27)', () => {
  it('앱으로 켤 때 한 번만, 브라우저로 열면 나오지 않는다', () => {
    const store = {}; expect(run(true, store)).toBe(true); expect(run(true, store)).toBe(false);
    expect(run(false)).toBe(false); expect(run(false, {}, true)).toBe(true);
  });
  it('저장소가 막힌 폰에서는 화면마다 되풀이되지 않게 아예 띄우지 않는다', () => { expect(run(true, null)).toBe(false); });
  it('본문보다 먼저 그려지고, 누르기를 막지 않으며, 1초 안에 저절로 사라진다', () => {
    expect(layout.indexOf('INTRO_SCRIPT }')).toBeLessThan(layout.indexOf('{children}')); expect(layout).toMatch(/<html lang="ko" suppressHydrationWarning>/);
    expect(layout).toMatch(/className="appIntro" aria-hidden="true"/);
    expect(css).toMatch(/\.appIntro \{ display: none; --intro-from/); expect(css).toMatch(/html\[data-intro\] \.appIntro \{[^}]*pointer-events: none;[^}]*animation: introOut \.18s ease-out \.92s forwards;/);
    expect(css).toMatch(/@keyframes introOut \{ to \{ opacity: 0; visibility: hidden; \} \}/);
  });
  it('가운데 까만 ipo가 작게 바로 보이다가 커지며 빨개지고, 왼쪽 ipo, 오른쪽 ipo가 차례로 붙는다', () => {
    expect(layout).toContain('<span><i>ipo</i><b>ipo</b><i>ipo</i></span>');
    expect(css).toMatch(/\.appIntro \{[^}]*--intro-from: \.\d+;/);   // 폰이 띄운 그림의 크기에 맞추는 값
    expect(css).toMatch(/@keyframes introGrow \{ from \{ transform: scale\(var\(--intro-from\)\); \} \}/); expect(css).toMatch(/@keyframes introRed \{ from \{ color: var\(--g900\); \} \}/);
    const at = (sel: string) => +css.match(new RegExp(`\\.appIntro ${sel} \\{[^}]*animation: introPop 1ms linear (\\.\\d+)s both;`))![1];
    expect(at('i:first-child')).toBeLessThan(at('i:last-child')); expect(at('i:last-child')).toBeLessThan(.92 - .2);   // 다 나온 뒤 읽을 틈
  });
});
