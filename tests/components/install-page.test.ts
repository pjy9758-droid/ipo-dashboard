import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { installPage } from '@/lib/install-help';

const html = readFileSync('public/install/index.html', 'utf-8'), js = html.match(/<script>([\s\S]*?)<\/script>/)![1];
const SA = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36', CR = SA.replace('SamsungBrowser/27.0 ', '');
/** 페이지의 스크립트를 흉내 낸 창에서 돌린다 */
const open = (ua: string) => {
  const el = () => ({ textContent: '', disabled: true, onclick: null as null | (() => unknown) }), btn = el(), msg = el(), on: Record<string, (e: unknown) => void> = {}, loc = { href: '' }; let late = () => {};
  new Function('addEventListener', 'document', 'navigator', 'location', 'setTimeout', js)((k: string, f: (e: unknown) => void) => { on[k] = f; }, { getElementById: (i: string) => (i === 'go' ? btn : msg) }, { userAgent: ua }, loc, (f: () => void) => { late = f; });
  return { btn, msg, loc, late: () => late(), offer: (outcome = 'accepted') => { let asked = 0; on.beforeinstallprompt({ preventDefault() {}, prompt: async () => { asked++; }, userChoice: Promise.resolve({ outcome }) }); return () => asked; } };
};
describe('설치 전용 페이지 (삼성 인터넷이 설치 창을 넘겨주지 않아 만듦, 2026-12-27)', () => {
  it('주소 기록을 고쳐 쓰지 않는 단독 페이지이고, 진짜 앱의 설정을 쓰며, 검색에 나오지 않는다', () => {
    expect(html).toContain('<link rel="manifest" href="../manifest.webmanifest">'); expect(html).toContain('noindex'); expect(html).not.toMatch(/replaceState|pushState|<script src/);
  });
  it('브라우저가 설치 창을 넘겨주면 단추 한 번에 그 창이 뜬다', async () => {
    const p = open(SA), asked = p.offer(); expect([p.btn.textContent, p.btn.disabled]).toEqual(['설치하기', false]); await p.btn.onclick!(); expect(asked()).toBe(1); expect(p.msg.textContent).toContain('설치했습니다');
    p.late(); expect(p.btn.textContent).not.toBe('크롬에서 설치하기');
  });
  it('취소하면 설치했다고 말하지 않는다', async () => { const p = open(CR); p.offer('dismissed'); await p.btn.onclick!(); expect(p.msg.textContent).not.toContain('설치했습니다'); });
  it('3초 안에 안 넘어오면 크롬으로 이 페이지를 열어 준다. 늦게라도 넘어오면 바로 설치로 바뀐다', () => {
    const p = open(SA); p.late(); expect(p.btn.textContent).toBe('크롬에서 설치하기'); p.btn.onclick!(); expect(p.loc.href).toMatch(/^intent:\/\/ipoipoipo\.com\/install\/#Intent;scheme=https;package=com\.android\.chrome;/);
    p.offer(); expect(p.btn.textContent).toBe('설치하기');
  });
  it('크롬에서도 안 넘어오면 이미 설치된 경우와 메뉴를 알려 준다', () => { const p = open(CR); p.late(); expect(p.loc.href).toBe(''); expect(p.msg.textContent).toMatch(/이미 설치/); });
  it('안드로이드 브라우저만 이 페이지로 보낸다. 앱 안 브라우저와 아이폰은 예전 안내문', () => {
    expect(installPage(SA)).toBe('/install/'); expect(installPage(CR)).toBe('/install/'); expect(installPage(CR + ' KAKAOTALK 11')).toBeNull(); expect(installPage('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBeNull(); expect(installPage('Mozilla/5.0 (Windows NT 10.0)')).toBeNull();
    expect(readFileSync('src/components/FooterTools.tsx', 'utf-8')).toMatch(/const page = installPage\(navigator\.userAgent\); if \(page\) \{ window\.location\.assign\(/);
  });
});
