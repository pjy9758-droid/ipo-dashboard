import { describe, expect, it } from 'vitest';
import { byOutcome } from '@/lib/outcome-groups';

describe('심사 결과 묶음', () => {
  it('승인, 미승인과 철회, 대기 순으로 나누고 빈 묶음은 뺀다. 묶음 안의 순서는 그대로', () => {
    const xs = [['가', 'withdrawn'], ['나', 'approved'], ['다', undefined], ['라', 'rejected'], ['마', 'approved']] as const;
    expect(byOutcome([...xs], x => x[1]).map(g => [g.label, g.rows.map(x => x[0]).join('')])).toEqual([['승인', '나마'], ['미승인, 철회', '가라'], ['대기', '다']]);
    expect(byOutcome([xs[1]], x => x[1]).map(g => g.label)).toEqual(['승인']);
  });
});
