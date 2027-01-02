import type { IpoRecord } from './types';
import { addDays } from './dates';
import { offerBase, returnOf } from './format';
import { feeTotal } from './offer-fee';

/** 올리기 전에 막는 장치. 이상한 값만 그 칸을 비우고(data/held.json), 이미 확인한 값이 갑자기 바뀌거나 사라지면 앞 값을 지킨다(data/confirmed.json).
 *  한 곳에서만 읽었다는 까닭만으로는 비우지 않는다 */
export const GUARDED = { finalPrice: '공모가', amount: '공모금액', band: '희망가', allotment: '배정', ic: '기관경쟁률', lock: '확약 비율', retail: '일반경쟁률', fee: '인수수수료', first: '첫날 수익률', month1: '1개월 수익률', month3: '3개월 수익률', month6: '6개월 수익률', year1: '1년 수익률', latest: '현재가', float: '유통물량', valuation: '평가 내용', bids: '신청가격 분포', financials: '재무 요약', syndicate: '인수단' } as const;
export type GuardField = keyof typeof GUARDED;
export interface Held { why: string; keep?: number[] }
export type HeldFile = Record<string, Partial<Record<GuardField, Held>>>;
/** 확인한 값. 주가는 공모가 대비 수익률로 적어, 액면분할로 함께 조정돼도 같은 값이 된다 */
export type Confirmed = Record<string, Partial<Record<GuardField, number[]>>>;

const PRICE = { first: 'firstDayClose', month1: 'month1', month3: 'month3', month6: 'month6', year1: 'year1' } as const;
type PriceField = keyof typeof PRICE;
const isPrice = (f: string): f is PriceField => f in PRICE;

export function guardValues(r: IpoRecord): Partial<Record<GuardField, number[]>> {
  const { offer: o, results: q } = r, v: [GuardField, (number | undefined)[]][] = [['finalPrice', [o.finalPrice]], ['amount', [o.amountKrw]], ['band', [o.priceBandLow, o.priceBandHigh]], ['ic', [q.institutionalCompetition]], ['lock', [q.lockupRatio]], ['retail', [q.retailCompetition]], ['fee', [feeTotal(r) ?? undefined]],
    ...(Object.keys(PRICE) as PriceField[]).map((f): [GuardField, (number | undefined)[]] => [f, [returnOf(r, r.prices[PRICE[f]])]])];
  return Object.fromEntries(v.filter(([, x]) => x[0] != null).map(([k, x]) => [k, x.filter((n): n is number => n != null).map(n => Math.round(n * 1e4) / 1e4)]));
}

export interface Change { id: string; name: string; field: GuardField; what: string; keep?: number[] }
const josa = (s: string, a: string, b: string) => { const c = s.charCodeAt(s.length - 1); return c >= 0xac00 && (c - 0xac00) % 28 ? a : b; };
const show = (f: GuardField, v: number[]) => v.map(n => (f === 'lock' || isPrice(f) ? `${(n * 100).toFixed(1)}%` : n.toLocaleString('en-US', { maximumFractionDigits: 2 }))).join('~');

/** 상장한 지 두 달이 지난 회사의 값 가운데 확인해 둔 것과 달라진 것 */
export function changedValues(records: IpoRecord[], seen: Confirmed, today: string): Change[] {
  const settled = addDays(today, -60), out: Change[] = [];
  for (const r of records) {
    const old = seen[r.id]; if (!old || !r.dates.listing || r.dates.listing > settled) continue;
    const now = guardValues(r);
    for (const f of Object.keys(old) as GuardField[]) {
      const a = old[f]!, b = now[f], near = (x: number, y: number) => Math.abs(x - y) <= (isPrice(f) ? .02 * (1 + Math.abs(x)) : Math.max(.006, Math.abs(x) * .001));
      if (b && a.length === b.length && a.every((x, i) => near(x, b[i]))) continue;
      const l = GUARDED[f];
      out.push({ id: r.id, name: r.name, field: f, keep: a, what: b ? `${l}${josa(l, '이', '가')} ${show(f, a)}에서 ${show(f, b)}로 바뀜` : `${l} ${show(f, a)}이 사라짐` });
    }
  }
  return out;
}

/** 현재가가 첫날 종가와 똑같은 회사가 다섯 곳에 한 곳을 넘으면 거래소가 현재가 대신 첫날 종가를 준 것이다 */
export function bulkPriceTells(records: IpoRecord[], today: string): Change[] {
  const old = records.filter(r => r.dates.listing && r.dates.listing < addDays(today, -30) && r.dates.listing > addDays(today, -730) && r.prices.latest && r.prices.firstDayClose), same = old.filter(r => r.prices.latest === r.prices.firstDayClose);
  return same.length * 5 > old.length ? same.map(r => ({ id: r.id, name: r.name, field: 'latest' as const, what: '현재가가 첫날 종가와 똑같음 (휴장일 응답으로 보임)' })) : [];
}

/** 교차검증의 결과로 비울 칸(held)과 확인된 값(confirmed)을 정한다 */
export function judge(records: IpoRecord[], found: { id?: string; name: string; what: string; hide?: GuardField }[], seen: Confirmed, today: string): { held: HeldFile; confirmed: Confirmed; problems: { name: string; what: string }[] } {
  const held: HeldFile = {}, confirmed: Confirmed = { ...seen }, problems: { name: string; what: string }[] = [], hold = (id: string, f: GuardField, h: Held) => { held[id] = { ...held[id], [f]: h }; };
  const bulk = bulkPriceTells(records, today);
  for (const c of changedValues(records, seen, today)) { hold(c.id, c.field, { why: c.what, keep: c.keep }); problems.push({ name: c.name, what: `${c.what} (앞 값을 그대로 보여 줌)` }); }
  for (const p of found) { if (p.id && p.hide && !held[p.id]?.[p.hide]) hold(p.id, p.hide, { why: p.what }); problems.push({ name: p.name, what: p.id && p.hide ? `${p.what} (확인될 때까지 비움)` : p.what }); }
  for (const c of bulk) hold(c.id, c.field, { why: c.what });
  if (bulk.length) problems.push({ name: `${bulk[0].name} 등 ${bulk.length}곳`, what: `${bulk[0].what} (현재가를 비움)` });
  for (const r of records) {
    if (!r.dates.listing || r.dates.listing > addDays(today, -60)) continue;
    const fresh = Object.entries(guardValues(r)).filter(([f]) => !seen[r.id]?.[f as GuardField] && !held[r.id]?.[f as GuardField]);
    if (fresh.length) confirmed[r.id] = { ...confirmed[r.id], ...Object.fromEntries(fresh) };
  }
  return { held, confirmed, problems };
}
/** 한 회사를 한 줄로 적어, 바뀐 곳만 기록에 남게 한다 */
export const byLine = (o: object): string => `{\n${Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'ko')).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}\n`;

export function applyHeld(records: IpoRecord[], held: HeldFile): IpoRecord[] {
  return records.map(r => {
    const h = held[r.id]; if (!h) return r;
    let bare = false; const offer = { ...r.offer }, results = { ...r.results }, prices = { ...r.prices };
    const set = <T extends object>(o: T, k: keyof T, v: number | undefined) => { if (v === undefined) delete o[k]; else (o as Record<keyof T, unknown>)[k] = v; };
    for (const [f, { keep }] of Object.entries(h) as [GuardField, Held][]) {
      if (f === 'finalPrice') set(offer, 'finalPrice', keep?.[0]); else if (f === 'amount') set(offer, 'amountKrw', keep?.[0]);
      else if (f === 'band') { set(offer, 'priceBandLow', keep?.[0]); set(offer, 'priceBandHigh', keep?.[1]); } else if (f === 'allotment') delete offer.allotment;
      // 인수인이 여럿이면 앞 값의 몫을 나눌 수 없으니 합계만 되살린다
      else if (f === 'fee') { offer.syndicate = offer.syndicate?.map(({ fee: _, ...m }) => m); if (keep && offer.syndicate?.length === 1) offer.syndicate = [{ ...offer.syndicate[0], fee: keep[0] }]; else set(offer, 'feeKrw', keep && !offer.syndicate?.length ? keep[0] : undefined); }
      else if (f === 'ic') set(results, 'institutionalCompetition', keep?.[0]); else if (f === 'lock') set(results, 'lockupRatio', keep?.[0]); else if (f === 'retail') set(results, 'retailCompetition', keep?.[0]);
      else if (f === 'bids') delete results.bids; else if (f === 'financials') bare = true; else if (f === 'syndicate') delete offer.syndicate; else if (f === 'valuation') { if (offer.valuation) { const { perShare: _, discount: __, multiple: ___, ...v } = offer.valuation; offer.valuation = v; } }
      else if (f === 'latest') { delete prices.latest; delete prices.latestDate; }
      else if (isPrice(f)) { const b = offerBase(r); set(prices, PRICE[f], keep && b ? Math.round(b * (1 + keep[0])) : undefined); }
    }
    return { ...r, offer, results, prices, ...(bare ? { statements: undefined, financials: undefined } : {}) };
  });
}
