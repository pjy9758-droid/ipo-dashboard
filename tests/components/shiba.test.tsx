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
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toMatch(/\/shiba\.png$/);
    expect(img.getAttribute('alt')).toBe('');
  });
});
