import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { HOLD_SCRIPT, INTRO_SCRIPT } from '@/lib/app-intro';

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

describe('첫 화면 자리 재기: 표시해 둔 폰에서 다음 한 번만 멈춘다 (폰이 띄우는 그림이 너무 빨리 지나가 캡처할 수 없어 만듦, 2026-12-27)', () => {
  const hold = (app: boolean, mark: boolean) => {
    let now = 0, reads = 0; const store: Record<string, string> = mark ? { hold: '1' } : {}, data: Record<string, string> = {}, late: [() => void, number][] = [];
    new Function('matchMedia', 'navigator', 'document', 'localStorage', 'performance', 'setTimeout', HOLD_SCRIPT)(() => ({ matches: app }), {}, { documentElement: { dataset: data } }, { getItem: (k: string) => store[k] ?? null, removeItem: (k: string) => { delete store[k]; } }, { now: () => { reads++; return now += 100; } }, (f: () => void, ms: number) => late.push([f, ms]));
    return { waited: now, reads, store, data, late };
  };
  it('표시가 없거나 브라우저로 열면 조금도 기다리지 않는다', () => { expect(hold(true, false)).toMatchObject({ reads: 0, data: {} }); expect(hold(false, true)).toMatchObject({ reads: 0, store: { hold: '1' } }); });
  it('폰의 그림을 4초 붙들고, 이어서 사이트의 첫 그림도 4초 멈춘 뒤 풀린다. 표시는 바로 지워 다시 멈추지 않는다', () => {
    const h = hold(true, true); expect(h.waited).toBeGreaterThanOrEqual(4000); expect(h.waited).toBeLessThan(4500); expect(h.store).toEqual({}); expect('hold' in h.data).toBe(true);
    expect(h.late[0][1]).toBe(4000); h.late[0][0](); expect('hold' in h.data).toBe(false); expect(css).toMatch(/html\[data-hold\] \.appIntro, html\[data-hold\] \.appIntro \* \{ animation-play-state: paused; \}/);
    expect(layout.indexOf('__html: HOLD_SCRIPT')).toBeLessThan(layout.indexOf('__html: INTRO_SCRIPT'));
  });
  it('표시를 남기는 페이지는 검색에 나오지 않는다', () => { const h = readFileSync('public/app-check/index.html', 'utf-8'); expect(h).toContain('noindex'); expect(h).toContain("localStorage.setItem('hold','1')"); });
});
