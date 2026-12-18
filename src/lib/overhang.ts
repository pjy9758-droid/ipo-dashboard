import type { IpoRecord, Market } from './types';
import { HOLDING_LABEL, type Holding } from './holdings';
import { addDays, addMonths, daysBetween } from './dates';

/** 물량이 풀리는 날 한 줄 */
export interface OverhangRow {
  date: string; dday: number; id: string; name: string; market: Market;
  kind: 'institution' | Holding['kind']; label: string;
  /** 주관사 물량만 주식 수를 안다. 기관 확약은 전체 확약 비율만 */
  shares?: number; amountKrw?: number; lockupRatio?: number; broker?: string;
  offerPrice?: number; latest?: number; latestDate?: string; ret?: number;
}

const LOCKUPS: [string, (d: string) => string][] = [['15일', d => addDays(d, 15)], ['1개월', d => addMonths(d, 1)], ['3개월', d => addMonths(d, 3)], ['6개월', d => addMonths(d, 6)]];

/**
 * 오늘부터 days일 안에 풀리는 물량: 기관 의무보유 확약 해제(상장일부터 15일·1·3·6개월, 확약이 있던 일반 상장만)와
 * 주관사 물량(의무인수분·상장 전 투자분·실권주 인수분이 팔 수 있게 되는 날, 신주인수권 행사 시작일). 공시로 확인되지 않은 1% 의무취득분은 뺀다
 */
export function overhangRows(records: IpoRecord[], holdings: Holding[], today: string, days: number): OverhangRow[] {
  const end = addDays(today, days);
  const inWin = (d?: string) => !!d && d >= today && d <= end;
  const byId = new Map(records.map(r => [r.id, r]));
  const price = (r: IpoRecord) => {
    const offerPrice = r.offer.finalPrice, latest = r.prices.latest;
    return { offerPrice, latest, latestDate: r.prices.latestDate, ...(offerPrice && latest ? { ret: latest / offerPrice - 1 } : {}) };
  };
  const out: OverhangRow[] = [];
  for (const r of records) {
    const L = r.dates.listing;
    if (r.listingType !== 'general' || !L || !((r.results.lockupRatio ?? 0) > 0)) continue;
    for (const [n, f] of LOCKUPS) {
      const d = f(L);
      if (inWin(d)) out.push({ date: d, dday: daysBetween(today, d), id: r.id, name: r.name, market: r.market, kind: 'institution', label: `기관 확약 ${n}`, lockupRatio: r.results.lockupRatio, ...price(r) });
    }
  }
  for (const h of holdings) {
    const r = byId.get(h.recordId);
    if (!r || h.unconfirmed || !inWin(h.sellableFrom)) continue;
    const label = `${h.broker} ${HOLDING_LABEL[h.kind]}${h.kind === 'warrant' ? ' 행사 시작' : ''}`;
    out.push({ date: h.sellableFrom!, dday: daysBetween(today, h.sellableFrom!), id: r.id, name: r.name, market: r.market, kind: h.kind, label, broker: h.broker,
      shares: h.shares, amountKrw: h.amountKrw ?? (h.pricePerShare ? h.pricePerShare * h.shares : undefined), ...price(r) });
  }
  const order: OverhangRow['kind'][] = ['institution', 'obligation', 'investment', 'unsubscribed', 'conditional', 'warrant'];
  return out.sort((x, y) => x.date.localeCompare(y.date) || x.name.localeCompare(y.name) || order.indexOf(x.kind) - order.indexOf(y.kind) || x.label.localeCompare(y.label));
}
