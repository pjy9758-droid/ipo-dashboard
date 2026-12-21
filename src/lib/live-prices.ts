import type { IpoRecord } from './types';

/** 상장일 장중 시세 (data/live-prices.json): 상장 당일에만 10분마다 KIND에서 받아 온다 */
export interface LivePrices { date: string; at: string; final: boolean; byId: Record<string, number> }

/** 그날 상장한 회사의 첫날 종가 자리에 장중 가격을 넣는다. 장 마감 전이면 몇 시 기준인지(liveAt)도 붙인다 */
export function applyLive(records: IpoRecord[], live: LivePrices | null): IpoRecord[] {
  if (!live) return records;
  return records.map(r => {
    const p = live.byId[r.id];
    if (p === undefined || r.dates.listing !== live.date) return r;
    const prices = { ...r.prices, firstDayClose: p };
    if (live.final) delete prices.liveAt; else prices.liveAt = live.at;
    return { ...r, prices };
  });
}
