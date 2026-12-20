// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { FitLine } from '@/components/FitLine';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('FitLine after web fonts load', () => {
  it('measures again once fonts are ready, so text that grew wraps instead of being clipped', async () => {
    let wide = false;
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => (wide ? 500 : 300));
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 390);
    let done!: () => void;
    const ready = new Promise<void>(r => { done = r; });
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } });
    const { container } = render(<FitLine as="p" min={11}>2016~2026년 상장·수요예측·주가·예비심사, 12.20 기준</FitLine>);
    const p = container.querySelector('p')!;
    expect(p.style.whiteSpace).toBe('nowrap');
    wide = true;                       // 웹 글꼴이 늦게 와서 글이 넓어짐
    await act(async () => { done(); await ready; });
    expect(p.style.whiteSpace).toBe('normal');
  });
});
