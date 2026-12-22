import type { IpoRecord } from './types';
import type { Holding } from './holdings';
import { daysBetween } from './dates';

const key = (s: string) => s.normalize('NFKC').replace(/\(주\)|주식회사/g, '').replace(/[\s.·,]/g, '').toLowerCase();
const drop = <T extends object>(o: T, ...ks: (keyof T)[]): T => { const c = { ...o }; for (const k of ks) delete c[k]; return c; };

/** 출처 원문의 오타와 잘못 붙은 값을 화면·통계에 쓰기 전에 바로잡는다. 확실한 것만 고치고, 믿을 수 없는 값은 비운다 */
export function cleanRecords(records: IpoRecord[], corps: { name: string; listed: string }[] = []): IpoRecord[] {
  const listed = new Map(corps.map(c => [key(c.name), c.listed]));
  return records.map(src => {
    let r = { ...src, dates: { ...src.dates }, offer: { ...src.offer }, results: { ...src.results } };
    const o = r.offer, d = r.dates;
    // KIND는 합병한 스팩의 상장 기록도 지금 회사 이름으로 준다. 공모가 2,000원에 희망가 상단이 없으면 스팩이다
    if ((r.listingType === 'general' || r.listingType === 'transfer') && o.finalPrice === 2000 && o.priceBandHigh == null) r = { ...drop(r, 'track'), listingType: 'spac' };
    // 스팩 소멸합병 상장일: KIND 상장법인 목록의 상장일 (승인 뒤 1년 안일 때만). 존속합병은 목록의 날이 스팩 상장일이라 쓰지 않는다
    if (r.listingType === 'spac_merger' && r.reviewOutcome === 'approved' && !d.listing && d.reviewResult && /소멸합병/.test(r.preReview?.type ?? '')) {
      const l = listed.get(key(r.name)); const gap = l ? daysBetween(d.reviewResult, l) : -1;
      if (l && gap > 0 && gap <= 365) d.listing = l;
    }
    // 재상장·리츠 등도 KIND가 '상장 승인'(상장까지 마침)인데 상장일이 비면 같은 목록에서 채운다
    if (r.listingType !== 'spac_merger' && !d.listing && d.reviewResult && r.preReview?.result?.replace(/\s/g, '') === '상장승인') {
      const l = listed.get(key(r.name)); const gap = l ? daysBetween(d.reviewResult, l) : -1;
      if (l && gap >= 0 && gap <= 365) d.listing = l;
    }
    // 공모를 한 번 거뒀다가 다시 해서 상장한 회사는 철회가 아니다
    if (r.offerWithdrawn && d.listing && r.prices.firstDayClose != null) r = drop(r, 'offerWithdrawn');
    // 심사를 철회·미승인 받은 스팩합병에 붙은 상장일은 다른 상장의 것
    if (r.listingType === 'spac_merger' && (r.reviewOutcome === 'withdrawn' || r.reviewOutcome === 'rejected') && d.listing) { delete d.listing; r = { ...r, prices: {} }; }
    const ic = r.results.institutionalCompetition;
    if (ic != null && (ic <= 0 || ic > 5000)) delete r.results.institutionalCompetition;   // 소수점이 빠지거나 0으로 읽힌 값
    if (r.results.lockupRatio === 1) delete r.results.lockupRatio;   // 모든 기관이 확약하는 일은 없다: 표의 합계 줄을 잘못 읽은 값
    const { priceBandLow: lo, priceBandHigh: hi, finalPrice: p } = o;
    if (lo != null && hi != null) {
      if (lo > hi) delete o.priceBandLow;
      else if (p != null && p >= lo / 10 && p <= hi / 10) { o.priceBandLow = lo / 10; o.priceBandHigh = hi / 10; }   // 0이 하나 더 붙은 오타
    }
    // 인수금액: 신고서 표는 수요예측 전 가격이라, 확정 공모금액을 신고서의 인수 비율대로 나눈다
    if (o.syndicate?.length && o.finalPrice && o.amountKrw && o.syndicate.every(m => m.amount)) {
      const t = o.syndicate.reduce((a, m) => a + m.amount!, 0);
      if (Math.abs(t / o.amountKrw - 1) > 0.001) o.syndicate = o.syndicate.map(m => ({ ...m, amount: Math.round(m.amount! / t * o.amountKrw!), ...(m.shares ? { shares: Math.round(m.amount! / t * o.amountKrw! / o.finalPrice!) } : {}) }));
    }
    if (d.demandForecastStart && d.demandForecastEnd && d.demandForecastEnd < d.demandForecastStart) delete d.demandForecastEnd;
    if (d.subscriptionStart && d.subscriptionEnd && d.subscriptionEnd < d.subscriptionStart) delete d.subscriptionEnd;
    if (d.listing && d.registrationFiled && d.registrationFiled > d.listing) delete d.registrationFiled;
    // 심사 결과가 상장보다 늦으면 다른 회사(나중에 같은 이름을 쓴 회사)의 심사다
    if (d.listing && d.reviewResult && d.reviewResult > d.listing) { delete d.preReviewFiled; delete d.reviewResult; r = drop(r, 'reviewOutcome', 'preReview'); }
    return r;
  });
}

/** 실제 공모주식수: 확정 공모금액 ÷ 확정공모가. 아직 없으면 신고서의 주식수 */
export function offeredShares(r: IpoRecord): number | undefined {
  const { amountKrw: a, finalPrice: p, shares } = r.offer;
  return a && p ? Math.round(a / p) : shares;
}

/** 취득 총액 자리에 1주 가격이 적힌 공시는 주식수 × 1주 가격으로 바로잡는다 */
export function cleanHoldings(hs: Holding[]): Holding[] {
  return hs.map(h => (h.amountKrw && h.pricePerShare && h.shares > 1 && h.amountKrw === h.pricePerShare ? { ...h, amountKrw: h.shares * h.pricePerShare } : h));
}
