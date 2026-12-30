/** 여러 개 고르기 줄의 맨 앞 '전체': 하나라도 꺼져 있으면 모두 켜고, 모두 켜져 있으면 모두 끈다 */
export function PickAll<T>({ label, all, cur, onPick, look = 'filter', className }: { label: string; all: readonly T[]; cur: readonly T[]; onPick: (v: T[]) => void; look?: string; className?: string }) {
  const full = all.every(v => cur.includes(v));
  return <button type="button" data-check={look} aria-pressed={full} aria-label={`${label} 전체`} className={className} onClick={() => onPick(full ? [] : [...all])}>전체</button>;
}
