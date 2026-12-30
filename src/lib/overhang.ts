import type { IpoRecord, Market } from './types';
import { HOLDING_LABEL, type Holding } from './holdings';
import { addDays, addMonths, daysBetween } from './dates';
import { INST, instCounted, periodLabel, releaseDate, type FloatEntry } from './float';

/** 물량이 풀리는 날 한 줄 */
export interface OverhangRow {
  date: string; dday: number; id: string; name: string; market: Market;
  kind: 'institution' | 'holder' | Holding['kind']; label: string;
  /** 기관 확약은 배정 결과를 읽지 못한 회사만 주식 수 대신 전체 확약 비율. share 는 상장예정주식 대비 비율 */
  shares?: number; share?: number; amountKrw?: number; lockupRatio?: number; broker?: string;
  offerPrice?: number; latest?: number; latestDate?: string; ret?: number;
}

const LOCKUPS: [string, (d: string) => string][] = [['15일', d => addDays(d, 15)], ['1개월', d => addMonths(d, 1)], ['3개월', d => addMonths(d, 3)], ['6개월', d => addMonths(d, 6)]];

/** 유통가능물량 자료로 만든 해제 줄: 기관 확약(실제 배정), 주주 묶음별 보호예수 */
function floatReleases(r: IpoRecord, e: FloatEntry, L: string, holdings: Holding[]) {
  const lock = e.inst?.lock, counted = instCounted(e), out: { date: string; kind: 'institution' | 'holder'; label: string; shares: number; share: number }[] = [];
  const add = (m: number, kind: 'institution' | 'holder', who: string, shares: number) => { if (shares > 0) out.push({ date: releaseDate(L, m), kind, label: `${who} ${periodLabel(m)}`, shares, share: shares / e.total }); };
  const inst = (m: number) => { const k = (Object.keys(INST) as (keyof typeof INST)[]).find(x => INST[x] === m); return (k && lock?.[k]) || 0; };
  for (const m of Object.values(INST)) add(m, 'institution', '기관 확약', inst(m));
  e.steps.forEach((s, i) => {
    if (!i) return;
    const n = s.n - e.steps[i - 1].n - (counted ? inst(s.m) : 0), who = Object.entries(e.who?.[String(s.m)] ?? {}), date = releaseDate(L, s.m);
    // 주관사 몫은 공시에서 따로 모은 주관사 물량 줄이 같은 때 있으면 그쪽에 맡긴다
    const own = holdings.filter(h => h.recordId === r.id && !h.unconfirmed && h.kind !== 'warrant' && h.sellableFrom && Math.abs(daysBetween(h.sellableFrom, date)) <= 10);
    if (who.length && Math.abs(who.reduce((a, x) => a + x[1], 0) - n) <= n * 0.02) who.forEach(([w, k]) => { if (!(w === '주관사' && own.length)) add(s.m, 'holder', w, k); });
    else add(s.m, 'holder', '보호예수', n - own.reduce((a, h) => a + h.shares, 0));
  });
  return out;
}

/** 화면에 보낼 자료 줄이기: 오늘부터 days일 안에 풀리는 것이 있는 회사만 */
export function floatWithin(records: IpoRecord[], float: Record<string, FloatEntry>, today: string, days: number): Record<string, FloatEntry> {
  const end = addDays(today, days), hit = (L: string, e: FloatEntry) => [...e.steps.map(s => s.m), ...Object.values(INST)].some(m => { const d = releaseDate(L, m); return m > 0 && d >= today && d <= end && (e.steps.some(s => s.m === m) || !!e.inst?.lock); });
  return Object.fromEntries(records.flatMap(r => { const e = float[r.id], L = r.dates.listing; return e && L && hit(L, e) ? [[r.id, e] as const] : []; }));
}

/**
 * 오늘부터 days일 안에 풀리는 물량: 기관 의무보유 확약 해제(상장일부터 15일·1·3·6개월, 확약이 있던 일반 상장만)와
 * 주관사 물량(의무인수분·상장 전 투자분·실권주 인수분이 팔 수 있게 되는 날, 신주인수권 행사 시작일). 공시로 확인되지 않은 1% 의무취득분은 뺀다
 */
export function overhangRows(records: IpoRecord[], holdings: Holding[], today: string, days: number, float: Record<string, FloatEntry> = {}): OverhangRow[] {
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
    if (r.listingType !== 'general' || !L) continue;
    const e = float[r.id], lock = e?.inst?.lock;
    if (e) out.push(...floatReleases(r, e, L, holdings).filter(x => inWin(x.date)).map(x => ({ ...x, dday: daysBetween(today, x.date), id: r.id, name: r.name, market: r.market, ...price(r) })));
    if (lock || !((r.results.lockupRatio ?? 0) > 0)) continue;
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
  const order: OverhangRow['kind'][] = ['institution', 'holder', 'obligation', 'investment', 'unsubscribed', 'conditional', 'warrant'];
  return out.sort((x, y) => x.date.localeCompare(y.date, 'ko') || x.name.localeCompare(y.name, 'ko') || order.indexOf(x.kind) - order.indexOf(y.kind) || x.label.localeCompare(y.label, 'ko'));
}
