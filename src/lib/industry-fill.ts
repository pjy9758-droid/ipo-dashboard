import type { IpoRecord } from './types';

/** KIND 업종 이름이 없는 회사(대개 옛 상장사)를 채운다: 상장법인목록의 이름 → 같은 표준산업분류 세 자리에서 가장 많이 쓰는 이름. 그래도 모르면 비워 둔다 */
export function fillIndustry(records: IpoRecord[], codes: Record<string, string>, listed: { name: string; industry?: string }[]): IpoRecord[] {
  const byName = new Map(listed.map(x => [x.name, x.industry]));
  const own = (r: IpoRecord) => r.financials?.industry || byName.get(r.name) || undefined;
  const votes = new Map<string, Map<string, number>>();
  for (const r of records) {
    const k = codes[r.id]?.slice(0, 3), n = own(r); if (!k || k.length < 3 || !n) continue;
    const m = votes.get(k) ?? new Map<string, number>(); m.set(n, (m.get(n) ?? 0) + 1); votes.set(k, m);
  }
  const usual = (k?: string) => (k ? [...(votes.get(k) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] : undefined);
  return records.map(r => {
    if (r.financials?.industry) return r;
    const n = own(r) ?? usual(codes[r.id]?.slice(0, 3));
    return n ? { ...r, financials: { ...r.financials, industry: n } } : r;
  });
}
