import type { CorpFill } from './sources/corp-fill';
import { applyBandFill, type BandFill } from './sources/band-fill';
import type { IpoRecord } from '../src/lib/types';
import { daysBetween } from '../src/lib/dates';
import { anchorDate } from '../src/lib/stats';
import { normalizeName, spacKey, classifyListingType, makeRecordId, nameKey } from './normalize';
import type { KindPreReview, KindOffering, KindPriceResult, DartOffering, DartDemandResult, KindFinancials } from './sources/types';

export interface MergeInput {
  preReviews: KindPreReview[]; offerings: KindOffering[]; dart: DartOffering[];
  prices: KindPriceResult[]; results: DartDemandResult[];
  /** 예비심사 상세 URL → 실적 */
  financials?: Record<string, KindFinancials>;
}
export interface Unmatched { source: string; name: string; date: string }

/** KIND 상세에서 실적에 해당하는 칸. 나머지는 기업 개요 */
const FIN_KEYS = new Set(['industry', 'revenue', 'pretaxIncome', 'netIncome', 'equity']);

const MAX_GAP_DAYS = 730; // 청구 후 2년 이내

function blank(name: string, typeHint?: string): IpoRecord {
  return { id: '', name, market: 'KOSDAQ', listingType: classifyListingType(name, typeHint),
    dates: {}, offer: { underwriters: [] }, results: {}, prices: {}, links: {} };
}

/** 같은 이름의 기록 중 anchor ≤ date 이고 2년 이내인 가장 최근 기록 */
function findRecord(byName: Map<string, IpoRecord[]>, name: string, date: string): IpoRecord | undefined {
  let best: IpoRecord | undefined;
  for (const r of byName.get(normalizeName(name)) ?? []) {
    const a = anchorDate(r);
    if (!a || a > date || daysBetween(a, date) > MAX_GAP_DAYS) continue;
    if (!best || a > anchorDate(best)!) best = r;
  }
  return best;
}

export function mergeSources(input: MergeInput, corpFill: CorpFill = {}, bandFill: BandFill = {}): { records: IpoRecord[]; unmatched: Unmatched[]; moves: Record<string, string> } {
  const records: IpoRecord[] = [];
  const byName = new Map<string, IpoRecord[]>();
  const add = (r: IpoRecord) => {
    records.push(r);
    const k = normalizeName(r.name);
    byName.set(k, [...(byName.get(k) ?? []), r]);
  };
  const unmatched: Unmatched[] = [];

  for (const p of [...input.preReviews].sort((a, b) => a.preReviewFiled.localeCompare(b.preReviewFiled))) {
    const r = blank(p.name, p.typeHint);
    r.market = p.market;
    r.dates.preReviewFiled = p.preReviewFiled;
    r.dates.reviewResult = p.reviewResult;
    r.reviewOutcome = p.outcome;
    r.offer.underwriters = p.underwriters;
    r.links.kind = p.kindUrl;
    r.preReview = { sponsors: p.underwriters, result: p.resultRaw, type: p.typeHint };
    const fin = p.kindUrl ? input.financials?.[p.kindUrl] : undefined;
    if (fin) {
      const pick = (keep: (k: string) => boolean) => Object.fromEntries(Object.entries(fin).filter(([k]) => keep(k)));
      const f = pick(k => FIN_KEYS.has(k)), pr = pick(k => !FIN_KEYS.has(k));
      if (Object.keys(f).length) r.financials = f;
      if (Object.keys(pr).length) r.profile = pr;
    }
    add(r);
  }

  for (const o of [...input.offerings].sort((a, b) => a.registrationFiled.localeCompare(b.registrationFiled))) {
    let r = findRecord(byName, o.name, o.registrationFiled);
    if (!r || r.dates.registrationFiled) {
      r = blank(o.name);
      if (o.market) r.market = o.market;
      add(r);
    }
    Object.assign(r.dates, {
      registrationFiled: o.registrationFiled,
      demandForecastStart: o.demandForecastStart, demandForecastEnd: o.demandForecastEnd,
      subscriptionStart: o.subscriptionStart, subscriptionEnd: o.subscriptionEnd, listing: o.listing,
    });
    if (o.finalPrice !== undefined) r.offer.finalPrice = o.finalPrice;
    if (o.amountKrw !== undefined) r.offer.amountKrw = o.amountKrw;
    if (o.underwriters.length) r.offer.underwriters = o.underwriters;
  }

  const listed = new Map<string, string[]>();
  for (const p of input.prices) { const k = normalizeName(p.name); listed.set(k, [...(listed.get(k) ?? []), p.listing]); }
  for (const raw of input.dart) {
    const r = findRecord(byName, raw.name, raw.registrationFiled);
    if (!r) { unmatched.push({ source: 'dart', name: raw.name, date: raw.registrationFiled }); continue; }
    const d = ownOffering(raw, listed.get(normalizeName(raw.name)) ?? []);
    r.corpCode = d.corpCode;
    r.offer.priceBandLow = d.priceBandLow ?? r.offer.priceBandLow;
    r.offer.priceBandHigh = d.priceBandHigh ?? r.offer.priceBandHigh;
    r.offer.shares = d.shares ?? r.offer.shares;
    if (!r.offer.underwriters.length) r.offer.underwriters = d.underwriters;
    const set = <T extends object>(o: T, k: keyof T, v: unknown) => { if (v !== undefined) (o as Record<keyof T, unknown>)[k] = v; };
    set(r.offer, 'faceValue', d.faceValue); set(r.offer, 'secondaryShares', d.secondaryShares); set(r.offer, 'syndicate', d.syndicate);
    set(r.offer, 'allotment', d.allotment); set(r.offer, 'depositRate', d.depositRate); set(r.offer, 'valuation', saneValuation(d.valuation, r.offer.priceBandHigh));
    // 정정신고서로 청약일이 바뀌었는데 KIND에 옛 일정이 남아 있으면 DART 일정을 쓰고 옛 상장일은 지운다
    if (d.subscriptionStart && r.dates.subscriptionStart && d.subscriptionStart !== r.dates.subscriptionStart && !d.withdrawn) {
      Object.assign(r.dates, { subscriptionStart: d.subscriptionStart, subscriptionEnd: d.subscriptionEnd });
      if (d.demandForecastStart) Object.assign(r.dates, { demandForecastStart: d.demandForecastStart, demandForecastEnd: d.demandForecastEnd });
      delete r.dates.listing;
    }
    else if (d.subscriptionStart && !r.dates.subscriptionStart && !d.withdrawn) Object.assign(r.dates, { subscriptionStart: d.subscriptionStart, subscriptionEnd: d.subscriptionEnd });
    // KIND가 마지막 정정일을 신고서 제출일로 적은 곳: 수요예측보다 늦으면 DART의 최초 제출일을 쓴다
    if (r.dates.registrationFiled && r.dates.demandForecastStart && r.dates.registrationFiled > r.dates.demandForecastStart && d.registrationFiled <= r.dates.demandForecastStart) r.dates.registrationFiled = d.registrationFiled;
    if (d.postponed && !d.withdrawn) r.postponed = d.postponed;
    set(r.dates, 'payment', d.paymentDate); set(r.dates, 'refund', d.refundDate); set(r.dates, 'allotmentNotice', d.allotmentNoticeDate);
    if (d.statements?.length) r.statements = d.statements;
    if (d.track) r.track = d.track;
    r.links.dart = `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${d.rceptNo}`;
    // 공모 철회: KIND 공모기업 목록에 옛 일정이 남아 있어도 일정은 지운다
    if (d.withdrawn) {
      r.offerWithdrawn = true;
      for (const k of ['demandForecastStart', 'demandForecastEnd', 'subscriptionStart', 'subscriptionEnd', 'listing', 'payment', 'refund', 'allotmentNotice'] as const) delete r.dates[k];
    }
  }

  for (const x of input.results) {
    const r = findRecord(byName, x.name, x.filed);
    if (!r) { unmatched.push({ source: 'dart-result', name: x.name, date: x.filed }); continue; }
    // 상장한 뒤에 나온 수요예측은 다른 공모(유상증자, 구주매출)의 것이다 (삼양패키징: 이듬해 공모의 경쟁률이 들어감). 일반경쟁률은 상장 뒤 정정된 실적보고서에서도 온다
    const late = !!r.dates.listing && x.filed > r.dates.listing;
    if (!late && x.institutionalCompetition !== undefined) r.results.institutionalCompetition = x.institutionalCompetition;
    if (!late && x.lockupRatio !== undefined) r.results.lockupRatio = x.lockupRatio;
    if (x.retailCompetition !== undefined) r.results.retailCompetition = x.retailCompetition;
    if (!late && x.bids) r.results.bids = x.bids;
    if (x.finalPrice !== undefined && r.offer.finalPrice === undefined) r.offer.finalPrice = x.finalPrice;   // KIND에 아직 없을 때
  }

  // 공모 목록의 상장일은 '예정일'이다. 공모가 대비 주가 목록에 실린 날이 실제 상장일이다
  for (const p of input.prices) {
    const r = findRecord(byName, p.name, p.listing);
    if (!r) { unmatched.push({ source: 'kind-price', name: p.name, date: p.listing }); continue; }
    r.dates.listing = p.listing;
    for (const k of ['firstDayClose', 'adjOfferPrice', 'month1', 'month3', 'month6', 'year1', 'latest', 'latestDate'] as const)
      if (p[k] !== undefined) (r.prices as Record<string, unknown>)[k] = p[k];
  }

  for (const r of records) r.id = makeRecordId(r.corpCode ?? nameKey(r.name), anchorDate(r)!);
  // id를 정한 뒤에 붙인다 (보충한 고유번호로 id가 바뀌지 않게)
  for (const r of records) if (!r.corpCode && corpFill[r.id]) r.corpCode = corpFill[r.id].corpCode;
  // 신고서의 이름이 거래소 이름과 달라 위에서 못 이은 회사(AP위성통신과 AP위성): 고유번호와 제출 시기가 같으면 재무를 붙인다
  for (const r of records) if (r.corpCode && !r.statements && r.dates.registrationFiled) {
    const d = input.dart.find(x => x.corpCode === r.corpCode && x.statements?.length && Math.abs(daysBetween(x.registrationFiled, r.dates.registrationFiled!)) <= 60);
    if (d) r.statements = d.statements;
  }
  const { kept, moves } = joinRenamed(records);
  // KIND 공모기업 목록에 없는 신고서: 제출일과 수요예측일도 신고서에서 (이름 바뀐 회사를 합친 뒤에 본다)
  for (const d of input.dart) {
    if (d.withdrawn) continue;
    const r = kept.find(x => x.corpCode === d.corpCode && x.links.dart?.endsWith(d.rceptNo));
    if (r?.dates.preReviewFiled && !r.dates.registrationFiled) Object.assign(r.dates, { registrationFiled: d.registrationFiled, ...(d.demandForecastStart ? { demandForecastStart: d.demandForecastStart, demandForecastEnd: d.demandForecastEnd } : {}) });
  }
  // 신고서 제출일과 옛 공모가는 여기서야 다 채워지므로, 그 값까지 같아야 알아보는 짝은 한 번 더 본다
  const again = joinRenamed(applyBandFill(kept, bandFill));
  return { records: again.kept, unmatched, moves: { ...moves, ...again.moves } };
}

/** DART 값이 상장 뒤 다른 공모(유상증자)의 것이면 그 값들을 뺀다: 청약일이 신고서 1년 뒤이거나 실제 상장일보다 늦다 */
function ownOffering(d: MergeInput['dart'][number], listings: string[]): MergeInput['dart'][number] {
  const s = d.subscriptionStart;
  if (!s || (daysBetween(d.registrationFiled, s) <= 365 && !listings.some(l => l > d.registrationFiled && l < s))) return d;
  const { shares: _1, faceValue: _2, paymentDate: _3, allotmentNoticeDate: _4, subscriptionStart: _5, subscriptionEnd: _6, syndicate: _7, secondaryShares: _8, ...rest } = d;
  if (rest.priceBandHigh == null) delete rest.priceBandLow;
  return { ...rest, underwriters: [] };
}

/** 고유번호를 못 찾은 새 이름의 공모 기록: 신고서 제출일, 청약일, 상장일, 시장, 주관사가 모두 같으면 같은 공모다 (아이엔지생명과 오렌지라이프) */
const sameOffering = (k: IpoRecord, n: IpoRecord) => !n.corpCode && !!n.dates.listing && !!n.dates.subscriptionStart && k.market === n.market && n.offer.underwriters.length > 0
  && (['registrationFiled', 'subscriptionStart', 'listing'] as const).every(x => k.dates[x] === n.dates[x]) && [...k.offer.underwriters].sort().join() === [...n.offer.underwriters].sort().join();

/** 심사 기록만 있는 옛 이름(고유번호, 청약일 없음)과 공모 기록만 있는 새 이름: 상장일, 시장, 확정공모가, 주관사가 모두 같으면 같은 공모다 (피비파마와 프레스티지바이오파마) */
const reviewOf = (k: IpoRecord, n: IpoRecord) => !k.corpCode && !!n.corpCode && !k.dates.registrationFiled && !k.dates.subscriptionStart && !!n.dates.listing && k.dates.listing === n.dates.listing && k.market === n.market
  && !!n.offer.finalPrice && k.offer.finalPrice === n.offer.finalPrice && n.offer.underwriters.length > 0 && [...k.offer.underwriters].sort().join() === [...n.offer.underwriters].sort().join();

/** 심사 청구 뒤 상호를 바꿔 공모한 회사: 예비심사 기록(옛 이름)과 공모 기록(새 이름)이 DART 고유번호가 같으면 하나로 합친다.
 *  id는 예비심사 기록 것을 쓰고, 이름은 공모 때 이름, 옛 이름은 formerNames에. moves: 없어진 id → 남은 id */
export function joinRenamed(records: IpoRecord[]): { kept: IpoRecord[]; moves: Record<string, string> } {
  const moves: Record<string, string> = {};
  const gone = new Set<IpoRecord>();
  for (const n of records) {
    if (n.dates.preReviewFiled || !n.dates.registrationFiled) continue;
    const spac = spacKey(n.name);
    let best: IpoRecord | undefined;
    for (const k of records) {
      const same = k !== n && spacKey(k.name) === spac && (sameOffering(k, n) || (!spac && reviewOf(k, n)));   // 스팩은 번호까지 같아야 한다
      if (k === n || gone.has(k) || !(same || (n.corpCode && k.corpCode === n.corpCode) || (spac && !k.corpCode && spacKey(k.name) === spac)) || !k.dates.preReviewFiled || (k.dates.registrationFiled && !same)) continue;
      if (k.dates.preReviewFiled > n.dates.registrationFiled || daysBetween(k.dates.preReviewFiled, n.dates.registrationFiled) > MAX_GAP_DAYS) continue;
      if (normalizeName(k.name) === normalizeName(n.name)) continue;
      if (!best || k.dates.preReviewFiled > best.dates.preReviewFiled!) best = k;
    }
    if (!best) continue;
    const k = best;
    // 실제 상장일(주가 목록)과 정정된 청약일(DART)은 이미 맞춰진 쪽에 있으므로 KIND 예정 일정으로 덮지 않는다
    const keepDates = new Set([...(k.prices.firstDayClose !== undefined || k.prices.latest !== undefined ? ['listing'] : []), ...(k.dates.subscriptionStart ? ['subscriptionStart', 'subscriptionEnd'] : [])]);
    for (const [key, v] of Object.entries(n.dates)) if (v !== undefined && !(keepDates.has(key) && (k.dates as Record<string, unknown>)[key])) (k.dates as Record<string, unknown>)[key] = v;
    const keepUw = k.offer.underwriters;
    k.offer = { ...k.offer, ...Object.fromEntries(Object.entries(n.offer).filter(([, v]) => v !== undefined)) };
    if (!n.offer.underwriters.length) k.offer.underwriters = keepUw;
    k.results = { ...k.results, ...n.results };
    k.prices = { ...k.prices, ...n.prices };
    k.links = { ...k.links, ...n.links };
    for (const key of ['statements', 'track', 'postponed', 'offerWithdrawn'] as const) if (n[key] !== undefined) (k as unknown as Record<string, unknown>)[key] = n[key];
    if (n.market) k.market = n.market;
    if (!spac || spacKey(k.name) !== spac) k.formerNames = [...new Set([...(k.formerNames ?? []), k.name])];
    k.corpCode ??= n.corpCode;
    k.name = n.name;
    moves[n.id] = k.id;
    gone.add(n);
  }
  return { kept: records.filter(r => !gone.has(r)), moves };
}

/** 희망공모가 상단이 주당 평가가액의 20%도 안 되면(할인율 80% 초과) 다른 숫자를 잘못 읽은 것으로 보고 주당 평가가액을 버린다 */
function saneValuation(v: DartOffering['valuation'], bandHigh?: number): DartOffering['valuation'] {
  if (!v?.perShare || !bandHigh || bandHigh / v.perShare >= 0.2) return v;
  const { perShare: _drop, ...rest } = v;
  return rest;
}
