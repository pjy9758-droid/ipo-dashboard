import { addDays, addMonths } from './dates';

import { brokerShort } from './brokers';

/** 공모에서 주관사가 갖게 되는 물량 (data/holdings.json). 공시에서 확인할 수 있는 물량만 */

export type Lockup = { months: number } | { days: number };
/** 공시 표의 회사 한 줄 */
export interface FirmLot { firm: string; shares: number; amountKrw?: number; lockup?: Lockup }
export interface FinalTermsHoldings {
  obligation: FirmLot[];    // 상장주선인 의무인수분
  conditional: FirmLot[];   // 의무배정 미달 시 1% 의무취득분
  investment: FirmLot[];    // 상장 전 투자분 (주주별 매각제한 표의 증권사 줄)
  warrant?: { shares: number; fromMonths: number; toMonths: number; price?: number }; // 주관사 신주인수권
}
export interface IssuanceHoldings {
  obligationCancelled: boolean; conditionalCancelled: boolean;
  unsubscribed?: number; unsubscribedBy: string[];
  /** 기관 배정 중 의무보유 확약 기관 몫: 1개월 이상 확약만(최소), 15일 확약 포함(최대) */
  lockupMin?: number; lockupMax?: number;
}

export type HoldingKind = 'obligation' | 'conditional' | 'investment' | 'warrant' | 'unsubscribed';
export const HOLDING_LABEL: Record<HoldingKind, string> = {
  obligation: '의무인수분', conditional: '1% 의무취득분', investment: '상장 전 투자분', warrant: '신주인수권', unsubscribed: '실권주 인수분',
};

export interface Holding {
  recordId: string; company: string; listing?: string;
  /** 증권사 짧은 이름. 여러 회사가 함께 인수한 실권주는 'A·B' */
  broker: string;
  kind: HoldingKind; shares: number; pricePerShare?: number; amountKrw?: number;
  /** 팔 수 있게 되는 날 (신주인수권은 행사 시작일). 상장 전이면 없음 */
  sellableFrom?: string;
  /** 신주인수권 행사 마감일 */
  until?: string;
  note?: string;
  /** 1% 의무취득분처럼 실제로 샀는지 공시로 확인되지 않은 물량 */
  unconfirmed?: boolean;
  /** 근거 공시 */
  source: string;
}

const after = (listing: string | undefined, l?: Lockup) =>
  !listing ? undefined : !l ? listing : 'months' in l ? addMonths(listing, l.months) : addDays(listing, l.days);

/** brokers: 이 공모의 대표·공동주관사 짧은 이름 (첫째가 대표주관사) */
export function buildHoldings(
  r: { id: string; name: string; listing?: string; finalPrice?: number; dart: string; brokers: string[]; filed?: string; syndicate?: { name: string; shares?: number }[] },
  f: FinalTermsHoldings, iss?: IssuanceHoldings,
): Holding[] {
  const base = { recordId: r.id, company: r.name, ...(r.listing ? { listing: r.listing } : {}) };
  const rows: Holding[] = [];
  const push = (broker: string, h: Omit<Holding, 'recordId' | 'company' | 'listing' | 'source' | 'broker'>) =>
    rows.push({ ...base, broker, ...h, source: r.dart });
  if (!iss?.obligationCancelled) for (const x of f.obligation)
    push(brokerShort(x.firm), { kind: 'obligation', shares: x.shares, amountKrw: x.amountKrw,
      ...(r.finalPrice ? { pricePerShare: r.finalPrice } : {}), sellableFrom: after(r.listing, x.lockup) });
  // 「증권 인수업무 등에 관한 규정」 제9조제14항: 확약 기관 배정이 의무배정 수량(기관 몫의 40%, 2025년까지 처음 낸 신고서는 30%)에
  // 못 미칠 때만 공모주식의 1%를 사서 상장일부터 6개월 이상 보유
  const bar = r.filed && r.filed < '2026-01-01' ? 0.3 : 0.4;
  const status = !iss ? 'pending' : iss.lockupMin == null || iss.lockupMax == null ? 'nodata'
    : iss.lockupMin >= bar ? 'skip' : iss.lockupMax < bar ? 'bought' : 'unclear';
  if (!iss?.conditionalCancelled && status !== 'skip') for (const x of f.conditional)
    push(brokerShort(x.firm), { kind: 'conditional', shares: x.shares, amountKrw: x.amountKrw, sellableFrom: after(r.listing, { months: 6 }),
      ...(status === 'bought' ? { note: '확약 배정 미달로 취득 (실적보고서 기준)' } : { unconfirmed: true,
        note: status === 'pending' ? '취득 여부 미확인 (증권발행실적보고서 전)' : status === 'nodata' ? '취득 여부 미확인 (확약 배정 현황 없음)'
          : `취득 여부 미확인 (확약 배정 ${Math.round(iss!.lockupMin! * 100)}~${Math.round(iss!.lockupMax! * 100)}%, 기준 ${bar * 100}%)` }) });
  for (const x of f.investment) {
    const b = brokerShort(x.firm);
    if (r.brokers.includes(b)) push(b, { kind: 'investment', shares: x.shares, sellableFrom: after(r.listing, x.lockup) });
  }
  if (f.warrant && r.brokers.length)
    push(r.brokers[0], { kind: 'warrant', shares: f.warrant.shares, ...((f.warrant.price ?? r.finalPrice) ? { pricePerShare: f.warrant.price ?? r.finalPrice } : {}),   // 행사가격은 확정공모가액
      sellableFrom: after(r.listing, { months: f.warrant.fromMonths }), until: after(r.listing, { months: f.warrant.toMonths }),
      ...(r.brokers.length > 1 ? { note: `공동주관 (${r.brokers.join('·')}): 회사별 배분은 공시 확인` } : {}) });
  if (iss?.unsubscribed && iss.unsubscribedBy.length) {
    const firms = [...new Set(iss.unsubscribedBy.map(brokerShort))];
    const by = firms.join('·');
    const notes: string[] = [];
    if (firms.length > 1) {
      // 회사별 수량은 공시에 없어서 인수단 표의 인수 주식 비율로 나눈 추정치를 적는다
      const sh = firms.map(f => r.syndicate?.find(x => brokerShort(x.name) === f)?.shares);
      const sum = sh.reduce<number>((a, x) => a + (x ?? 0), 0);
      notes.push(sh.every(x => x) && sum
        ? `${by} 공동 인수 · 인수 비율로 나누면 ${firms.map((f, i) => `${f} 약 ${Math.round(iss.unsubscribed! * sh[i]! / sum).toLocaleString('ko-KR')}주`).join(', ')} (추정)`
        : `${by} 공동 인수 (회사별 수량은 공시에 없음)`);
    }
    const gone = [iss.obligationCancelled && f.obligation.length && '의무인수분', iss.conditionalCancelled && f.conditional.length && '1% 의무취득분'].filter(Boolean);
    if (gone.length) notes.push(`실권주가 ${gone.join('·')}보다 많아 ${gone.length > 1 ? '둘 다 ' : ''}발행 안 함`);
    push(by, { kind: 'unsubscribed', shares: iss.unsubscribed, sellableFrom: r.listing, ...(notes.length ? { note: notes.join(' · ') } : {}) });
  }
  for (const x of rows) for (const k of Object.keys(x) as (keyof Holding)[]) if (x[k] === undefined) delete x[k];
  return rows;
}

/** 아직 못 파는 물량, 최근 1년 안에 풀린 물량, 행사 기간이 남은 신주인수권, 상장 전 물량. 매도 가능일 순 */
export function visibleHoldings(rows: Holding[], today: string): Holding[] {
  const yearAgo = addDays(today, -365);
  return rows
    .filter(r => !r.sellableFrom || r.sellableFrom >= yearAgo || (r.until !== undefined && r.until >= today))
    .sort((a, b) => (a.sellableFrom ?? '9999').localeCompare(b.sellableFrom ?? '9999', 'ko'));
}

export interface HoldingValue { cost?: number; price?: number; priceDate?: string; ret?: number; gain?: number; belowStrike?: boolean }
/** 취득가(주당) · 현재가 · 수익률 · 평가손익. 신주인수권은 행사가를 취득가로 본다 */
export function valueHolding(h: Holding, p?: { latest?: number; latestDate?: string; offerPrice?: number }): HoldingValue {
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
