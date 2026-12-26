import { describe, it, expect } from 'vitest';
import { loadPolicyFeed } from '@/lib/data';
import { isIpoTopic } from '@/lib/policy-filter';
describe('정책 기사가 없을 때 쓰는 예비 목록', () => {
  it('is short and never carries an article that is not about offerings', () => { const xs = loadPolicyFeed(); expect(xs.length).toBeLessThanOrEqual(20); for (const x of xs) expect(isIpoTopic(x.title), x.title).toBe(true); });
});
