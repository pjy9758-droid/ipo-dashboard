/** 여러 개 고르기의 한 가지 규칙 (시장·유형·구분, 모든 화면 공통). 비었거나 모두 켜져 있으면 '전체'라는 뜻이다.
    전체일 때 누르면 그것만 남고, 더 누르면 더해지고, 다시 누르면 빠진다. 마지막 하나를 끄거나 모두 고르면 전체(all 그대로)로 돌아간다 */
export function pickFrom<T>(all: T[], cur: T[], x: T): T[] {
  const full = cur.length === 0 || all.every(v => cur.includes(v));
  const next = full ? [x] : all.filter(v => (v === x) !== cur.includes(v));
  return next.length === 0 || next.length === all.length ? all : next;
}
/** 비어 있으면 전체라서 모두 켜진 것으로 보인다 */
export const isPicked = <T,>(cur: T[], x: T) => cur.length === 0 || cur.includes(x);
/** 전체를 빈 목록으로 적는 화면용 */
export const pickOrNone = <T,>(all: T[], cur: T[], x: T): T[] => { const n = pickFrom(all, cur, x); return n === all ? [] : n; };
