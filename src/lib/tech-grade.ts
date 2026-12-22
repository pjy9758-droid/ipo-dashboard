import type { IpoRecord } from './types';
import { dealSummary } from './pitch';

/** 기술특례 전문평가기관의 등급 (증권신고서) */
export interface TechGrade { /** 신고서에 적힌 순서의 등급 */ g: string[]; /** 평가기관 (등급 수와 맞을 때만) */ a?: string[]; /** 기관과 등급의 순서가 서로 맞는다고 신고서가 밝힘 */ o?: true }
export type TechGrades = Record<string, TechGrade>;

const RANK = ['B', 'BB', 'BBB', 'A', 'AA', 'AAA'];
const best = (g: string[]) => [...g].sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a));

export const gradeText = (x: TechGrade) => best(x.g).join(', ');
/** 기관별 등급. 누가 어떤 등급을 줬는지 신고서가 밝히지 않았으면 짝짓지 않는다 */
export function gradeLines(x: TechGrade): string[] {
  if (x.a && x.o) return x.a.map((n, i) => `${n} ${x.g[i]}`);
  return x.a ? [gradeText(x), `${x.a.join(', ')} (기관별 등급은 신고서에 없음)`] : [gradeText(x)];
}

export const GRADE_GROUPS = ['AA 포함', 'A, A', 'A, BBB', 'A (한 곳)'] as const;
export type GradeGroup = typeof GRADE_GROUPS[number];
export function gradeGroup(x: TechGrade): GradeGroup {
  const [a, b] = best(x.g);
  return a !== 'A' ? 'AA 포함' : b === 'A' ? 'A, A' : b ? 'A, BBB' : 'A (한 곳)';
}
/** 등급 묶음별 딜 성적 */
export function gradeStats(rows: IpoRecord[], grades: TechGrades) {
  return GRADE_GROUPS.map(group => ({ group, ...dealSummary(rows.filter(r => grades[r.id] && gradeGroup(grades[r.id]) === group)) })).filter(x => x.count > 0);
}
