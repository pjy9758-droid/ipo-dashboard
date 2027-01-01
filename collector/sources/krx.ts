import type { IpoRecord } from '../../src/lib/types';
import { addDays } from '../../src/lib/dates';
import { stoppedOn, type IndexData } from '../../src/lib/benchmark';
import type { LongPoint, LongPrices } from '../../src/lib/yearly';
export type { LongPoint, LongPrices };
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
    const end = stoppedOn(r, out.latest);
    if (end && out[r.market][end] == null) need.add(`${r.market} ${end}`);
  }
  for (const k of [...need].sort()) {
    if (calls >= limit) break;
    const [m, d] = k.split(' ') as [IndexMarket, string];
    const v = await get(m, d);
    if (v != null) out[m][d] = v;
  }
  return out;
}

export interface StockRow { close: number; shares: number; vol?: number }

/** KRX 유가증권·코스닥 일별매매정보 응답: 단축코드 → 종가, 상장주식수. 휴장일은 빈 표 */
export function parseStockRows(json: unknown): Map<string, StockRow> {
  const rows = (json as { OutBlock_1?: { ISU_CD: string; TDD_CLSPRC: string; LIST_SHRS: string; ACC_TRDVOL?: string }[] }).OutBlock_1 ?? [];
  const out = new Map<string, StockRow>();
  for (const x of rows) {
    const close = Number(x.TDD_CLSPRC?.replace(/,/g, '')), shares = Number(x.LIST_SHRS?.replace(/,/g, ''));
    if (x.ISU_CD && close > 0 && shares > 0) out.set(x.ISU_CD, { close, shares, vol: Number((x.ACC_TRDVOL ?? '0').replace(/,/g, '')) });
  }
  return out;
}

const addMonthsIso = (d: string, n: number) => {
  const [y, m, day] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
};

/**
 * 일반 상장의 상장 2·3년 뒤 종가(그날이 휴장이면 앞 거래일)와 상장주식수, 최근 거래일 상장주식수를 채운다.
 * 시장을 옮긴 회사는 다른 시장 표에서 찾는다. 이미 받은 날짜는 다시 받지 않고, 한 번에 limit 번까지만 부른다
 */
export async function updateLongPrices(records: IpoRecord[], codeOf: (id: string) => string | undefined, prev: LongPrices, today: string,
  fetchTable: (m: IndexMarket, date: string) => Promise<Map<string, StockRow>>, limit: number): Promise<LongPrices> {
  const out: LongPrices = { latest: prev.latest, now: { ...prev.now }, close: { ...prev.close }, traded: { ...prev.traded }, first: { ...prev.first }, byId: Object.fromEntries(Object.entries(prev.byId).map(([k, v]) => [k, { ...v }])) };
  // 받은 표. null = 응답이 깨짐 (빈 본문 등)
  const memo = new Map<string, Map<string, StockRow> | null>();
  let calls = 0;
  const table = async (m: IndexMarket, d: string) => {
    const k = `${m} ${d}`;
    if (!memo.has(k)) {
      if (calls >= limit) return undefined;
      calls++;
      memo.set(k, await fetchTable(m, d).catch(() => null));
    }
    return memo.get(k)!;
  };
  const other = (m: IndexMarket): IndexMarket => (m === 'KOSPI' ? 'KOSDAQ' : 'KOSPI');
  const all = records.filter(r => r.dates.listing && r.dates.listing <= today
    && (r.market === 'KOSPI' || r.market === 'KOSDAQ') && codeOf(r.id)), gen = all.filter(r => r.listingType === 'general');
  // 최근 거래일 상장주식수 (분할·무상증자 보정, 현재 시가총액)
  if (out.latest !== today) {
    // 거래소가 최근 거래일 표를 잠깐 비워 줄 때가 있다: 받아 둔 날까지만 보고, 그보다 앞으로 돌아가지 않는다
    for (let d = today, i = 0; i < 10 && (!prev.latest || d > prev.latest); i++, d = addDays(d, -1)) {
      const p = await table('KOSPI', d);
      if (p === undefined) break;
      if (!p?.size) continue;                     // 휴장이거나 아직 안 나온 날
      const q = await table('KOSDAQ', d);
      if (q === undefined) break;
      if (!q?.size) continue;
      for (const r of all) { const x = p.get(codeOf(r.id)!) ?? q.get(codeOf(r.id)!); if (x) { out.now[r.id] = x.shares; out.close![r.id] = x.close; if (x.vol) out.traded![r.id] = d; } else delete out.close![r.id]; }
      out.latest = d;
      break;
    }
  }
  // 최근 상장한 회사의 첫날 종가: KIND 값과 맞대는 데 쓴다
  for (const r of all) {
    const d = r.dates.listing!, c = codeOf(r.id)!;
    if (out.first![r.id] || d < addDays(today, -30) || calls >= limit) continue;
    const x = (await table(r.market as IndexMarket, d))?.get(c) ?? (await table(other(r.market as IndexMarket), d))?.get(c);
    if (x) out.first![r.id] = x.close;
  }
  const need: { r: IpoRecord; key: 'year2' | 'year3'; target: string }[] = [];
  for (const r of gen) for (const [key, months] of [['year2', 24], ['year3', 36]] as const) {
    const target = addMonthsIso(r.dates.listing!, months);
    if (target <= today && !out.byId[r.id]?.[key]) need.push({ r, key, target });
  }
  need.sort((a, b) => a.target.localeCompare(b.target));
  for (const { r, key, target } of need) {
    const m = r.market as IndexMarket, code = codeOf(r.id)!;
    let point: LongPoint | undefined, stopped = false;
    for (let d = target, i = 0; i < 7; i++, d = addDays(d, -1)) {
      const t = await table(m, d);
      if (!t) { stopped = true; break; }          // 호출 한도, 또는 응답이 깨짐: 다음 수집에서 다시
      if (!t.size) continue;                      // 휴장
      const o = t.has(code) ? undefined : await table(other(m), d);
      if (!t.has(code) && !o) { stopped = true; break; }
      const hit = t.get(code) ?? o?.get(code);
      point = hit ? { date: d, close: hit.close, shares: hit.shares } : { missing: true };
      break;
    }
    if (stopped) break;
    (out.byId[r.id] ??= {})[key] = point ?? { missing: true };
  }
  return out;
}
