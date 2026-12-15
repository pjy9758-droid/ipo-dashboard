import { describe, it, expect } from 'vitest';
import { fmtMil } from '@/lib/format';

describe('fmtMil (백만원 → 억원)', () => {
  it('rounds to 억원 with sign', () => {
    expect(fmtMil(6323)).toBe('63억');
    expect(fmtMil(-33760)).toBe('-338억');
    expect(fmtMil(0)).toBe('0');
  });
  it('under 1억 keeps 백만원', () => expect(fmtMil(-85)).toBe('-85백만'));
  it('missing → —', () => expect(fmtMil(undefined)).toBe('—'));
});
