import { describe, it, expect } from 'vitest';
import { filterOf, solo, toggle } from '@/lib/pick';
const ALL = ['가', '나', '다'];
describe('여러 개 고르기의 한 가지 규칙 (사용자 결정, 2026-12-30: 켜진 것을 누르면 그것만 꺼진다)', () => {
  it('누른 것만 켜지거나 꺼지고, 순서는 처음 그대로다', () => { expect(toggle(ALL, ALL, '나')).toEqual(['가', '다']); expect(toggle(ALL, ['다'], '가')).toEqual(['가', '다']); expect(toggle(ALL, ['나'], '나')).toEqual([]); });
  it('거르는 함수에 넘길 때: 모두 켜졌으면 빈 목록(전체), 모두 꺼졌으면 아무것도 맞지 않는 목록', () => { expect(filterOf(ALL, ALL)).toEqual([]); expect(filterOf(ALL, ['나'])).toEqual(['나']); const none = filterOf(ALL, []); expect(none).toHaveLength(1); expect(ALL.some(x => none.includes(x))).toBe(false); });
  it('휴대폰 달력의 "~만 보기"는 하나만 남긴다', () => { expect(solo(ALL, ALL, '나')).toEqual(['나']); expect(solo(ALL, ['나'], '가')).toEqual(['가', '나']); expect(solo(ALL, ['나'], '나')).toEqual(ALL); });
});
