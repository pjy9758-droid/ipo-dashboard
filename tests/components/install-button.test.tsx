// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { SiteFooter } from '@/components/SiteFooter';
import { howToInstall } from '@/lib/install-help';
import manifest from '@/app/manifest';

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
  it('설정 파일은 하나뿐이고 바꿔 끼우지 않는다: 삼성 인터넷에서 단추를 누르면 바로 설치 창이 뜨던 처음 구조 (사용자 결정, 2026-12-27)', () => {
    const m = manifest(); expect([m.name, m.short_name, m.display, m.start_url, m.background_color]).toEqual(['\u200b', 'ipoipoipo', 'standalone', './', '#ffffff']);   // 첫 화면 아래 글씨(name)는 비운다
    expect(m.icons!.map(i => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
    for (const i of m.icons!) { const b = readFileSync(`public/${i.src}`), n = +i.sizes!.split('x')[0]; expect([b.readUInt32BE(16), b.readUInt32BE(20)], i.src).toEqual([n, n]); }
    expect(readFileSync('src/app/layout.tsx', 'utf-8')).not.toMatch(/MANIFEST/); for (const f of ['public/icon-test', 'src/app/manifest-android.webmanifest', 'src/app/manifest-samsung.webmanifest']) expect(existsSync(f), f).toBe(false);
  });
});
