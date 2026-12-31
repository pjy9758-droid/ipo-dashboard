import type { AnnualStatement, Disclosure, IpoRecord, NewsItem, PressRelease } from './types';
import type { Cell, Col, Sheet } from './xlsx';
import { MARKET_LABEL, STAGE_LABEL, TYPE_LABEL, appliedDiscount, bandPosition, canonModel, offerBase, returnOf, trackLabel } from './format';
import { currentStage } from './stage';
import { leadBrokers } from './brokers';
import { offerMarketCap, currentMarketCap } from './market-cap';
import { REVIEW_KIND_LABEL, type ReviewRow } from './listings';
import { CAL_KINDS, type CalEvent } from './calendar';
import type { QueueRow, Benchmark } from './queue';
import type { OverhangRow } from './overhang';
import type { WeeklyReport } from './weekly';
import { classifyDisclosure, type DisclosureRow } from './disclosures';
import { ALL_TYPES, HORIZONS, pricingByPeriod, type HorizonRow, type LongPrices, type YearStats } from './yearly';
import type { BenchRow } from './benchmark';
import { FACTORS, METRICS, performanceBy } from './performance';
import { sectorStats, themeStats } from './sector';
import type { PolicyIssue } from './policy-issues';
import { floatRows, type FloatEntry } from './float';

/** 실무 화면 밖의 모든 화면에서 엑셀에 담을 시트 (사용자 요청, 2026-12-28). 화면에 실려 온 항목만 담는다: 실려 오지 않은 것을 빈칸으로 두면 '미확인'으로 읽힌다 */
const eok = (x?: number | null) => (x == null ? null : x / 1e8), mil = (x?: number | null) => (x == null ? null : x / 100);
type RC = [Col, (r: IpoRecord) => Cell];
const D = (t: string, f: (r: IpoRecord) => Cell): RC => [[t, 'date'], f];
const BASE: RC[] = [[['회사', 'text', 22], r => r.name], [['시장'], r => MARKET_LABEL[r.market]], [['상장 유형', 'text', 11], r => TYPE_LABEL[r.listingType]]];
const DATES: RC[] = [D('예비심사 청구', r => r.dates.preReviewFiled), D('심사 결과일', r => r.dates.reviewResult), [['심사 결과', 'text', 10], r => r.reviewOutcome && ({ approved: '승인', rejected: '미승인', withdrawn: '철회' } as const)[r.reviewOutcome]],
  D('신고서 제출', r => r.dates.registrationFiled), D('수요예측 시작', r => r.dates.demandForecastStart), D('수요예측 끝', r => r.dates.demandForecastEnd), D('청약 시작', r => r.dates.subscriptionStart), D('청약 끝', r => r.dates.subscriptionEnd), D('납입일', r => r.dates.payment), D('환불일', r => r.dates.refund), D('상장일', r => r.dates.listing)];
const BAND: RC[] = [[['희망가 하단(원)', 'int', 14], r => r.offer.priceBandLow], [['희망가 상단(원)', 'int', 14], r => r.offer.priceBandHigh], [['확정공모가(원)', 'int', 14], r => r.offer.finalPrice]];
const LEAD: RC = [['대표주관', 'text', 22], r => leadBrokers(r).join(', ')];
const DEAL: RC[] = [...BAND, [['밴드 위치', 'text', 11], r => bandPosition(r)?.replace('밴드 ', '')], [['공모금액(억원)', 'num', 14], r => eok(r.offer.amountKrw)], [['공모가 시총(억원)', 'num', 16], r => eok(offerMarketCap(r))],
  [['밸류에이션', 'text', 14], r => r.offer.valuation && canonModel(r.offer.valuation.model)], [['적용 배수', 'num', 10], r => r.offer.valuation?.multiple], [['할인율', 'pct'], r => { const x = appliedDiscount(r.offer.finalPrice, r.offer.valuation, r.offer); return x == null ? null : x / 100; }]];
const RESULT: RC[] = [[['기관경쟁률(대 1)', 'num', 15], r => r.results.institutionalCompetition], [['확약 비율', 'pct'], r => r.results.lockupRatio], [['일반경쟁률(대 1)', 'num', 15], r => r.results.retailCompetition]];
const RETURN: RC[] = [[['첫날 종가(원)', 'int', 13], r => r.prices.firstDayClose], [['첫날 수익률', 'pct'], r => returnOf(r, r.prices.firstDayClose)], ...([['month1', '1개월'], ['month3', '3개월'], ['month6', '6개월'], ['year1', '1년']] as const).map(([k, l]): RC => [[`${l} 수익률`, 'pct'], r => returnOf(r, r.prices[k])]),
  [['현재가(원)', 'int', 12], r => r.prices.latest], D('현재가 기준일', r => r.prices.latestDate), [['현재 수익률', 'pct'], r => returnOf(r, r.prices.latest)], [['현재 시총(억원)', 'num', 15], r => eok(currentMarketCap(r))]];
const sheet = (name: string, rows: IpoRecord[], cols: RC[]): Sheet => ({ name, cols: cols.map(c => c[0]), rows: rows.map(r => cols.map(c => c[1](r))) });
const FULL: RC[] = [...BASE, [['트랙', 'text', 20], r => trackLabel(r)], LEAD, ...DATES, ...DEAL, ...RESULT, ...RETURN, [['업종', 'text', 28], r => r.financials?.industry]];

/** 철회 사유는 철회신고서에 적힌 문장 그대로 (화면에는 핵심만) */
export const reviewSheet = (review: ReviewRow[]): Sheet => (
  { name: '미승인·철회', cols: [['회사', 'text', 22], ['시장'], ['상장 유형'], ['구분'], ['날짜', 'date'], ['예비심사 청구', 'date'], ['걸린 날(일)', 'int'], ['주관', 'text', 24], ['철회 사유', 'text', 60]], rows: review.map(({ r, kind, date, days }) => [r.name, MARKET_LABEL[r.market], TYPE_LABEL[r.listingType], REVIEW_KIND_LABEL[kind], date, r.dates.preReviewFiled, days, r.offer.underwriters.join(', '), kind === 'offerWithdrawn' ? r.withdrawals?.[0]?.text : undefined]) });
export const listingSheets = (rows: IpoRecord[], review: ReviewRow[]): Sheet[] => [sheet('상장', rows, FULL), reviewSheet(review)];

const eventSheet = (name: string, es: CalEvent[]): Sheet => ({ name, cols: [['시작', 'date'], ['끝', 'date'], ['일정'], ['회사', 'text', 22], ['시장'], ['주관', 'text', 24], ['비고', 'text', 24]], rows: es.map(e => [e.start, e.end, CAL_KINDS.find(k => k.key === e.kind)!.label, e.name, MARKET_LABEL[e.market], e.brokers.join(', '), e.note]) });
export const calendarSheets = (month: CalEvent[], all: CalEvent[]): Sheet[] => { const by = (xs: CalEvent[]) => [...xs].sort((a, b) => a.start.localeCompare(b.start, 'ko') || a.name.localeCompare(b.name, 'ko')); return [eventSheet('이번 화면의 달', by(month)), eventSheet('모든 달', by(all))]; };

const SUB: RC[] = [...BASE, LEAD, ...DATES.filter(c => ['청약 시작', '청약 끝', '납입일', '환불일', '상장일'].includes(c[0][0])), ...BAND];
export const subscriptionSheets = (month: IpoRecord[], all: IpoRecord[]): Sheet[] => [sheet('고른 달', month, SUB), sheet('모든 달', all, SUB)];
export const weeklySheets = (w: WeeklyReport): Sheet[] => [...([['수요예측', w.demand], ['청약', w.subscription], ['상장', w.listed], ['신고서 제출', w.filed], ['예비심사 청구', w.preReview], ['심사 결과', w.results]] as [string, IpoRecord[]][]).map(([n, rs]) => sheet(n, rs, FULL)), eventSheet('다음 주 일정', w.next)];
export const queueSheets = (rows: QueueRow[], bench: Benchmark[]): Sheet[] => [
  { name: '심사 대기', cols: [['회사', 'text', 22], ['시장'], ['스팩'], ['예비심사 청구', 'date'], ['기다린 날(일)', 'int'], ['중간값(일)', 'int'], ['중간값보다 더(일)', 'int', 14], ['중간값 도달일', 'date'], ['주관', 'text', 24]], rows: rows.map(r => [r.name, MARKET_LABEL[r.market], r.spac ? '스팩' : '', r.filed, r.days, r.benchmark, r.over, r.expected, r.sponsors.join(', ')]) },
  { name: '승인까지 걸린 날', cols: [['구분'], ['중간값(일)', 'int'], ['건수', 'int']], rows: bench.map(b => [b.key, b.median, b.n]) }];
export const overhangSheets = (rows: OverhangRow[], brokers: Map<string, string>): Sheet[] => [{ name: '물량 해제', cols: [['해제일', 'date'], ['남은 날(일)', 'int'], ['회사', 'text', 22], ['시장'], ['대표주관', 'text', 22], ['종류', 'text', 22], ['주식 수', 'int', 14], ['상장주식 대비', 'pct', 12], ['금액(억원)', 'num', 12], ['확약 비율', 'pct'], ['공모가(원)', 'int'], ['현재가(원)', 'int'], ['현재가 기준일', 'date'], ['공모가 대비', 'pct']],
  rows: rows.map(r => [r.date, r.dday, r.name, MARKET_LABEL[r.market], brokers.get(r.id), r.label, r.shares, r.share, eok(r.amountKrw), r.lockupRatio, r.offerPrice, r.latest, r.latestDate, r.ret]) }];
const link = (no: string) => `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${no}`;
const discSheet = (rows: (Disclosure & { company: string })[]): Sheet => ({ name: '공시', cols: [['날짜', 'date'], ['구분', 'text', 14], ['회사', 'text', 22], ['제목', 'text', 60], ['제출인', 'text', 20], ['원문', 'text', 62]], rows: rows.map(d => [d.date, classifyDisclosure(d), d.company, d.title, d.filer, link(d.rceptNo)]) });
export const disclosureSheets = (rows: DisclosureRow[]): Sheet[] => [discSheet(rows)];

export function statsSheets(x: { view?: string; records: IpoRecord[]; today: string; years: YearStats[]; bench: BenchRow[]; horizons: HorizonRow[]; long?: LongPrices; industry: Record<string, string>; themes: Record<string, string[]> }): Sheet[] {
  const { records, today, years } = x, on = (v: string) => !x.view || x.view === v, out: Sheet[] = [];
  if (on('overview')) out.push({ name: '연도별 상장', cols: [['연도', 'text', 8], ['상장(곳)', 'int'], ['코스피', 'int'], ['코스닥', 'int'], ['코넥스 등', 'int'], ['공모금액(억원)', 'num', 16], ['예비심사 청구', 'int'], ['승인', 'int'], ['미승인', 'int'], ['철회', 'int']], rows: years.map(y => [`${y.year}`, y.listed, y.kospi, y.kosdaq, y.listed - y.kospi - y.kosdaq, eok(y.amount), y.filed, y.approved, y.rejected, y.withdrawn]) });
  if (on('pricing')) for (const [u, name] of [['year', '연도별'], ['quarter', '분기별'], ['month', '월별']] as const) {
    const ps = (u === 'year' ? pricingByPeriod(records, today, u) : years.flatMap(y => pricingByPeriod(records, today, u, y.year))).sort((a, b) => b.key.localeCompare(a.key, 'ko'));
    out.push({ name, cols: [['기간', 'text', 10], ['상장(곳)', 'int'], ['상단 초과', 'int'], ['상단', 'int'], ['밴드 내', 'int'], ['하단', 'int'], ['하단 미만', 'int'], ['첫날 100% 이상', 'int', 13], ['첫날 50~100%', 'int', 13], ['첫날 0~50%', 'int', 13], ['공모가 하회', 'int'], ['기관경쟁률 중간값', 'num', 16], ['일반경쟁률 중간값', 'num', 16], ['확약 비율 평균', 'pct', 13], ['첫날 수익률 평균', 'pct', 15]],
      rows: ps.map(p => [p.key, p.general, p.band.above, p.band.top, p.band.within, p.band.bottom, p.band.below, p.firstDay.over100, p.firstDay.to100, p.firstDay.to50, p.firstDay.down, p.medianInst, p.medianRetail, p.avgLockup, p.avgFirstDay]) });
  }
  if (on('after')) {
    out.push({ name: '상장 후 성과', cols: [['연도', 'text', 8], ['첫날 평균', 'pct'], ...HORIZONS.flatMap((h): Col[] => [[`${h.label} 평균`, 'pct'], [`${h.label} 하회(곳)`, 'int', 13], [`${h.label} 회사(곳)`, 'int', 13]]), ['현재 평균', 'pct'], ['현재 공모가 하회(곳)', 'int', 17], ['현재가 있는 회사(곳)', 'int', 17], ['같은 기간 지수', 'pct', 13], ['지수 대비', 'pct']],
      rows: years.map(y => { const hz = x.horizons.find(h => h.year === y.year), b = x.bench.find(z => z.year === y.year); return [`${y.year}`, y.avgFirstDay, ...HORIZONS.flatMap((h): Cell[] => { const c = hz?.cells.find(z => z.key === h.key); return [c?.avg, c?.below, c?.n]; }), y.avgCurrent, y.belowOfferNow, y.withCurrent, b?.avgIndex, b?.excess]; }) });
    out.push({ name: '딜 성과 분석', cols: [['요인', 'text', 14], ['구간', 'text', 20], ['건수', 'int'], ...METRICS.flatMap((m): Col[] => [[`${m.label} 평균`, 'pct'], [`${m.label} 중간값`, 'pct', 12], [`${m.label} 상회(곳)`, 'int', 13], [`${m.label} 회사(곳)`, 'int', 13]])],
      rows: FACTORS.flatMap(f => performanceBy(records, f.key, { from: 2016, to: Number(today.slice(0, 4)), today, long: x.long, industry: x.industry, themes: x.themes }).map((g): Cell[] => [f.label, g.label, g.n, ...METRICS.flatMap((m): Cell[] => { const c = g.metrics[m.key]; return [c.avg, c.median, c.up, c.n]; })])) });
  }
  if (on('sectors')) {
    const cols = (k: string): Col[] => [['연도', 'text', 12], [k, 'text', 20], ['분야', 'text', 16], ['상장(곳)', 'int'], ['공모금액(억원)', 'num', 16], ['기관경쟁률 중간값', 'num', 16], ['첫날 평균', 'pct'], ['현재 평균', 'pct'], ['회사', 'text', 80]];
    const ys = [null, ...years.map(y => y.year)], line = (y: number | null, k: string, g: string, r: { count: number; amount: number; medianInst: number | null; avgFirstDay: number | null; avgCurrent: number | null; companies: IpoRecord[] }): Cell[] => [y ? `${y}` : '전체', k, g, r.count, eok(r.amount), r.medianInst, r.avgFirstDay, r.avgCurrent, r.companies.map(c => c.name).join(', ')];
    out.push({ name: '섹터별', cols: cols('섹터').filter(c => c[0] !== '분야'), rows: ys.flatMap(y => sectorStats(records, x.industry, y, today).map(r => line(y, r.sector, '', r).filter((_, i) => i !== 2))) });
    out.push({ name: '테마별', cols: cols('테마'), rows: ys.flatMap(y => themeStats(records, x.themes, y, today).rows.map(r => line(y, r.theme, r.group, r))) });
  }
  if (on('review')) out.push({ name: '예비심사', cols: [['청구 연도', 'text', 10], ['청구', 'int'], ['승인', 'int'], ['미승인', 'int'], ['철회', 'int'], ['대기', 'int'], ['승인율', 'pct'], ['평균 심사 기간(일)', 'num', 16]], rows: years.map(y => { const d = y.approved + y.rejected + y.withdrawn; return [`${y.year}`, y.filed, y.approved, y.rejected, y.withdrawn, y.filed - d, d ? y.approved / d : null, y.avgReviewDays]; }) });
  return out;
}

export const policySheets = (issues: PolicyIssue[], press: PressRelease[], news: NewsItem[]): Sheet[] => [
  { name: '제도 변화', cols: [['날짜', 'date'], ['상태'], ['기관', 'text', 22], ['제목', 'text', 44], ['쟁점', 'text', 90], ['IPO 실무 영향', 'text', 70], ['대상', 'text', 28], ['출처', 'text', 70]], rows: issues.map(i => [i.date, i.status, i.agency, i.title, i.points.join(' / '), i.impact, i.targets.join(', '), i.sources.map(s => `${s.label} ${s.url}`).join(', ')]) },
  { name: '보도자료', cols: [['날짜', 'date'], ['기관'], ['제목', 'text', 70], ['주소', 'text', 50]], rows: press.map(p => [p.date, p.org, p.title, p.url]) },
  { name: '관련 보도', cols: [['날짜', 'date'], ['언론사', 'text', 16], ['제목', 'text', 70], ['주소', 'text', 70]], rows: news.map(n => [n.published.slice(0, 10), n.source, n.title, n.url]) }];
export const askSheets = (q: string, answer: string, sources: string[]): Sheet[] => [{ name: '질문과 답변', cols: [['구분'], ['내용', 'text', 120]], rows: [['질문', q], ...answer.split(/\n+/).filter(Boolean).map((t, i): Cell[] => [i ? '' : '답변', t]), ...sources.map((t, i): Cell[] => [i ? '' : '근거 회사', t])] }];
/** 글로 된 화면: 소제목마다 그 아래 글을 한 줄씩 */
export function textSheets(root: ParentNode | null): Sheet[] {
  let part = '', item = ''; const rows: Cell[][] = [];
  root?.querySelectorAll('h2, h3, section p, section li').forEach(e => { const t = (e.textContent ?? '').trim(); if (e.tagName === 'H2') { part = t; item = ''; } else if (e.tagName === 'H3') item = t; else if (t && !e.querySelector('p, li')) rows.push([part, item, t]); });
  return [{ name: '내용', cols: [['구분', 'text', 24], ['항목', 'text', 28], ['내용', 'text', 120]], rows }];
}

export function companySheets(x: { r: IpoRecord; today: string; float?: FloatEntry; disclosures: Disclosure[]; history: [string, string][]; similar: { r: IpoRecord; why?: string }[]; issues?: { t: string; a: string }[] }): Sheet[] {
  const { r, today } = x, p = r.profile, s = r.statements ?? [];
  const more: RC[] = [[['단계'], () => STAGE_LABEL[currentStage(r, today)]], [['수익률 기준가(원)', 'int', 16], () => offerBase(r)], [['액면가(원)', 'int'], () => r.offer.faceValue], [['대표이사', 'text', 14], () => p?.ceo], [['최대주주', 'text', 20], () => p?.largestHolder], [['최대주주 지분율', 'pct', 14], () => (p?.largestHolderPct == null ? null : p.largestHolderPct / 100)], [['종목코드'], () => r.stockCode], [['소재지', 'text', 40], () => p?.address], [['주요 제품', 'text', 40], () => p?.mainProducts]];
  const st = (y: AnnualStatement): Cell[] => [`${y.year}${y.interim ? ' 중간' : ''}`, mil(y.revenue), mil(y.operatingIncome), mil(y.netIncome), mil(y.assets), mil(y.liabilities), mil(y.equity), mil(y.capital)];
  const out: Sheet[] = [sheet('개요', [r], [...FULL, ...more])];
  if (r.offer.syndicate?.length) out.push({ name: '인수단', cols: [['증권사', 'text', 20], ['역할', 'text', 16], ['인수 주식', 'int', 14], ['인수금액(억원)', 'num', 14], ['수수료(억원)', 'num', 12]], rows: r.offer.syndicate.map(m => [m.name, m.role, m.shares, eok(m.amount), eok(m.fee)]) });
  if (s.length) out.push({ name: '재무', cols: [['연도', 'text', 10], ['매출(억원)', 'num', 13], ['영업이익(억원)', 'num', 14], ['순이익(억원)', 'num', 13], ['자산(억원)', 'num', 13], ['부채(억원)', 'num', 13], ['자본(억원)', 'num', 13], ['자본금(억원)', 'num', 13]], rows: s.map(st) });
  if (x.float) out.push({ name: '유통물량', cols: [['시점', 'text', 14], ['날짜', 'date'], ['새로 풀리는 주식', 'int', 16], ['누적 유통가능 주식', 'int', 17], ['누적 비율', 'pct']], rows: floatRows(x.float, r.dates.listing, today).map(f => [f.label, f.date, f.added, f.cum, f.pct]) });
  if (x.similar.length) out.push(sheet('비슷한 IPO 딜', x.similar.map(y => y.r), FULL));
  if (x.issues?.length) out.push({ name: '이슈와 조치', cols: [['이슈', 'text', 70], ['조치', 'text', 90]], rows: x.issues.map(i => [i.t, i.a]) });
  if (x.history.length) out.push({ name: '연혁', cols: [['날짜', 'text', 12], ['내용', 'text', 90]], rows: x.history });
  if (x.disclosures.length) out.push(discSheet(x.disclosures.map(d => ({ ...d, company: r.name }))));
  return out;
}
