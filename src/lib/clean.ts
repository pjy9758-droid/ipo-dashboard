import type { AnnualStatement, IpoRecord } from './types';
import type { Holding } from './holdings';
import { daysBetween } from './dates';

const key = (s: string) => s.normalize('NFKC').replace(/\(주\)|주식회사/g, '').replace(/[\s.·,]/g, '').toLowerCase();
const drop = <T extends object>(o: T, ...ks: (keyof T)[]): T => { const c = { ...o }; for (const k of ks) delete c[k]; return c; };

/** 리츠는 공모를 먼저 하고 거래소 심사를 나중에 받는다. KIND의 심사 기록과 공모 기록이 따로 생겨 한 회사가 두 번 세어지므로 공모 기록에 합친다 */
function joinReits(records: IpoRecord[]): IpoRecord[] {
  const reviews = records.filter(r => r.listingType === 'reit' && r.dates.preReviewFiled && !r.dates.registrationFiled && r.offer.finalPrice == null);
  const gone = new Set<string>(), joined = new Map<string, IpoRecord>();
  for (const v of reviews) {
    const o = records.find(r => r !== v && r.listingType === 'reit' && key(r.name) === key(v.name) && r.dates.registrationFiled && !r.dates.preReviewFiled && r.dates.registrationFiled <= v.dates.preReviewFiled! && daysBetween(r.dates.registrationFiled, v.dates.preReviewFiled!) <= 365);
    if (!o) continue;
    gone.add(v.id);
    const has = <T extends object>(x: T) => Object.fromEntries(Object.entries(x).filter(([, y]) => y != null)) as T;
    joined.set(o.id, { ...v, ...has(o), dates: { ...v.dates, ...has(o.dates) }, links: { ...v.links, ...o.links }, prices: { ...v.prices, ...o.prices }, results: { ...v.results, ...o.results } });
  }
  return gone.size ? records.filter(r => !gone.has(r.id)).map(r => joined.get(r.id) ?? r) : records;
}

/** 거래소 원자료로 확인한 수정 공모가 (KIND 주가는 무상증자를 반영했는데 공모가는 그대로인 곳). 큐리오시스 첫날 종가: KRX 88,000원, KIND 44,017원. 신영스팩6호: KRX 2,005원, KIND 1,834원 */
const ADJUSTED: Record<string, number> = { '큐리오시스|2025-11-13': Math.round(22000 * 44017 / 88000), '신영스팩6호|2020-02-12': Math.round(2000 * 1834 / 2005) };

/** KIND는 '신규상장'으로 적지만 공모 없이 상장한 회사. 우리금융지주: 우리은행의 포괄적 주식이전으로 세운 지주회사라 공모가가 없다 */
const NO_OFFERING = new Set(['ne004285d-20190114']);

/** 화면에 쓰는 회사 이름: 앞뒤의 (주), ㈜, 주식회사를 뗀다 */
const bareName = (n: string): string => n.replace(/^\s*(?:\(주\)|㈜|주식회사)\s*|\s*(?:\(주\)|㈜|주식회사)\s*$/g, '') || n;

/** 요약 재무제표의 한 해(백만원): 단위를 잘못 읽었거나 여러 칸이 붙은 값이면 자산이 부채와 자본의 합과 다르거나 크기가 터무니없다 */
const saneStatement = (s: AnnualStatement): boolean => {
  const { assets: a, liabilities: l, equity: e } = s;
  return a != null && l != null && e != null && a >= 300 && Math.abs(a - l - e) <= Math.max(3, a * .01) && [s.revenue, s.operatingIncome, s.netIncome, s.capital, s.currentAssets, s.currentLiabilities].every(v => v == null || Math.abs(v) <= a * 50);
};

/** 출처 원문의 오타와 잘못 붙은 값을 화면·통계에 쓰기 전에 바로잡는다. 확실한 것만 고치고, 믿을 수 없는 값은 비운다 */
export function cleanRecords(records: IpoRecord[], corps: { name: string; listed: string }[] = []): IpoRecord[] {
  const listed = new Map(corps.map(c => [key(c.name), c.listed]));
  return joinReits(records).map(src => {
    let r = { ...src, name: bareName(src.name), dates: { ...src.dates }, offer: { ...src.offer }, results: { ...src.results } };
    const o = r.offer, d = r.dates;
    // KIND는 합병한 스팩의 상장 기록도 지금 회사 이름으로 준다. 공모가 2,000원에 희망가 상단이 없으면 스팩이다
    if ((r.listingType === 'general' || r.listingType === 'transfer') && o.finalPrice === 2000 && o.priceBandHigh == null) r = { ...drop(r, 'track'), listingType: 'spac' };
    if (NO_OFFERING.has(r.id)) r = { ...drop(r, 'track'), listingType: 'relisting' };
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
    if (r.results.bids && !Object.values(r.results.bids).some(Boolean)) delete r.results.bids;
    if (r.statements) { const ok = r.statements.filter(saneStatement); if (ok.length < r.statements.length) { r = { ...r, statements: ok }; if (!ok.length) delete r.statements; } }
    if (r.results.lockupRatio === 1) delete r.results.lockupRatio;   // 모든 기관이 확약하는 일은 없다: 표의 합계 줄을 잘못 읽은 값
    const { priceBandLow: lo, priceBandHigh: hi, finalPrice: p } = o;
    if (lo != null && hi != null) {
      if (lo > hi && p === lo / 10) o.priceBandLow = lo / 10;   // 하단에만 0이 하나 더 붙은 오타
      else if (lo > hi) delete o.priceBandLow;
      else if (p != null && p >= lo / 10 && p <= hi / 10) { o.priceBandLow = lo / 10; o.priceBandHigh = hi / 10; }   // 0이 하나 더 붙은 오타
    }
    // 공모금액이 천원 단위로 적혔거나(1억 미만) 상장까지 했는데 비어 있으면 주식수 × 공모가
    if (p != null && o.shares && (o.amountKrw == null ? !!d.listing : o.amountKrw < 1e8)) o.amountKrw = o.shares * p;
    if (ADJUSTED[`${r.name}|${d.listing}`] && r.prices.adjOfferPrice == null) r = { ...r, prices: { ...r.prices, adjOfferPrice: ADJUSTED[`${r.name}|${d.listing}`] } };
    // 인수단 한 곳의 금액만 단가가 다르면(원문 오타) 금액 대신 인수 주식수로 나눈다
    if (o.syndicate && o.syndicate.length > 1 && o.syndicate.every(m => m.amount && m.shares)) {
      const u = o.syndicate.map(m => m.amount! / m.shares!), lo = Math.min(...u);
      if (Math.max(...u) > lo * 5) o.syndicate = o.syndicate.map(m => ({ ...m, amount: m.shares! * lo }));
    }
    // 인수금액: 신고서 표는 수요예측 전 가격이라, 확정 공모금액을 신고서의 인수 비율대로 나눈다
    if (o.syndicate?.length && o.finalPrice && o.amountKrw && o.syndicate.every(m => m.amount)) {
      const t = o.syndicate.reduce((a, m) => a + m.amount!, 0);
      if (Math.abs(t / o.amountKrw - 1) > 0.001) o.syndicate = o.syndicate.map(m => ({ ...m, amount: Math.round(m.amount! / t * o.amountKrw!), ...(m.shares ? { shares: Math.round(m.amount! / t * o.amountKrw! / o.finalPrice!) } : {}) }));
    }
    // 원문의 연도 오타: 청약보다 1년 넘게 앞선 수요예측일이 청약한 해로 고치면 청약 앞 45일 안에 들 때
    if (d.demandForecastStart && d.subscriptionStart && daysBetween(d.demandForecastStart, d.subscriptionStart) > 300) {
      const y = d.subscriptionStart.slice(0, 4), a = y + d.demandForecastStart.slice(4), g = daysBetween(a, d.subscriptionStart);
      if (g >= 0 && g <= 45) { d.demandForecastStart = a; if (d.demandForecastEnd) d.demandForecastEnd = y + d.demandForecastEnd.slice(4); }
    }
    if (d.demandForecastStart && d.demandForecastEnd && d.demandForecastEnd < d.demandForecastStart) delete d.demandForecastEnd;
    if (d.registrationFiled && d.demandForecastStart && d.registrationFiled > d.demandForecastStart) delete d.registrationFiled;   // 정정 신고서를 낸 날이다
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
