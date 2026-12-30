/** 여러 개 고르기의 한 가지 규칙 (시장·유형·구분, 모든 화면 공통). 켜진 것은 모두 밑줄이 있고, 누르면 그것만 켜지거나 꺼진다.
    한꺼번에 켜고 끄는 것은 맨 앞의 '전체'(PickAll)가 맡는다. 목록은 켜진 것 그대로라 비어 있으면 아무것도 고르지 않은 것이다 */
export const toggle = <T,>(all: readonly T[], cur: readonly T[], x: T): T[] => all.filter(v => (v === x) !== cur.includes(v));
/** 빈 목록을 전체로 읽는 거르기 함수에 넘길 모양: 모두 켜졌으면 빈 목록, 모두 꺼졌으면 아무것도 맞지 않는 목록 */
export const filterOf = <T,>(all: readonly T[], cur: readonly T[]): T[] => (all.every(v => cur.includes(v)) ? [] : cur.length ? [...cur] : [undefined as T]);
/** 휴대폰 달력 범례의 '~만 보기': 전체일 때 누르면 그것만 남고, 더 누르면 더해지고, 마지막을 끄면 전체로 돌아간다 */
export const solo = <T,>(all: readonly T[], cur: readonly T[], x: T): T[] => { const n = all.every(v => cur.includes(v)) ? [x] : toggle(all, cur, x); return n.length ? n : [...all]; };
