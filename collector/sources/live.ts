import type { IpoRecord } from '../../src/lib/types';
import type { LivePrices } from '../../src/lib/live-prices';
import { normalizeName } from '../normalize';

const kst = (now: Date) => new Date(now.getTime() + 9 * 3600_000).toISOString();   // 'YYYY-MM-DDTHH:MM...' 한국 시각

/** 오늘(한국 날짜) 상장하는 회사 */
export function todaysListings(records: IpoRecord[], now: Date): IpoRecord[] {
  const day = kst(now).slice(0, 10);
  return records.filter(r => r.dates.listing === day);
}

/** KIND 공모가 대비 주가 목록에서 오늘 상장한 회사의 지금 가격만 뽑는다. 15:30(장 마감) 뒤면 final */
export function liveSnapshot(records: IpoRecord[], rows: { name: string; listing: string; firstDayClose?: number }[], now: Date): LivePrices {
  const t = kst(now), date = t.slice(0, 10), at = t.slice(11, 16);
  const today = new Map(todaysListings(records, now).map(r => [normalizeName(r.name), r.id]));
  const byId: Record<string, number> = {};
  for (const x of rows) {
    const id = x.listing === date ? today.get(normalizeName(x.name)) : undefined;
    if (id && x.firstDayClose) byId[id] = x.firstDayClose;
  }
  return { date, at, final: at >= '15:30', byId };
}
