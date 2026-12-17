import type { IpoRecord } from '../../src/lib/types';
import { addDays } from '../../src/lib/dates';
import type { IndexData } from '../../src/lib/benchmark';
export type { IndexData };

type IndexMarket = 'KOSPI' | 'KOSDAQ';
const NAME: Record<IndexMarket, string> = { KOSPI: '코스피', KOSDAQ: '코스닥' };

/** KRX Open API 지수 일별시세 응답에서 '코스피'·'코스닥' 지수 종가. 휴장일 등으로 없으면 undefined */
export function parseIndexClose(json: unknown, m: IndexMarket): number | undefined {
  const rows = (json as { OutBlock_1?: { IDX_NM: string; CLSPRC_IDX: string }[] }).OutBlock_1 ?? [];
  const v = Number(rows.find(x => x.IDX_NM === NAME[m])?.CLSPRC_IDX?.replace(/,/g, ''));
  return Number.isFinite(v) && v > 0 ? v : undefined;
}

/** 일반 상장의 상장일과 최근 거래일 지수 종가를 채운다. 이미 있는 날짜는 다시 받지 않고, 한 번에 limit 번까지만 부른다 */
export async function updateIndex(records: IpoRecord[], prev: IndexData, today: string,
  fetchClose: (m: IndexMarket, date: string) => Promise<number | undefined>, limit: number): Promise<IndexData> {
  const out: IndexData = { latest: prev.latest, KOSPI: { ...prev.KOSPI }, KOSDAQ: { ...prev.KOSDAQ } };
  let calls = 0;
  const get = async (m: IndexMarket, d: string) => { calls++; return fetchClose(m, d); };
  // 최근 거래일: 오늘부터 하루씩 거슬러 코스피 종가가 있는 날
  if (out.latest !== today) {
    for (let d = today, i = 0; i < 10 && calls < limit; i++, d = addDays(d, -1)) {
      if (d === out.latest) break;
      const v = await get('KOSPI', d);
      if (v == null) continue;
      out.KOSPI[d] = v;
      const q = calls < limit ? await get('KOSDAQ', d) : undefined;
      if (q != null) { out.KOSDAQ[d] = q; out.latest = d; }
      break;
    }
  }
  const need = new Set<string>();
  for (const r of records) {
    const d = r.dates.listing;
    if (r.listingType !== 'general' || !d || d > today || (r.market !== 'KOSPI' && r.market !== 'KOSDAQ')) continue;
    if (out[r.market][d] == null) need.add(`${r.market} ${d}`);
  }
  for (const k of [...need].sort()) {
    if (calls >= limit) break;
    const [m, d] = k.split(' ') as [IndexMarket, string];
    const v = await get(m, d);
    if (v != null) out[m][d] = v;
  }
  return out;
}
