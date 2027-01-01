import type { IpoRecord } from './types';
import { openYear } from './dates';
import { leadBrokers } from './brokers';
import { dayOneFloat, type DayOneFloat, type FloatEntry } from './float';
import { approvalOf, currentStage } from './stage';

/**
 * 페이지에 실어 보내는 회사 기록을 그 화면이 읽는 항목만 남겨 줄인다 (모든 기록을 그대로 보내면 메인이 3MB, 통계가 6MB였다).
 * 화면이 달라지지 않는지는 tests/pages/page-records.test.tsx가 실제 자료로 맞대어 본다
 */
const pick = <T extends object, K extends keyof T>(o: T, ks: readonly K[]): Pick<T, K> => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]])) as Pick<T, K>;

const HEAD = ['id', 'market', 'listingType', 'reviewOutcome', 'offerWithdrawn'] as const;
const PRICED = ['finalPrice', 'priceBandLow', 'priceBandHigh', 'amountKrw'] as const;
const slim = (r: IpoRecord, x: Partial<IpoRecord>): IpoRecord => ({ name: '', dates: pick(r.dates, ['listing', 'preReviewFiled', 'reviewResult']), offer: { underwriters: [] }, results: {}, prices: {}, ...pick(r, HEAD), ...x }) as IpoRecord;

/** 회사 목록의 줄(CompanyRows)이 읽는 것 */
const detail = (r: IpoRecord): IpoRecord => {
  const { links: _l, corpCode: _c, stockCode: _s, profile, ...rest } = r as IpoRecord & { corpCode?: string; stockCode?: string };
  return { ...rest, links: undefined, ...(profile ? { profile: pick(profile, ['largestHolder', 'largestHolderPct', 'mainProducts', 'listingShares', 'offerShares']) } : {}) } as unknown as IpoRecord;
};
/** 통계에서 기간을 눌러 펼친 회사 목록: 그해 상장한 일반 기업과 첫날 유통물량 */
export function listedDetail(records: IpoRecord[], float: Record<string, FloatEntry>, year: string, today: string): { records: IpoRecord[]; floats: Record<string, DayOneFloat> } {
  const rs = records.filter(r => r.listingType === 'general' && r.dates.listing?.startsWith(year) && r.dates.listing <= today);
  return { records: rs.map(detail), floats: Object.fromEntries(rs.filter(r => float[r.id]).map(r => [r.id, dayOneFloat(float[r.id], r.dates.listing)])) };
}

/** 메인: 진행 중이거나 올해 움직인 회사는 자세히, 작년부터 상장한 회사는 성적만(온도계·분기 성적), 그 앞 3년은 월별 그래프에 셀 날짜만 */
export function homeRecords(records: IpoRecord[], today: string): IpoRecord[] {
  const y = +today.slice(0, 4), jan = (n: number) => `${y - n}-01-01`, from = `${openYear(today)}-01-01`;   // 3월까지는 작년 상장과 심사 결과도 목록에 이어 보인다
  // 시장 하나만 골라도 '최근 10곳'(상장 성적, 온도계)이 차게, 시장마다 최근 상장한 일반 기업 10곳은 오래됐어도 성적을 보낸다
  const done = records.filter(r => r.listingType === 'general' && r.dates.listing && r.dates.listing <= today).sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!, 'ko'));
  const keep = new Set([...new Set(done.map(r => r.market))].flatMap(m => { const xs = done.filter(r => r.market === m); return [...xs.slice(0, 10), ...xs.filter(r => r.results.institutionalCompetition != null).slice(0, 10)].map(r => r.id); }));
  const m11 = +today.slice(5, 7) - 11, year12 = m11 > 0 ? `${y}-${String(m11).padStart(2, '0')}-01` : `${y - 1}-${String(m11 + 12).padStart(2, '0')}-01`;   // 월별 그래프의 첫 달: 막대를 누르면 회사가 나온다
  return records.flatMap(r => {
    const d = r.dates, st = currentStage(r, today);
    const open = !['listed', 'rejected', 'withdrawn'].includes(st) && !(st === 'approved' && !approvalOf(r, today));
    if (open || [d.preReviewFiled, r.reviewOutcome === 'approved' ? d.reviewResult : undefined].some(x => x && x >= year12) || [d.preReviewFiled, d.registrationFiled].some(x => x && x >= jan(0)) || [d.listing, d.reviewResult].some(x => x && x >= from)) {
      return [detail(r)];
    }
    if (d.listing && d.listing >= jan(1) || keep.has(r.id)) return [slim(r, { name: r.name, offer: { ...pick(r.offer, PRICED), underwriters: [] }, results: pick(r.results, ['institutionalCompetition', 'retailCompetition', 'lockupRatio']), prices: pick(r.prices, ['firstDayClose', 'adjOfferPrice', 'latest', 'latestDate']) })];
    return [d.preReviewFiled, d.reviewResult].some(x => x && x >= jan(4)) ? [slim(r, {})] : [];
  });
}

/** 통계: 탭마다 읽는 항목만. 회사 이름은 목록이 나오는 탭에만 */
export function statsRecords(records: IpoRecord[], view: 'overview' | 'pricing' | 'after' | 'review' | 'sectors'): IpoRecord[] {
  const lists = (r: IpoRecord) => view === 'pricing' && r.listingType === 'general';   // 수요예측 탭: 펼친 목록에 이름, 트랙, 대표주관을 쓴다
  // 예비심사 탭: 연도를 누르면 증권사별로 펼치므로 주관사만 더 보낸다
  const spon = (r: IpoRecord) => view === 'review' && r.preReview ? { preReview: { sponsors: r.preReview.sponsors } as IpoRecord['preReview'] } : {};
  return records.map(r => !r.dates.listing ? slim(r, spon(r)) : slim(r, {
    ...spon(r),
    ...(view === 'after' || view === 'sectors' || lists(r) ? { name: r.name } : {}), ...(lists(r) ? { track: r.track } : {}),
    offer: { ...pick(r.offer, PRICED), ...(view === 'after' ? pick(r.offer, ['syndicate', 'valuation']) : {}), underwriters: view === 'after' ? r.offer.underwriters : lists(r) ? leadBrokers(r) : [] },
    results: pick(r.results, view === 'pricing' ? ['institutionalCompetition', 'lockupRatio', 'retailCompetition'] : ['institutionalCompetition', 'lockupRatio']),
    prices: pick(r.prices, ['firstDayClose', 'adjOfferPrice', 'month1', 'month3', 'month6', 'year1', 'latest', 'latestDate']),
  }));
}

/** 회사별 딸린 자료(테마 등)도 보내는 회사 것만 */
export function pickIds<T>(by: Record<string, T>, rs: IpoRecord[]): Record<string, T> {
  return Object.fromEntries(rs.filter(r => by[r.id] !== undefined && r.name).map(r => [r.id, by[r.id]]));
}
