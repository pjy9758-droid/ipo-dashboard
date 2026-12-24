// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { StackBar } from '@/components/StackBar';

afterEach(cleanup);
describe('막대 설명의 줄바꿈', () => {
  it('keeps each label with its number, so a line never breaks inside "밴드 내 <1%"', () => {
    render(<StackBar percent parts={[{ label: '상단', value: 996, tone: 'up1' }, { label: '밴드 내', value: 4, tone: 'mid' }]} />);
    const c = screen.getByTestId('stack-caption');
    expect(c.textContent).toBe('상단 100%, 밴드 내 <1%');
    expect([...c.querySelectorAll('[data-part]')].map(e => e.textContent)).toEqual(['상단 100%,', '밴드 내 <1%']);
  });
});
