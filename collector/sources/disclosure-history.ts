/** IPO 회사별 DART 공시 10년치. 회사마다 파일 하나 (public/disclosures/<id>.json), 화면은 그 회사를 고를 때만 읽는다 */
import type { IpoRecord } from '../../src/lib/types';
import type { HistoryFile, HistoryItem } from '../../src/lib/disclosures';
import { addDays } from '../../src/lib/dates';
export type { HistoryFile } from '../../src/lib/disclosures';

export type HistoryIndex = Record<string, { through: string; n: number; name?: string }>;
type ListJson = { status: string; total_page?: number | string; list?: Record<string, string>[] };

const YEARS = 10;

/**
 * 처음 보는 회사(최근 상장부터)를 먼저, 그다음 오래 안 받은 회사를 받는다. DART 호출이 limit에 닿으면 멈춘다.
 * fetchPage(corpCode, from, to, page) → DART list.json 응답
 */
export async function updateHistory(records: IpoRecord[], index: HistoryIndex, read: (id: string) => HistoryFile | undefined,
  write: (id: string, f: HistoryFile) => void, today: string,
  fetchPage: (corp: string, from: string, to: string, page: number) => Promise<ListJson>, limit: number,
  yearsOf: (r: IpoRecord) => number = () => YEARS): Promise<HistoryIndex> {
  const out: HistoryIndex = { ...index };
  const startOf = (r: IpoRecord) => { const y = yearsOf(r); return addDays(today, -365 * y - Math.floor(y / 4)); };
  const rs = records.filter(r => r.corpCode);
  const fresh = rs.filter(r => !out[r.id]).sort((a, b) => (b.dates.listing ?? '').localeCompare(a.dates.listing ?? ''));
  const stale = rs.filter(r => out[r.id] && out[r.id].through < today).sort((a, b) => out[a.id].through.localeCompare(out[b.id].through));
  let calls = 0;
  for (const r of [...fresh, ...stale]) {
    if (calls >= limit) break;
    const from = out[r.id]?.through ?? startOf(r);
    const got: HistoryItem[] = [];
    let ok = true;
    for (let p = 1; ; p++) {
      if (calls >= limit) { ok = false; break; }
      calls++;
      let json: ListJson;
      try { json = await fetchPage(r.corpCode!, from, today, p); } catch (e) { console.warn(`공시 ${r.name}: ${(e as Error).message}`); ok = false; break; }
      if (json.status === '013') break;           // 공시 없음
      if (json.status !== '000') { console.warn(`공시 ${r.name}: DART ${json.status}`); ok = false; break; }
      for (const x of json.list ?? []) {
        const filer = x.flr_nm?.trim(), rm = x.rm?.trim();
        const item: HistoryItem = [x.rcept_no, x.report_nm.trim()];
        if ((filer && filer !== x.corp_name.trim()) || rm) item.push(filer && filer !== x.corp_name.trim() ? filer : '');
        if (rm) item.push(rm);
        got.push(item);
      }
      if (p >= Number(json.total_page ?? 1)) break;
    }
    if (!ok) continue;                             // 다 못 받은 회사는 다음 수집에 처음부터
    const prev = read(r.id)?.items ?? [];
    const seen = new Set(got.map(x => x[0]));
    const items = [...got, ...prev.filter(x => !seen.has(x[0]))].sort((a, b) => b[0].localeCompare(a[0]));
    write(r.id, { name: r.name, items });
    out[r.id] = { through: today, n: items.length, name: r.name };
  }
  return out;
}
