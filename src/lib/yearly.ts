import type { IpoRecord, ListingTrack } from './types';
import { bandMix, type BandMix } from './pricing';
import { avgReviewDays, medianInstitutionalCompetition } from './stats';
import { returnOf } from './format';

export interface YearStats {
  year: number;
  /** 그해 상장(오늘까지), 전체 유형 */
  listed: number; general: number; kospi: number; kosdaq: number; amount: number;
  /** 일반 상장의 상장 트랙별 건수 (트랙을 모르면 unknown) */
  trackMix: Record<ListingTrack | 'unknown', number>;
  /** 아래는 일반 상장만 */
  band: BandMix; medianInst: number | null; avgLockup: number | null;
  avgFirstDay: number | null; firstDayExcluded: number; avgCurrent: number | null; withCurrent: number; belowOfferNow: number;
  /** 그해 예비심사 청구 */
  filed: number; approved: number; rejected: number; withdrawn: number; avgReviewDays: number | null;
}

const FIRST_YEAR = 2016;
export const TRACK_ORDER: ListingTrack[] = ['general', 'tech', 'growth', 'unprofitable', 'bizmodel'];
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const ret = returnOf;
const nums = (xs: (number | undefined)[]) => xs.filter((x): x is number => x !== undefined);
/** 상장 첫날 가격 범위는 공모가의 60%~400%(2023.6 이전은 더 좁음). 밖이면 이후 분할·병합으로 수정된 값이라 뺀다 */
export const plausibleFirstDay = (x: number) => x >= -0.4 && x <= 3;

/** 2016년부터 올해까지 연도별 상장·수요예측·상장 후 성과·예비심사 통계. 최신 연도가 먼저 */
export function yearlyStats(records: IpoRecord[], today: string): YearStats[] {
  const out: YearStats[] = [];
  for (let year = Number(today.slice(0, 4)); year >= FIRST_YEAR; year--) {
    const y = String(year);
    const listed = records.filter(r => r.dates.listing?.startsWith(y) && r.dates.listing <= today);
    const gen = listed.filter(r => r.listingType === 'general');
    const cur = nums(gen.map(r => ret(r, r.prices.latest)));
    const fdAll = nums(gen.map(r => ret(r, r.prices.firstDayClose)));
    const fd = fdAll.filter(plausibleFirstDay);
    const pre = records.filter(r => r.dates.preReviewFiled?.startsWith(y));
    const outcome = (o: string) => pre.filter(r => r.reviewOutcome === o).length;
    out.push({
      year, listed: listed.length, general: gen.length,
      trackMix: Object.fromEntries([...TRACK_ORDER, 'unknown'].map(t => [t, gen.filter(r => (r.track ?? 'unknown') === t).length])) as YearStats['trackMix'],
      kospi: listed.filter(r => r.market === 'KOSPI').length, kosdaq: listed.filter(r => r.market === 'KOSDAQ').length,
      amount: nums(listed.map(r => r.offer.amountKrw)).reduce((a, b) => a + b, 0),
      band: bandMix(gen), medianInst: medianInstitutionalCompetition(gen),
      avgLockup: mean(nums(gen.map(r => r.results.lockupRatio))),
      avgFirstDay: mean(fd), firstDayExcluded: fdAll.length - fd.length,
      avgCurrent: mean(cur), withCurrent: cur.length, belowOfferNow: cur.filter(x => x < 0).length,
      filed: pre.length, approved: outcome('approved'), rejected: outcome('rejected'), withdrawn: outcome('withdrawn'),
      avgReviewDays: avgReviewDays(pre),
    });
  }
  return out;
}

export interface TrackStats { track: ListingTrack; n: number; avgFirstDay: number | null; avgCurrent: number | null; belowOfferFirstDay: number; medianInst: number | null }


/** 2016년 이후 일반 상장(오늘까지)의 상장 트랙별 성과. 트랙을 모르는 회사는 뺀다 */
export function trackStats(records: IpoRecord[], today: string): TrackStats[] {
  const gen = records.filter(r => r.listingType === 'general' && r.track && r.dates.listing && r.dates.listing >= `${FIRST_YEAR}` && r.dates.listing <= today);
  return TRACK_ORDER.map(track => {
    const rs = gen.filter(r => r.track === track);
    const fd = nums(rs.map(r => ret(r, r.prices.firstDayClose))).filter(plausibleFirstDay);
    return { track, n: rs.length, avgFirstDay: mean(fd), avgCurrent: mean(nums(rs.map(r => ret(r, r.prices.latest)))),
      belowOfferFirstDay: fd.filter(x => x < 0).length, medianInst: medianInstitutionalCompetition(rs) };
  }).filter(t => t.n > 0);
}
