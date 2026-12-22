// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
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
    expect(hi.h).toBeGreaterThan(220); expect(hi.h + 70 + 2).toBeLessThanOrEqual(300);   // 바닥 여백 2px + 키 70px + 높이가 박스를 넘지 않는다
    expect(hi.t).toBeGreaterThan(lo.t);
    expect(jumpAt(0.5).h).not.toBe(jumpAt(0.2).h);
  });
  it('the lane is exactly the notes box, so nothing shows outside it', () => {
    const css = readFileSync('src/components/shiba.module.css', 'utf-8');
    expect(css).toMatch(/\.track \{[^}]*inset: 0;[^}]*overflow: hidden/);
    expect(css).toMatch(/translateY\(calc\(var\(--jump[^)]*\) \* -1\)\)/);
  });
});
