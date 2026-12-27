// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { SiteFooter } from '@/components/SiteFooter';
import { howToInstall } from '@/lib/install-help';
import manifest from '@/app/manifest';
import { androidManifest, samsungManifest, ANDROID_MANIFEST_SCRIPT } from '@/lib/app-manifest';

afterEach(() => { cleanup(); delete (window as { __install?: unknown }).__install; });
const UA = {
  galaxy: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
};
describe('홈 화면에 추가하기', () => {
  const btn = () => screen.getByRole('button', { name: '휴대폰에 앱처럼 설치하기' });
  it('sits next to the report button', () => {
    render(<SiteFooter />); const all = screen.getAllByRole('button').map(b => b.textContent);
    expect(all.indexOf('휴대폰에 앱처럼 설치하기')).toBe(all.indexOf('오류 제보·건의사항') + 1);
  });
  it('opens the browser’s own window when the browser offers one, and only once per offer', async () => {
    const prompt = vi.fn(async () => {}); (window as { __install?: unknown }).__install = { prompt, userChoice: Promise.resolve({ outcome: 'dismissed' }) };
    render(<SiteFooter />); fireEvent.click(btn()); await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('install-help')).toBeNull();
    fireEvent.click(btn()); await waitFor(() => expect(screen.getByTestId('install-help')).toBeTruthy()); expect(prompt).toHaveBeenCalledTimes(1);
  });
  it('explains the steps when the browser offers no window; pressing again folds them', async () => {
    render(<SiteFooter />); fireEvent.click(btn()); expect((await screen.findByTestId('install-help')).textContent).toContain('홈 화면');
    fireEvent.click(btn()); await waitFor(() => expect(screen.queryByTestId('install-help')).toBeNull());
  });
  it('gives the steps of the browser in use', () => {
    expect(howToInstall(UA.iphone, 5)).toContain('공유'); expect(howToInstall(UA.ipad, 5)).toContain('공유');
    expect(howToInstall(UA.samsung, 5)).toContain('현재 페이지 추가'); expect(howToInstall(UA.galaxy, 5)).toContain('홈 화면에 추가');
    expect(howToInstall(UA.galaxy + ' KAKAOTALK 25.1', 5)).toContain('다른 브라우저'); expect(howToInstall(UA.iphone + ' NAVER(inapp)', 5)).toContain('다른 브라우저');
  });
  it('is for phones and tablets, and gone once opened from the home screen', () => {
    const css = readFileSync('src/components/sitefooter.module.css', 'utf-8');
    expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\), \(display-mode: standalone\) \{ \.install \{ display: none; \}/);
  });
  it('catches the browser’s offer before the page is ready', () => { expect(readFileSync('src/app/layout.tsx', 'utf-8')).toMatch(/beforeinstallprompt/); });
  const real = (icons: { src: string; sizes?: string }[]) => { for (const i of icons) { const b = readFileSync(`public/${i.src}`), n = +i.sizes!.split('x')[0]; expect([b.readUInt32BE(16), b.readUInt32BE(20)], i.src).toEqual([n, n]); } };
  it('the manifest names the site and has the icon files, relative to its own address', () => {
    const m = manifest(); expect(m.name).toBe('ipoipoipo'); expect(m.short_name).toBe('ipoipoipo'); expect(m.display).toBe('standalone'); expect(m.start_url).toBe('./');
    real(m.icons!); expect(m.icons!.some(i => /blank|logo/.test(i.src))).toBe(false);
  });
  it('안드로이드: 같은 앱이지만 시작 화면의 글씨가 비고, 홈 아이콘은 빨간 ipo 그대로 (흰 로고 아이콘은 써 보고 되돌림, 사용자 결정 2026-12-27)', () => {
    const m = androidManifest(), base = manifest(); expect([m.id, m.start_url, m.scope, m.display, m.short_name, m.background_color]).toEqual([base.id, base.start_url, base.scope, base.display, 'ipoipoipo', '#ffffff']);
    expect(m.name).toBe('\u200b'); expect(m.name!.trim()).not.toBe('');   // 진짜 빈칸이면 브라우저가 short_name을 대신 쓴다
    real(m.icons!);
    // 크롬: 쓰임새(maskable, any)마다 필요한 크기 이상 가운데 가장 작은 그림을 고른다. 홈 아이콘 83dp(maskable)·48dp(any), 시작 화면 128dp
    for (const [purpose, dp] of [['maskable', 83], ['any', 48]] as const) {
      const l = m.icons!.filter(i => i.purpose === purpose).map(i => [+i.sizes!.split('x')[0], i.src] as const), pick = (px: number) => l.filter(([n]) => n >= px).sort((x, y) => x[0] - y[0])[0]?.[1];
      for (const d of [2.625, 2.8, 3, 3.5, 4]) { expect(pick(dp * d), `아이콘 ${purpose} ${d}`).toMatch(/^app-(mask-)?(192|334)\.png$/); expect(pick(128 * d), `시작 화면 ${purpose} ${d}`).toBe('app-blank-1024.png'); }
    }
  });
  it('아이콘 시험 페이지: 칸마다 번호가 다른 그림이고, 진짜 앱과 섞이지 않으며, 검색에 나오지 않는다', () => {
    const m = JSON.parse(readFileSync('public/icon-test/manifest.webmanifest', 'utf-8')), h = readFileSync('public/icon-test/index.html', 'utf-8');
    expect(new Set(m.icons.map((i: { src: string }) => i.src)).size).toBe(m.icons.length); real(m.icons.map((i: { src: string; sizes: string }) => ({ ...i, src: `icon-test/${i.src}` })));
    expect([m.id, m.start_url, m.scope]).toEqual(['/icon-test/', '/icon-test/', '/icon-test/']); expect(h).toContain('noindex');
    // 앱으로 켰을 때만 3초 붙잡아, 폰이 띄우는 첫 화면의 번호를 읽을 틈을 준다
    const slow = h.match(/<script>(.*?)<\/script>/)![1]; const wait = (app: boolean) => { let now = 0; new Function('matchMedia', 'Date', slow)(() => ({ matches: app }), { now: () => (now += 100) }); return now; };
    expect(wait(true)).toBeGreaterThanOrEqual(3000); expect(wait(false)).toBeLessThan(500); expect(h.indexOf('<script>')).toBeLessThan(h.indexOf('<body'));
  });
  it('삼성 인터넷: 홈 아이콘이 쓰는 maskable만 빨갛고, any는 크기와 상관없이 빈 그림', () => {
    const m = samsungManifest(), of = (p: string) => m.icons!.filter(i => i.purpose === p); expect([m.id, m.name, m.short_name]).toEqual([androidManifest().id, androidManifest().name, 'ipoipoipo']);
    real(m.icons!); expect(of('any').length).toBeGreaterThan(1); for (const i of of('any')) expect(i.src).toContain('blank');
    for (const n of ['192x192', '334x334']) expect(of('maskable').find(i => i.sizes === n)!.src).toContain('app-mask-');
  });
  it('안드로이드에서만 설정 파일을 바꿔 끼운다', () => {
    const run = (ua: string) => { const link = { href: '/manifest.webmanifest' }; new Function('navigator', 'document', ANDROID_MANIFEST_SCRIPT)({ userAgent: ua }, { querySelector: () => link }); return link.href; };
    expect(run(UA.samsung)).toBe('/manifest-samsung.webmanifest'); expect(run(UA.galaxy)).toBe('/manifest-android.webmanifest'); expect(run(UA.iphone)).toBe('/manifest.webmanifest'); expect(run('Mozilla/5.0 (Windows NT 10.0)')).toBe('/manifest.webmanifest');
    expect(readFileSync('src/app/layout.tsx', 'utf-8')).toContain('ANDROID_MANIFEST_SCRIPT }');
  });
});
