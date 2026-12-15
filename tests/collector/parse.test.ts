import { describe, it, expect } from 'vitest';
import { parseNumber } from '../../collector/parse';

describe('parseNumber', () => {
  it('reads competition ratios with or without spaces around the colon', () => {
    expect(parseNumber('879.92:1')).toBe(879.92);
    expect(parseNumber('203.52 : 1')).toBe(203.52);
    expect(parseNumber('1,457.21 : 1')).toBe(1457.21);
  });
});
