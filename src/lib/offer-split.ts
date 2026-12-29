import type { IpoRecord, Market } from './types';
import { dayOneFloat, type FloatEntry } from './float';
import { leadBrokers } from './brokers';
import { trackLabel } from './format';
import { feeTotal } from './offer-fee';

/** 회사 한 곳의 공모 구성. 금액은 원. fresh·old는 신주모집액·구주매출액, ratio는 공모주식수 ÷ 상장 첫날 상장주식수(아직 없으면 상장예정주식수). cap은 공모 시총(공모가 x 상장주식수). 확인하지 못한 값은 null */
export interface OfferSplit { id: string; name: string; market?: Market; listing: string; amount: number; fresh: number | null; old: number | null; ratio: number | null; cap: number | null;
  /** 실무자가 견주는 값: 대표·공동주관사, 트랙, 상장 첫날 유통가능 비율, 인수수수료(원) */
  lead: string[]; track?: string; free: number | null; fee: number | null }

/** 최종 투자설명서에서 읽은 신주(f)·구주(o) 주식수와 상장 첫날 상장주식수(t). no는 접수번호 (data/offer-split.json) */
export type SplitFile = Record<string, { f: number; o: number; t?: number; no: string } | { none: true; t?: number; no: string }>;

/** 상장한 회사의 공모 구성 (일반·이전상장). 투자설명서에서 읽은 주식수가 먼저고, 없으면 KIND의 공모주식수 x 공모가가 공모금액과 0.5% 안에서 맞을 때만 나눈다 */
export function offerSplits(records: IpoRecord[], float: Record<string, FloatEntry>, today: string, read: SplitFile = {}): OfferSplit[] {
  return records.flatMap(r => {
    const { amountKrw: amount, finalPrice } = r.offer, listing = r.dates.listing, x = read[r.id], doc = x && 'f' in x ? x : undefined;
    const shares = doc ? doc.f + doc.o : r.offer.shares, sold = doc ? doc.o : r.offer.secondaryShares ?? 0;
    if (!amount || !listing || listing > today || (r.listingType !== 'general' && r.listingType !== 'transfer')) return [];
    const ok = !!shares && (!!doc || (!!finalPrice && sold <= shares && Math.abs(shares * finalPrice / amount - 1) <= .005)), total = x?.t ?? r.profile?.listingShares ?? float[r.id]?.total, ratio = ok && total ? shares / total : null;
    return [{ id: r.id, name: r.name, market: r.market, listing, amount, fresh: ok ? amount * (shares - sold) / shares : null, old: ok ? amount * sold / shares : null, ratio: ratio && ratio <= 1 ? ratio : null, cap: ratio && ratio <= 1 && finalPrice ? finalPrice * total! : null,
      lead: leadBrokers(r), track: trackLabel(r), free: float[r.id]?.steps?.length ? dayOneFloat(float[r.id], listing).pct : null, fee: feeTotal(r) }];
  });
}
/** 합계: 신주·구주 비율은 확인된 회사끼리만 셈한다 */
export function splitSum(rows: OfferSplit[]) {
  const known = rows.filter(x => x.fresh != null), fresh = known.reduce((a, x) => a + x.fresh!, 0), old = known.reduce((a, x) => a + x.old!, 0), rs = rows.flatMap(x => (x.ratio == null ? [] : [x.ratio])).sort((a, b) => a - b), h = rs.length >> 1;
  return { amount: rows.reduce((a, x) => a + x.amount, 0), fresh, old, issuers: known.filter(x => x.fresh! > 0).length, sellers: known.filter(x => x.old! > 0).length, unknown: rows.length - known.length, noRatio: rows.length - rs.length, freshPct: fresh + old ? fresh / (fresh + old) : null, median: rs.length ? (rs.length % 2 ? rs[h] : (rs[h - 1] + rs[h]) / 2) : null };
}
