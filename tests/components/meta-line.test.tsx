// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MetaLine } from '@/components/MetaLine';

afterEach(cleanup);

describe('MetaLine (가운뎃점 없이 칸으로 나눈 보조 정보)', () => {
  it('renders each non-empty part as its own span, separated by spaces, with no middle dot', () => {
    const { container } = render(<MetaLine parts={['연합뉴스', '', undefined, '12.20', false]} />);
    const el = container.firstElementChild as HTMLElement;
    expect([...el.querySelectorAll(':scope > span')].map(x => x.textContent)).toEqual(['연합뉴스', '12.20']);
    expect(el.textContent).toBe('연합뉴스 12.20');
    expect(el.textContent).not.toContain('·');
  });
  it('renders nothing when every part is empty', () => {
    const { container } = render(<MetaLine parts={['', undefined]} />);
    expect(container.firstElementChild).toBeNull();
  });
});
