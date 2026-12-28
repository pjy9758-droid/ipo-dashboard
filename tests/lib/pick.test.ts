import { describe, it, expect } from 'vitest';
import { isPicked, pickFrom } from '@/lib/pick';
const ALL = ['가', '나', '다'];
describe('여러 개 고르기의 한 가지 규칙 (모든 화면 공통)', () => {
  it('전체일 때 누르면 그것만 남고, 더 누르면 더해지고, 다시 누르면 빠진다', () => {
    expect(pickFrom(ALL, ALL, '나')).toEqual(['나']); expect(pickFrom(ALL, [], '나')).toEqual(['나']);
    expect(pickFrom(ALL, ['나'], '가')).toEqual(['가', '나']); expect(pickFrom(ALL, ['가', '나'], '나')).toEqual(['가']);
  });
  it('마지막 하나를 끄거나 모두 고르면 전체로 돌아간다', () => { expect(pickFrom(ALL, ['나'], '나')).toBe(ALL); expect(pickFrom(ALL, ['가', '나'], '다')).toBe(ALL); });
  it('비어 있으면 전체라는 뜻이라 모두 켜진 것으로 보인다', () => { expect(isPicked([], '가')).toBe(true); expect(isPicked(['나'], '가')).toBe(false); });
});
