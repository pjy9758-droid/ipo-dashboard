// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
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

