import { addDays, addMonths } from './dates';

/** 유진투자증권이 주관한 공모에서 유진이 갖게 되는 물량 (data/eugene.json) */

export type Lockup = { months: number } | { days: number };
export interface FinalTermsHoldings {
  obligation?: { shares: number; amountKrw?: number; lockup?: Lockup };   // 상장주선인 의무인수분
  conditional?: { shares: number; amountKrw?: number };                   // 의무배정 미달 시 1% 의무취득분
  investment?: { shares: number; lockup?: Lockup };                       // 상장 전 투자분
  warrant?: { shares: number; fromMonths: number; toMonths: number; price?: number }; // 주관사 신주인수권
}
export interface IssuanceHoldings {
  obligationCancelled: boolean; conditionalCancelled: boolean;
  unsubscribed?: number; unsubscribedBy: string[];
}

export type HoldingKind = 'obligation' | 'conditional' | 'investment' | 'warrant' | 'unsubscribed';
export const HOLDING_LABEL: Record<HoldingKind, string> = {
  obligation: '의무인수분', conditional: '1% 의무취득분', investment: '상장 전 투자분', warrant: '신주인수권', unsubscribed: '실권주 인수분',
};

export interface EugeneHolding {
  recordId: string; company: string; listing?: string;
  kind: HoldingKind; shares: number; pricePerShare?: number; amountKrw?: number;
  /** 팔 수 있게 되는 날 (신주인수권은 행사 시작일). 상장 전이면 없음 */
  sellableFrom?: string;
  /** 신주인수권 행사 마감일 */
  until?: string;
  note?: string;
  /** 근거 공시 */
  source: string;
}

const after = (listing: string | undefined, l?: Lockup) =>
  !listing ? undefined : !l ? listing : 'months' in l ? addMonths(listing, l.months) : addDays(listing, l.days);

export function buildEugeneHoldings(
  r: { id: string; name: string; listing?: string; finalPrice?: number; dart: string },
  f: FinalTermsHoldings, iss?: IssuanceHoldings,
): EugeneHolding[] {
  const base = { recordId: r.id, company: r.name, ...(r.listing ? { listing: r.listing } : {}) };
  const rows: EugeneHolding[] = [];
  const push = (h: Omit<EugeneHolding, 'recordId' | 'company' | 'listing' | 'source'>) => rows.push({ ...base, ...h, source: r.dart });
  if (f.obligation && !iss?.obligationCancelled)
    push({ kind: 'obligation', shares: f.obligation.shares, amountKrw: f.obligation.amountKrw,
      ...(r.finalPrice ? { pricePerShare: r.finalPrice } : {}), sellableFrom: after(r.listing, f.obligation.lockup) });
  if (f.conditional && !iss?.conditionalCancelled)
    // 「증권 인수업무 등에 관한 규정」 제9조제14항: 상장일부터 6개월 이상 보유
    push({ kind: 'conditional', shares: f.conditional.shares, amountKrw: f.conditional.amountKrw,
      sellableFrom: after(r.listing, { months: 6 }), note: '의무배정 미달 시에만 취득' });
  if (f.investment)
    push({ kind: 'investment', shares: f.investment.shares, sellableFrom: after(r.listing, f.investment.lockup) });
  if (f.warrant)
    push({ kind: 'warrant', shares: f.warrant.shares, ...(f.warrant.price ? { pricePerShare: f.warrant.price } : {}),
      sellableFrom: after(r.listing, { months: f.warrant.fromMonths }), until: after(r.listing, { months: f.warrant.toMonths }) });
  if (iss?.unsubscribed && iss.unsubscribedBy.some(b => b.includes('유진')))
    push({ kind: 'unsubscribed', shares: iss.unsubscribed, sellableFrom: r.listing,
      ...(iss.unsubscribedBy.length > 1 ? { note: `${iss.unsubscribedBy.join('·')} 공동 인수 (회사별 수량은 공시에 없음)` } : {}) });
  for (const x of rows) for (const k of Object.keys(x) as (keyof EugeneHolding)[]) if (x[k] === undefined) delete x[k];
  return rows;
}

/** 아직 못 파는 물량, 최근 1년 안에 풀린 물량, 행사 기간이 남은 신주인수권, 상장 전 물량. 매도 가능일 순 */
export function visibleHoldings(rows: EugeneHolding[], today: string): EugeneHolding[] {
  const yearAgo = addDays(today, -365);
  return rows
    .filter(r => !r.sellableFrom || r.sellableFrom >= yearAgo || (r.until !== undefined && r.until >= today))
    .sort((a, b) => (a.sellableFrom ?? '9999').localeCompare(b.sellableFrom ?? '9999'));
}

export interface HoldingValue { cost?: number; price?: number; priceDate?: string; ret?: number; gain?: number; belowStrike?: boolean }
/** 취득가(주당) · 현재가 · 수익률 · 평가손익. 신주인수권은 행사가를 취득가로 본다 */
export function valueHolding(h: EugeneHolding, p?: { latest?: number; latestDate?: string; offerPrice?: number }): HoldingValue {
  const cost = h.pricePerShare ?? (h.amountKrw && h.shares ? Math.round(h.amountKrw / h.shares) : undefined)
    ?? (h.kind === 'unsubscribed' ? p?.offerPrice : undefined);   // 실권주는 공모가로 인수
  const price = p?.latest;
  return {
    ...(cost ? { cost } : {}),
    ...(price ? { price } : {}),
    ...(price && p?.latestDate ? { priceDate: p.latestDate } : {}),
    // 신주인수권은 행사할지 모르는 권리라 현재가가 행사가보다 낮으면 손실로 보지 않는다
    ...(cost && price && h.kind === 'warrant' && price < cost ? { belowStrike: true }
      : cost && price ? { ret: price / cost - 1, gain: (price - cost) * h.shares } : {}),
  };
}
