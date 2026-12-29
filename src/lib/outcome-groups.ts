/** 심사 결과가 섞인 목록은 어느 화면이든 이 묶음, 이 순서로 나눠 보인다 (사용자 요청, 2026-12-29) */
export const OUTCOME_GROUPS: { label: string; of: readonly string[] }[] = [
  { label: '승인', of: ['approved'] }, { label: '미승인, 철회', of: ['rejected', 'withdrawn'] }, { label: '대기', of: ['pending'] }];

/** 회사가 있는 묶음만, 묶음 안의 순서는 받은 그대로 */
export const byOutcome = <T,>(xs: T[], of: (x: T) => string | undefined): { label: string; rows: T[] }[] =>
  OUTCOME_GROUPS.map(g => ({ label: g.label, rows: xs.filter(x => g.of.includes(of(x) ?? 'pending')) })).filter(g => g.rows.length > 0);
