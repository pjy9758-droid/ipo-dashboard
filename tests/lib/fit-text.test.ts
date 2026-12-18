import { describe, it, expect } from 'vitest';
import { fitFontSize } from '@/lib/fit-text';

describe('fitFontSize', () => {
  it('keeps the full size when the text already fits', () => {
    expect(fitFontSize(300, 350, 30, 16)).toBe(30);
  });
  it('shrinks in proportion so the line fits the width', () => {
    expect(fitFontSize(500, 350, 30, 16)).toBe(21);   // 30 × 350 / 500 = 21
  });
  it('never goes below the minimum', () => {
    expect(fitFontSize(2000, 350, 30, 16)).toBe(16);
  });
  it('rounds down so it never overflows by a fraction', () => {
    expect(fitFontSize(450, 350, 30, 16)).toBe(23);   // 23.33 → 23
  });
});
