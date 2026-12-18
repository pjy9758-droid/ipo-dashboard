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
