// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { HScroll } from '@/components/HScroll';

afterEach(cleanup);

describe('HScroll: a second scrollbar above wide tables', () => {
  it('shows a top scrollbar and keeps it in step with the table scroll both ways', () => {
    render(<HScroll className="x"><table><tbody><tr><td>wide</td></tr></tbody></table></HScroll>);
    const top = screen.getByTestId('hscroll-top');
    const body = screen.getByTestId('hscroll-body');
    expect(body.hasAttribute('data-hscroll')).toBe(true);
    top.scrollLeft = 120; fireEvent.scroll(top);
    expect(body.scrollLeft).toBe(120);
    body.scrollLeft = 40; fireEvent.scroll(body);
    expect(top.scrollLeft).toBe(40);
  });
  it('the 경쟁력 tables use it', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/components/CompeteBoard.tsx', 'utf8');
    expect((src.match(/<HScroll /g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});
