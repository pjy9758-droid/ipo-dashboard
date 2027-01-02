export interface Loss { field: string; before: number; after: number }
type Json = unknown;

/** 칸마다 채워진 수. 회사별 묶음({ byId })이나 목록의 한 겹 아래부터 센다 */
function fills(data: Json): Map<string, number> {
  const n = new Map<string, number>(), walk = (v: Json, path: string, depth: number) => {
    if (v == null || v === '') return;
    if (typeof v !== 'object' || Array.isArray(v) || depth > 2) { n.set(path || '(줄)', (n.get(path || '(줄)') ?? 0) + 1); return; }
    for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${/^\d/.test(k) ? '*' : k}` : /^\d/.test(k) ? '*' : k, depth + 1);
  };
  const top = (data as { byId?: object; list?: Json[] })?.byId ?? (data as { list?: Json[] })?.list ?? data;
  for (const v of Array.isArray(top) ? top : Object.values((top ?? {}) as object)) walk(v, '', 0);
  return n;
}

/** 한 번의 수집에서 한꺼번에 사라진 칸 (스무 개 넘게, 5% 넘게). 원자료가 잠깐 비어 왔거나 프로그램이 잘못된 것이지, 회사들이 한꺼번에 고친 것이 아니다 */
export function bulkLoss(before: Json, after: Json): Loss[] {
  const a = fills(before), b = fills(after);
  return [...a].map(([field, n]) => ({ field, before: n, after: b.get(field) ?? 0 })).filter(x => x.before - x.after > Math.max(20, x.before * .05));
}
