import { describe, it, expect } from 'vitest';
import { gradeText, gradeLines, gradeGroup, gradeStats } from '@/lib/tech-grade';
import { rec } from '../helpers/record';

describe('기술평가 등급 보여 주기', () => {
  it('writes the grades, and who gave which only when the filing says so', () => {
    expect(gradeText({ g: ['BBB', 'A'] })).toBe('A, BBB');
    expect(gradeLines({ g: ['A', 'BBB'], a: ['나이스디앤비', '한국발명진흥회'], o: true })).toEqual(['나이스디앤비 A', '한국발명진흥회 BBB']);
    expect(gradeLines({ g: ['A', 'BBB'], a: ['이크레더블', '한국보건산업진흥원'] })).toEqual(['A, BBB', '이크레더블, 한국보건산업진흥원 (기관별 등급은 신고서에 없음)']);
    expect(gradeLines({ g: ['A', 'A'] })).toEqual(['A, A']);
  });
  it('groups by the two best grades', () => {
    expect([['AA', 'BBB'], ['A', 'A', 'BBB'], ['BBB', 'A'], ['A'], ['AA']].map(g => gradeGroup({ g }))).toEqual(['AA 포함', 'A, A', 'A, BBB', 'A (한 곳)', 'AA 포함']);
  });
  it('summarises deals by grade group, best first, leaving out groups without a deal', () => {
    const r = (id: string, comp: number) => rec({ id, name: id, results: { institutionalCompetition: comp } });
    const out = gradeStats([r('x', 100), r('y', 300), r('z', 900), r('w', 5)], { x: { g: ['A', 'BBB'] }, y: { g: ['A', 'BBB'] }, z: { g: ['AA', 'A'] } });
    expect(out.map(o => [o.group, o.count, o.medianComp])).toEqual([['AA 포함', 1, 900], ['A, BBB', 2, 200]]);
  });
});
