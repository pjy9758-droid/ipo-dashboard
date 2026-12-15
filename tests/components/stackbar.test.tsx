// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { StackBar } from '@/components/StackBar';

afterEach(cleanup);
describe('StackBar', () => {
  it('segments sized by share of the total, caption lists non-zero parts', () => {
    const { container } = render(<StackBar parts={[
      { label: '승인', value: 6, tone: 'strong' }, { label: '미승인', value: 0, tone: 'alert' },
      { label: '철회', value: 2, tone: 'mid' }, { label: '대기', value: 2, tone: 'light' }]} />);
    const segs = [...container.querySelectorAll('[data-seg]')] as HTMLElement[];
    expect(segs.map(x => x.dataset.seg)).toEqual(['승인', '철회', '대기']);
    expect(segs[0].style.width).toBe('60%');
    expect(screen.getByTestId('stack-caption').textContent).toBe('승인 6 · 철회 2 · 대기 2');
  });
  it('scale shortens the whole bar; empty shows nothing', () => {
    const { container, rerender } = render(<StackBar scale={0.5} parts={[{ label: '대표', value: 1, tone: 'strong' }]} caption={false} />);
    expect((container.querySelector('[data-fill]') as HTMLElement).style.width).toBe('50%');
    expect(screen.queryByTestId('stack-caption')).toBeNull();
    rerender(<StackBar parts={[{ label: '승인', value: 0, tone: 'strong' }]} />);
    expect(container.querySelector('[data-seg]')).toBeNull();
  });
});
