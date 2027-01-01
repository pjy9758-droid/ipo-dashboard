import type { IpoRecord } from './types';
import { median as medianOf, bandMix, firstDayMix, type FirstDayMix, type BandMix } from './pricing';
import { brokerShort } from './brokers';
import { avgReviewDays, medianInstitutionalCompetition } from './stats';
import { returnOf } from './format';
import { addMonths } from './dates';

export interface YearStats {
  year: number;
  /** 그해 상장(오늘까지), 전체 유형 */
  listed: number; general: number; kospi: number; kosdaq: number; amount: number;
  /** 일반 상장의 상장 트랙별 건수 (트랙을 모르면 unknown) */
  /** 아래는 일반 상장만 */
  band: BandMix; medianInst: number | null; avgLockup: number | null;
  avgFirstDay: number | null; firstDayExcluded: number; avgCurrent: number | null; medFirstDay: number | null; medCurrent: number | null; withCurrent: number; belowOfferNow: number;
  /** 그해 예비심사 청구 */
  filed: number; approved: number; rejected: number; withdrawn: number; avgReviewDays: number | null;
}

const FIRST_YEAR = 2016;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const ret = returnOf;
const nums = (xs: (number | undefined)[]) => xs.filter((x): x is number => x !== undefined);
/** 상장 첫날 가격 범위는 공모가의 60%~400%(2023.6 이전은 더 좁음). 밖이면 이후 분할·병합으로 수정된 값이라 뺀다 */
export const plausibleFirstDay = (x: number) => x >= -0.4 && x <= 3;

/** 2016년부터 올해까지 연도별 상장·수요예측·상장 후 성과·예비심사 통계. 최신 연도가 먼저 */
/** 통계에 세는 상장 유형: 일반 상장과 스팩합병 상장 */
export const COUNTED: IpoRecord['listingType'][] = ['general', 'spac_merger'];
/** 화면에서 유형을 고를 때의 처음 값: 전체 (사용자 요청) */
export const ALL_TYPES: IpoRecord['listingType'][] = ['general', 'spac_merger', 'spac', 'reit', 'transfer', 'relisting'];

/** 그해 예비심사를 청구한 회사를 주관 증권사별로. 공동주관은 증권사마다 한 건씩. 결과를 세는 기준은 연도 표와 같다 */
export function reviewByBroker(records: IpoRecord[], year: number, today: string) {
  const by = new Map<string, IpoRecord[]>();
  for (const r of records) if (r.dates.preReviewFiled?.startsWith(String(year)) && r.dates.preReviewFiled <= today) for (const b of new Set((r.preReview?.sponsors ?? []).map(brokerShort))) by.set(b, [...(by.get(b) ?? []), r]);
  return [...by].map(([broker, rs]) => {
    const decided = rs.filter(r => r.dates.reviewResult && r.dates.reviewResult <= today), n = (o: string) => decided.filter(r => r.reviewOutcome === o).length;
    return { broker, filed: rs.length, approved: n('approved'), rejected: n('rejected'), withdrawn: n('withdrawn'), avgReviewDays: avgReviewDays(decided) };
  }).sort((a, b) => b.filed - a.filed || b.approved - a.approved || a.broker.localeCompare(b.broker, 'ko'));
}

export function yearlyStats(records: IpoRecord[], today: string, types: IpoRecord['listingType'][] = COUNTED): YearStats[] {
  const out: YearStats[] = [];
  for (let year = Number(today.slice(0, 4)); year >= FIRST_YEAR; year--) {
    const y = String(year);
    // 상장 건수는 일반 상장과 스팩합병 상장 (스팩·리츠·이전상장 제외). 수요예측·수익률은 일반 상장만
    const listed = records.filter(r => types.includes(r.listingType) && r.dates.listing?.startsWith(y) && r.dates.listing <= today);
    const gen = listed.filter(r => r.listingType === 'general');
    const cur = nums(gen.map(r => ret(r, r.prices.latest)));
    const fdAll = nums(gen.map(r => ret(r, r.prices.firstDayClose)));
    const fd = fdAll.filter(plausibleFirstDay);
    // 예비심사: 그해 today까지 청구, 결과도 today까지 난 것만 (같은 시점 비교에서 나중 결과가 섞이지 않게)
    const pre = records.filter(r => r.dates.preReviewFiled?.startsWith(y) && r.dates.preReviewFiled <= today);
    const decided = pre.filter(r => r.dates.reviewResult && r.dates.reviewResult <= today);
    const outcome = (o: string) => decided.filter(r => r.reviewOutcome === o).length;
    out.push({
      year, listed: listed.length, general: gen.length,
      kospi: listed.filter(r => r.market === 'KOSPI').length, kosdaq: listed.filter(r => r.market === 'KOSDAQ').length,
      amount: nums(listed.map(r => r.offer.amountKrw)).reduce((a, b) => a + b, 0),
      band: bandMix(gen), medianInst: medianInstitutionalCompetition(gen),
      avgLockup: mean(nums(gen.map(r => r.results.lockupRatio))),
      avgFirstDay: mean(fd), firstDayExcluded: fdAll.length - fd.length,
      medFirstDay: medianOf(fd), medCurrent: medianOf(cur), avgCurrent: mean(cur), withCurrent: cur.length, belowOfferNow: cur.filter(x => x < 0).length,
      filed: pre.length, approved: outcome('approved'), rejected: outcome('rejected'), withdrawn: outcome('withdrawn'),
      avgReviewDays: avgReviewDays(decided),
    });
  }
  return out;
}

export type PeriodUnit = 'year' | 'quarter' | 'month';
export interface PeriodPricing { key: string; label: string; general: number; records: IpoRecord[]; band: BandMix; firstDay: FirstDayMix; medianInst: number | null; medianRetail: number | null; avgLockup: number | null; avgFirstDay: number | null }

/** 수요예측 성과(일반 상장, 오늘까지 상장한 회사)를 연도별, 또는 한 해의 분기별·월별로 */
export function pricingByPeriod(records: IpoRecord[], today: string, unit: PeriodUnit, year = Number(today.slice(0, 4))): PeriodPricing[] {
  const gen = records.filter(r => r.listingType === 'general' && r.dates.listing && r.dates.listing <= today);
  const row = (key: string, label: string, rs: IpoRecord[]): PeriodPricing => ({
    key, label, general: rs.length, records: [...rs].sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!, 'ko')), band: bandMix(rs), firstDay: firstDayMix(rs), medianInst: medianInstitutionalCompetition(rs), medianRetail: medianOf(nums(rs.map(r => r.results.retailCompetition))),
    avgLockup: mean(nums(rs.map(r => r.results.lockupRatio))),
    avgFirstDay: mean(nums(rs.map(r => ret(r, r.prices.firstDayClose))).filter(plausibleFirstDay)),
  });
  if (unit === 'year') {
    const out: PeriodPricing[] = [];
    for (let y = Number(today.slice(0, 4)); y >= FIRST_YEAR; y--) out.push(row(String(y), String(y), gen.filter(r => r.dates.listing!.startsWith(String(y)))));
    return out;
  }
  const inYear = gen.filter(r => r.dates.listing!.startsWith(String(year)));
  const lastMonth = String(year) === today.slice(0, 4) ? Number(today.slice(5, 7)) : 12;
  const month = (r: IpoRecord) => Number(r.dates.listing!.slice(5, 7));
  if (unit === 'quarter')
    return [1, 2, 3, 4].filter(q => (q - 1) * 3 + 1 <= lastMonth)
      .map(q => row(`${year}Q${q}`, `${q}분기`, inYear.filter(r => Math.ceil(month(r) / 3) === q)));
  return Array.from({ length: lastMonth }, (_, i) => i + 1)
    .map(m => row(`${year}-${String(m).padStart(2, '0')}`, `${m}월`, inYear.filter(r => month(r) === m)));
}

/** 한 해를 월-일(MM-DD)까지만 센 통계. 같은 시점 비교용 */
export function yearAsOf(records: IpoRecord[], year: number, mmdd: string, types = COUNTED): YearStats | undefined {
  return yearlyStats(records, `${year}-${mmdd}`, types)[0];
}

/** 월별 누적 상장 건수 (일반 상장과 스팩합병 상장). mmdd를 주면 그 달 뒤는 null */
export function cumulativeListings(records: IpoRecord[], year: number, mmdd?: string, types = COUNTED): (number | null)[] {
  const cut = mmdd ? `${year}-${mmdd}` : `${year}-12-31`;
  const ds = records.filter(r => types.includes(r.listingType)).map(r => r.dates.listing).filter((d): d is string => !!d && d.startsWith(String(year)) && d <= cut);
  const lastMonth = Number(cut.slice(5, 7));
  return Array.from({ length: 12 }, (_, i) => (i + 1 > lastMonth ? null : ds.filter(d => Number(d.slice(5, 7)) <= i + 1).length));
}

export type Horizon = 'month1' | 'month3' | 'month6' | 'year1';
export const HORIZONS: { key: Horizon | LongKey; label: string; months: number }[] = [
  { key: 'month1', label: '1개월', months: 1 }, { key: 'month3', label: '3개월', months: 3 },
  { key: 'month6', label: '6개월', months: 6 }, { key: 'year1', label: '1년', months: 12 },
  { key: 'year2', label: '2년', months: 24 }, { key: 'year3', label: '3년', months: 36 },
];
export type LongKey = 'year2' | 'year3';
export type LongPoint = { date: string; close: number; shares: number } | { missing: true };
/** now·close: 최근 거래일의 상장주식수와 종가. traded: 마지막으로 거래된 날. first: 상장 첫날 종가. 모두 거래소 공식 값 */
export interface LongPrices { latest?: string; now: Record<string, number>; close?: Record<string, number>; traded?: Record<string, string>; first?: Record<string, number>; byId: Record<string, { year2?: LongPoint; year3?: LongPoint }> }

/**
 * KRX 종가(수정 전)로 본 확정공모가 대비 수익률. 분할·무상증자가 있으면(수정 공모가 ≠ 확정공모가)
 * 그날 상장주식수가 지금 주식수에 가까우면 이미 분할된 뒤로 보고 수정 공모가와, 아니면 확정공모가와 비교한다
 */
export function longReturn(r: IpoRecord, p: LongPoint | undefined, nowShares: number | undefined): number | undefined {
  const fin = r.offer.finalPrice, adj = r.prices.adjOfferPrice;
  if (!p || 'missing' in p || !fin) return undefined;
  if (!adj || Math.abs(fin / adj - 1) < 0.01) return p.close / fin - 1;
  if (!nowShares || !p.shares) return undefined;
  const rr = Math.log(nowShares / p.shares), f = Math.log(fin / adj);
  // 주식수가 '이미 분할 뒤'(rr≈0)나 '분할 전'(rr≈f) 어느 쪽과도 15% 넘게 다르면 유상증자 등이 섞인 것: 추측하지 않는다
  const near = (x: number) => Math.abs(x) < Math.log(1.25);
  if (near(rr)) return p.close / adj - 1;
  if (near(rr - f)) return p.close / fin - 1;
  return undefined;
}
export interface HorizonRow { year: number; cells: { key: Horizon | LongKey; avg: number | null; med: number | null; n: number; below: number }[] }

/** 상장 연도별, 상장 후 1·3·6개월·1년 뒤 주가의 확정공모가(수정 공모가) 대비 평균 수익률. 일반 상장만, 그 기간이 지난 회사만 */
export function horizonReturns(records: IpoRecord[], today: string, long?: LongPrices): HorizonRow[] {
  const gen = records.filter(r => r.listingType === 'general' && r.dates.listing && r.dates.listing <= today);
  const years = [...new Set(gen.map(r => Number(r.dates.listing!.slice(0, 4))))].sort((a, b) => b - a);
  return years.map(year => {
    const inYear = gen.filter(r => r.dates.listing!.startsWith(String(year)));
    return { year, cells: HORIZONS.map(({ key, months }) => {
      const xs = inYear.filter(r => addMonths(r.dates.listing!, months) <= today)
        .map(r => (key === 'year2' || key === 'year3' ? longReturn(r, long?.byId[r.id]?.[key], long?.now[r.id]) : returnOf(r, r.prices[key]))).filter((x): x is number => x != null && Number.isFinite(x));
      return { key, avg: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null, med: medianOf(xs), n: xs.length, below: xs.filter(x => x < 0).length };
    }) };
  });
}
