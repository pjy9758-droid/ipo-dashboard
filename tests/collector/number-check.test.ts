import { describe, expect, it } from 'vitest';
import { keepSourced, unsourced } from '../../collector/sources/number-check';

const src = '적용 EV/EBITDA 7.90배 유나이티드제약 5.22 평균 PER 13.58 배 주당 평가가액 85,804원 할인율 47.6% ~ 32.4% 당기순이익 7,092,118,300원 2025년';
describe('AI가 쓴 글의 숫자 확인', () => {
  it('원문에 있는 숫자와 그 반올림, 단위만 바꾼 숫자는 통과한다', () => expect(unsourced('적용 배수 7.9배, 평균 PER 13.6배, 평가가액 85,804원, 할인율 47.6%~32.4%, 순이익 7,092백만원, 2025년 3분기, 3개 기업', src)).toEqual([]));
  it('원문에 없는 숫자를 찾는다', () => expect(unsourced('적용 배수 8.1배, 평가가액 85,904원', src)).toEqual(['8.1', '85,904']));
  it('없는 숫자가 든 문장만 뺀다', () => {
    expect(keepSourced('적용 배수는 7.90배이다. 보령은 8.44배이다. 평가가액은 85,804원이다.', src)).toBe('적용 배수는 7.90배이다. 평가가액은 85,804원이다.');
    expect(keepSourced('보령은 8.44배이다.', src)).toBe('');
  });
});
