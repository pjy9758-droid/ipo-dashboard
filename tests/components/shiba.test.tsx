// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, waitFor } from '@testing-library/react';
import { resetChatEndpoint } from '@/lib/chat-endpoint';
import { ShibaWalker } from '@/components/ShibaWalker';

afterEach(cleanup);
describe('ShibaWalker', () => {
  it('is a decorative image that screen readers skip and clicks pass through', () => {
    const { container } = render(<ShibaWalker />);
    const wrap = container.firstElementChild as HTMLElement;
    expect(wrap.getAttribute('aria-hidden')).toBe('true');
    // 걷기 그림 8장짜리 시트를 한 칸씩 넘긴다 (그림 파일은 화면 읽기에 나오지 않는 배경)
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-testid="shiba-sprite"]')).toBeTruthy();
  });
});

import { readFileSync } from 'node:fs';
describe('Shiba at the bottom of every page', () => {
  it('walks in the footer lane under the notes, not fixed to the screen, so it stays at the page bottom when scrolling', () => {
    expect(readFileSync('src/components/SiteFooter.tsx', 'utf-8')).toContain('<ShibaWalker />');
    expect(readFileSync('src/app/layout.tsx', 'utf-8')).not.toContain('ShibaWalker');
    const css = readFileSync('src/components/shiba.module.css', 'utf-8');
    expect(css).toMatch(/\.track \{[^}]*position: absolute/);
    expect(css).not.toMatch(/position: fixed/);
  });
});

describe('Shiba keeps walking with Windows animation effects off', () => {
  it('does not stop under prefers-reduced-motion (company PCs often turn animation effects off)', () => {
    expect(readFileSync('src/components/shiba.module.css', 'utf-8')).not.toMatch(/prefers-reduced-motion[^}]*animation: none/);
  });
});


import { fireEvent } from '@testing-library/react';
describe('Shiba click', () => {
  afterEach(cleanup);
  it('is not a link; a click makes it jump once', () => {
    const { container } = render(<ShibaWalker />);
    expect(container.querySelector('a')).toBeNull();
    const hop = container.querySelector('[data-testid="shiba-hop"]')!;
    expect(hop.getAttribute('data-jump')).toBeNull();
    fireEvent.click(hop);
    expect(hop.getAttribute('data-jump')).toBe('1');
    for (const t of ['animationend', 'webkitAnimationEnd']) fireEvent(hop, new Event(t, { bubbles: true }));   // jsdom 에는 AnimationEvent 가 없어 이름이 갈린다
    expect(hop.getAttribute('data-jump')).toBeNull();
  });
});

describe('Shiba jumps to a random height, never above the notes box', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  const jumpAt = (random: number, box = 300) => {
    vi.spyOn(Math, 'random').mockReturnValue(random);
    const { container } = render(<ShibaWalker />);
    const lane = container.firstElementChild as HTMLElement, hop = container.querySelector('[data-testid="shiba-hop"]') as HTMLElement;
    Object.defineProperty(lane, 'clientHeight', { value: box }); Object.defineProperty(hop, 'offsetHeight', { value: 70 });
    fireEvent.click(hop); const h = parseFloat(hop.style.getPropertyValue('--jump')), t = parseFloat(hop.style.getPropertyValue('--jump-time')); cleanup();
    return { h, t };
  };
  it('goes from a small hop up to the top edge of the box, higher jumps taking longer', () => {
    const lo = jumpAt(0), hi = jumpAt(0.9999);
    expect(lo.h).toBe(30);
    expect(hi.h).toBeGreaterThan(200); expect(hi.h + 70 * 1.31 + 2).toBeLessThanOrEqual(300);   // 바닥 여백 2px + 키 70px + 머리 위에 뜬 왕관까지 박스를 넘지 않는다
    expect(hi.t).toBeGreaterThan(lo.t);
    expect(jumpAt(0.5).h).not.toBe(jumpAt(0.2).h);
  });
  it('the highest jump is the same on a phone (tall box) and a PC (short box)', () => {
    expect(jumpAt(0.9999, 571).h).toBe(270); expect(jumpAt(0.9999, 375).h).toBe(270);
  });
  it('the lane is exactly the notes box, so nothing shows outside it', () => {
    const css = readFileSync('src/components/shiba.module.css', 'utf-8');
    expect(css).toMatch(/\.track \{[^}]*inset: 0;[^}]*overflow: hidden/);
    expect(css).toMatch(/translateY\(calc\(var\(--jump[^)]*\) \* -1\)\)/);
  });
});

describe('시바가 뛴 높이와 오늘 순위', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); resetChatEndpoint(); });
  beforeEach(() => resetChatEndpoint());
  const jump = (random: number) => { vi.spyOn(Math, 'random').mockReturnValue(random); const { container } = render(<ShibaWalker />); fireEvent.click(container.querySelector('[data-testid="shiba-hop"]')!); return container; };
  const server = (reply: object) => { const calls: string[] = []; vi.stubGlobal('fetch', async (u: string, o?: { body?: string }) => { if (o?.body) calls.push(o.body); return new Response(JSON.stringify(u.includes('chat-endpoint') ? { url: 'https://w' } : reply)); }); return calls; };
  it('shows the height really jumped on screen in cm, then the rank among today\'s visitors', async () => {
    const calls = server({ rank: 5, total: 37, best: 0.8 });
    const c = jump(0.5), tip = () => c.querySelector('[data-testid="shiba-tip"]')!.textContent;
    expect(tip()).toBe('0.8cm🚧');
    await waitFor(() => expect(tip()).toBe('0.8cm🚧오늘 내 최고 0.8cm오늘 37명 중 5위'));
    expect(JSON.parse(calls[0])).toMatchObject({ px: 30 }); expect(JSON.parse(calls[0]).cid).toMatch(/^[a-z0-9-]{8,64}$/);
  });
  it('always shows this jump, my best today and my rank today', async () => {
    server({ rank: 2, total: 9, best: 7.4 });
    const c = jump(0.5);
    await waitFor(() => expect(c.querySelector('[data-testid="shiba-tip"]')!.textContent).toBe('0.8cm🚧오늘 내 최고 7.4cm오늘 9명 중 2위'));
  });
  it('still shows the height when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
    const c = jump(0); await new Promise(r => setTimeout(r, 20));
    expect(c.querySelector('[data-testid="shiba-tip"]')!.textContent).toBe('0.8cm🚧');
  });
});

describe('오늘 1~3위면 왕관', () => {
  beforeEach(() => { resetChatEndpoint(); localStorage.clear(); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); resetChatEndpoint(); });
  const server = (rank: number) => vi.stubGlobal('fetch', async (u: string) => new Response(JSON.stringify(u.includes('chat-endpoint') ? { url: 'https://w' } : { rank, total: 9, best: 200 })));
  const crown = (c: HTMLElement) => c.querySelector('[data-testid="shiba-crown"]')!.getAttribute('data-on');
  const hop = (c: HTMLElement) => { const h = c.querySelector('[data-testid="shiba-hop"]')!; for (const t of ['animationend', 'webkitAnimationEnd']) fireEvent(h, new Event(t, { bubbles: true })); fireEvent.click(h); };
  it('puts the crown on at rank 1, keeps it on the next page, and takes it off once someone jumps higher', async () => {
    server(1); const a = render(<ShibaWalker />).container; expect(crown(a)).toBeNull();
    hop(a); await waitFor(() => expect(crown(a)).toBe('1')); cleanup();
    const b = render(<ShibaWalker />).container; await waitFor(() => expect(crown(b)).toBe('1'));   // 다른 화면으로 옮겨도 그대로
    server(4); hop(b); await waitFor(() => expect(crown(b)).toBeNull()); cleanup();
    expect(crown(render(<ShibaWalker />).container)).toBeNull();
  });
  it('is drawn as finely as the Shiba (one dot of the 94-dot frame), not in blocks twice as coarse', () => {
    for (const r of [1, 2, 3]) { const png = readFileSync(`public/shiba-crown-${r}.png`); expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([23, 17]); }
    const css = readFileSync('src/components/shiba.module.css', 'utf-8').match(/\.crown \{[^}]*\}/)![0];
    expect(Number(css.match(/width: ([\d.]+)%/)![1]) * 0.94).toBeCloseTo(23, 0); expect(css).toContain('aspect-ratio: 23 / 17');
  });
  it('gold for 1st, silver for 2nd, bronze for 3rd', async () => {
    const fills: string[] = [];
    for (const rank of [1, 2, 3]) {
      server(rank); const c = render(<ShibaWalker />).container; hop(c); await waitFor(() => expect(crown(c)).toBe(String(rank)));
      const pic = c.querySelector<HTMLElement>('[data-testid="shiba-crown"]')!.style.backgroundImage.match(/\/(shiba-crown-\d\.png)/)![1]; fills.push(readFileSync(`public/${pic}`).toString('base64')); cleanup(); localStorage.clear(); resetChatEndpoint();
    }
    expect(new Set(fills).size).toBe(3);
  });
  it('no crown from 4th place, and yesterday\'s crown is gone', async () => {
    localStorage.setItem('shiba-crown', '2020-01-01 1'); server(4);
    const c = render(<ShibaWalker />).container; expect(crown(c)).toBeNull();
    hop(c); await waitFor(() => expect(c.querySelector('[data-testid="shiba-tip"]')!.textContent).toContain('4위')); expect(crown(c)).toBeNull();
  });
  it('floats above the ears like a halo instead of sitting on the head', () => {
    const css = readFileSync('src/components/shiba.module.css', 'utf-8');
    const left = Number(css.match(/\.crown \{[^}]*left: ([\d.]+)%/)![1]), width = Number(css.match(/\.crown \{[^}]*width: ([\d.]+)%/)![1]);
    expect(left + width / 2).toBeCloseTo((32 + 73) / 2 / 94 * 100, 0);   // 머리(32~73칸) 한가운데
    const top = Number(css.match(/\.crown \{[^}]*top: (-?[\d.]+)%/)![1]) * 0.94;
    const bob = css.match(/@keyframes bob \{(.*?)\} \}/s)![1];
    const tops = [...bob.matchAll(/\* (-?[\d.]+)\)/g)].map(m => Number(m[1]) * 94), ears = [13, 8, 3, 9, 14, 8, 4, 8];
    expect(tops.length).toBeGreaterThanOrEqual(8);
    ears.forEach((e, i) => { const gap = e - (tops[i] + top + 17); expect(gap).toBeGreaterThanOrEqual(15); expect(gap).toBeLessThanOrEqual(24); });   // 94칸 그림에서 왕관 아래와 귀 끝 사이
  });
});
