import type { SplitFile } from './offer-split';
import { applyValuations, type ValuationFile } from './valuation-final';
import { lastTraded } from './market-cap';
import { applyFinal, type FinalFile } from './final-terms';
import { applyHeld, type HeldFile } from './guard';
import type { FloatEntry } from './float';
import { applyMergers, type KindMerger, type Merger } from './spac-merger';
import { todayKst } from './dates';
import { settleSimilar } from './similar-deals';
import type { TrackBases } from './track-basis';
import type { ListingIssues } from './listing-issues';
import type { BizFile } from './business';
import type { TechGrade, TechGrades } from './tech-grade';
import { cleanRecords, cleanHoldings } from './clean';
import type { WithdrawalFile } from './withdrawal';
import { applyFees, applySyndicates, type FeeFile, type SyndicateFile } from './offer-fee';
import type { EstimatesFile } from './estimates';
import { applyRiskTracks, type RiskEntry } from './risks';
import { withLinks } from './news-links';
import { isIpoTopic, isRegulationNews, onePerTopic } from './policy-filter';
import { themesOf, removeThemes, mainThemeOnly, withBasis, fillFromProducts, robotNames } from './themes';
import { applyBriefThemes, type AiBrief } from './ai-brief';
import type { AiPeers } from './ai-peers';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { IpoRecord, Meta, NewsItem, PressRelease, Disclosure } from './types';
import type { Holding } from './holdings';
import { applyLive, type LivePrices } from './live-prices';
import { POLICY_ISSUES, mergePolicy, type PolicyIssue, type PolicyUpdate } from './policy-issues';

// 빌드 시에만 쓰인다 (정적 내보내기). 저장소의 data/ 폴더를 읽는다
const read = <T,>(f: string): T => JSON.parse(readFileSync(join(process.cwd(), 'data', f), 'utf-8')) as T;
/** 상장 당일이면 장중 가격(data/live-prices.json)을 첫날 종가 자리에 얹는다 */
/** 스팩합병 내용 (npm run mergers). 아직 없으면 빈 값 */
const loadMergers = (): { list: Merger[]; kind?: Record<string, KindMerger> } => existsSync(join(process.cwd(), 'data', 'spac-mergers.json')) ? read('spac-mergers.json') : { list: [] };
/** 발행실적보고서와 확정 뒤 정정에서 읽은 마지막 값 (npm run final). 아직 없으면 빈 값 */
const loadFinal = (): FinalFile => existsSync(join(process.cwd(), 'data', 'final-terms.json')) ? read<{ byId: FinalFile }>('final-terms.json').byId : {};
/** 최종 투자설명서의 인수대가 (npm run split). 아직 없으면 빈 값 */
const loadFees = (): FeeFile => existsSync(join(process.cwd(), 'data', 'offer-fees.json')) ? read<{ byId: FeeFile }>('offer-fees.json').byId : {};
/** 공모 철회 이유 (data/withdrawals.json) */
let reasons: WithdrawalFile | undefined;
const withReason = (r: IpoRecord): IpoRecord => {
  reasons ??= existsSync(join(process.cwd(), 'data', 'withdrawals.json')) ? read<{ byId: WithdrawalFile }>('withdrawals.json').byId : {};
  return reasons[r.id] ? { ...r, withdrawals: reasons[r.id] } : r;
};
const loadHeld = (): HeldFile => existsSync(join(process.cwd(), 'data', 'held.json')) ? read<HeldFile>('held.json') : {};
/** held: false면 막아 둔 값까지 그대로 준다 (교차검증이 다시 살펴볼 때) */
export const loadRecords = ({ held = true }: { held?: boolean } = {}): IpoRecord[] => (held ? applyHeld(allRecords(), loadHeld()) : allRecords());
const allRecords = (): IpoRecord[] =>
  applyMergers(applyRiskTracks(
    applyValuations(cleanRecords(applyFees(applySyndicates(applyFinal(applyLive(read<IpoRecord[]>('ipo.json'), existsSync(join(process.cwd(), 'data', 'live-prices.json')) ? read<LivePrices>('live-prices.json') : null), loadFinal()), read<{ byId: SyndicateFile }>('syndicates.json').byId), loadFees()),
      existsSync(join(process.cwd(), 'data', 'corp-list.json')) ? read<{ name: string; listed: string }[]>('corp-list.json') : []), existsSync(join(process.cwd(), 'data', 'valuations.json')) ? read<{ byId: ValuationFile }>('valuations.json').byId : {}),
    existsSync(join(process.cwd(), 'data', 'risks.json')) ? (read<{ byId: Record<string, RiskEntry> }>('risks.json').byId ?? {}) : {},
    loadTrackBases(),
  ), loadMergers().list, todayKst(), loadMergers().kind).map(withReason).map((long => (r: IpoRecord) => lastTraded(r, long))(loadLongPrices()));
export const loadMeta = (): Meta => read<Meta>('meta.json');
/** 주관사 물량. 첫 수집 전에는 파일이 없다 */
export const loadHoldings = (): Holding[] =>
  existsSync(join(process.cwd(), 'data', 'holdings.json')) ? cleanHoldings(read<Holding[]>('holdings.json')) : [];

/** 구글 뉴스 중간 주소 → 언론사 주소 (npm run news:links). 아직 없으면 빈 값 */
let linkCache: Record<string, string> | undefined;
const newsLinks = (): Record<string, string> => linkCache ??= existsSync(join(process.cwd(), 'data', 'news-links.json')) ? read<Record<string, string>>('news-links.json') : {};
export const loadNews = (): NewsItem[] =>
  existsSync(join(process.cwd(), 'data', 'news.json')) ? withLinks(read<NewsItem[]>('news.json'), newsLinks()) : [];
/** 회사별 최근 기사 (레코드 id → 기사). 첫 수집 전에는 파일이 없다 */
export const loadCompanyNews = (): Record<string, NewsItem[]> =>
  existsSync(join(process.cwd(), 'data', 'company-news.json')) ? Object.fromEntries(Object.entries(read<Record<string, NewsItem[]>>('company-news.json')).map(([id, xs]) => [id, withLinks(xs, newsLinks())])) : {};
/** 회사별 최근 DART 공시 (레코드 id → 공시). 첫 수집 전에는 파일이 없다 */
export const loadDisclosures = (): Record<string, Disclosure[]> =>
  existsSync(join(process.cwd(), 'data', 'disclosures.json')) ? read<Record<string, Disclosure[]>>('disclosures.json') : {};
/** 금융위·금감원·거래소 IPO 관련 보도. 첫 수집 전에는 파일이 없다 */
/** 정책·규제 쟁점: 손으로 적은 것에 아침 수집이 더하고 고친 것을 합친다. checked: 마지막으로 새 자료를 확인한 날 */
export function loadPolicyIssues(): { issues: PolicyIssue[]; checked?: string } {
  const p = 'data/policy-issues.json', f = existsSync(p) ? JSON.parse(readFileSync(p, 'utf-8')) as { checked?: string; added: PolicyIssue[]; updates: Record<string, PolicyUpdate> } : { added: [], updates: {} };
  return { issues: mergePolicy(POLICY_ISSUES, f), checked: 'checked' in f ? f.checked : undefined };
}
export const loadPress = (): PressRelease[] =>
  existsSync(join(process.cwd(), 'data', 'press.json')) ? read<PressRelease[]>('press.json') : [];
/** 금융당국·거래소 소식 (정책·규제 기사가 없을 때만 홈에 대신 보여 준다). 공모와 상관없는 기사는 여기서도 뺀다 */
export const loadPolicyFeed = (): NewsItem[] =>
  existsSync(join(process.cwd(), 'data', 'policy-news.json')) ? withLinks(read<NewsItem[]>('policy-news.json'), newsLinks()).filter(x => isIpoTopic(x.title)).slice(0, 20) : [];
export const loadPolicyNews = (): NewsItem[] =>
  existsSync(join(process.cwd(), 'data', 'policy-news.json')) ? onePerTopic(withLinks(read<NewsItem[]>('policy-news.json'), newsLinks()).filter(x => isRegulationNews(x.title))) : [];

/** KRX 지수 종가 (지수 대비 성과). 아직 없으면 undefined */
export function loadIndex(): import('./benchmark').IndexData | undefined {
  return existsSync(join(process.cwd(), 'data', 'index.json')) ? read('index.json') : undefined;
}

/** KIND 상장법인목록 (이름, 업종) */
export function loadCorpList(): { name: string; industry?: string }[] {
  return existsSync(join(process.cwd(), 'data', 'corp-list.json')) ? read('corp-list.json') : [];
}

/** 회사 id → 표준산업분류 코드 (섹터별 통계). 아직 없으면 빈 값 */
export function loadIndustry(): Record<string, string> {
  return existsSync(join(process.cwd(), 'data', 'industry.json')) ? read('industry.json') : {};
}

/** 회사 id → 상장 직전 사업연도 실적 (data/annual-fin.json). 신고서가 없거나 다 읽지 못한 회사만 */
/** 회사 id → 상장 뒤 정정된 실적 */
export const loadRestated = (): Record<string, import('./financials').Restated> => read<{ restated?: Record<string, import('./financials').Restated> }>('annual-fin.json').restated ?? {};
let annualCache: Record<string, import('./financials').AnnualFin> | undefined;
export const loadAnnualFin = () => (annualCache ??= existsSync(join(process.cwd(), 'data', 'annual-fin.json')) ? read<{ byId: Record<string, import('./financials').AnnualFin> }>('annual-fin.json').byId : {});

/** KRX 종가로 본 상장 2·3년 뒤 주가 (data/long-prices.json). 아직 없으면 undefined */
/** 회사 id → 최근 사업보고서 실적과 발행주식수 (data/now-fin.json). 현재가 기준 배수 계산용 */
let nowFinCache: Record<string, import('./now-multiples').NowFin> | undefined;
export function loadNowFin(): Record<string, import('./now-multiples').NowFin> {
  if (nowFinCache) return nowFinCache;
  const f = join(process.cwd(), 'data', 'now-fin.json');
  if (!existsSync(f)) return {};
  const d = JSON.parse(readFileSync(f, 'utf-8')) as { byId: Record<string, import('./now-multiples').NowFin & { none?: true }> };
  return (nowFinCache = Object.fromEntries(Object.entries(d.byId).filter(([, v]) => !v.none && v.year)));
}

export function loadLongPrices(): import('./yearly').LongPrices | undefined {
  return existsSync(join(process.cwd(), 'data', 'long-prices.json')) ? read('long-prices.json') : undefined;
}

/** 회사 id → 테마와 한 줄 사업 요약 (data/themes.json). 아직 없으면 빈 값 */
export function loadThemeInfo(): Record<string, { t: string[]; s?: string; b?: string }> {
  if (!existsSync(join(process.cwd(), 'data', 'themes.json'))) return {};
  const f = read('themes.json') as { byId: Record<string, { s?: string; h?: Record<string, [number, number]> }> };
  const out: Record<string, { t: string[]; s?: string }> = {};
  for (const [id, e] of Object.entries(f.byId)) if (e.h) out[id] = { t: themesOf(e.h, e.s ?? ''), ...(e.s ? { s: e.s } : {}) };
  const briefs = loadAiBriefs();
  const ai = Object.fromEntries(Object.entries(briefs).map(([id, b]) => [id, b.themes]));
  const recs = loadRecords().filter(r => r.listingType !== 'spac');
  const products = Object.fromEntries((read('corp-list.json') as { name: string; products?: string }[]).map(c => [c.name, c.products ?? '']));
  return robotNames(fillFromProducts(withBasis(mainThemeOnly(removeThemes(applyBriefThemes(out, briefs))), f.byId, ai), recs), recs, products);
}

/** 회사 id → 신고서 추정 손익과 실제 실적 (data/estimates.json). 아직 없으면 빈 값 */
export function loadEstimates(): EstimatesFile['byId'] {
  return existsSync(join(process.cwd(), 'data', 'estimates.json')) ? (read('estimates.json') as EstimatesFile).byId : {};
}

/** 회사 id → 신고서가 스스로 밝힌 트랙과 그 문장 (data/track-basis.json) */
export function loadTrackBases(): TrackBases {
  return existsSync(join(process.cwd(), 'data', 'track-basis.json')) ? (read('track-basis.json') as { byId: TrackBases }).byId : {};
}

/** 회사 id → 증권신고서 연혁의 주요 사건 [연월, 내용], 오래된 순 (data/history.json) */
export function loadFloat(): Record<string, FloatEntry> {
  if (!existsSync(join(process.cwd(), 'data', 'float.json'))) return {};
  const all = (read('float.json') as { byId: Record<string, FloatEntry | { none: true }> }).byId;
  const held = loadHeld();
  return Object.fromEntries(Object.entries(all).filter((x): x is [string, FloatEntry] => !('none' in x[1]) && !held[x[0]]?.float));
}

/** 투자설명서에서 읽은 신주·구주 주식수 (data/offer-split.json) */
export function loadOfferSplit(): SplitFile {
  return existsSync(join(process.cwd(), 'data', 'offer-split.json')) ? (read('offer-split.json') as { byId: SplitFile }).byId : {};
}

export function loadHistory(): Record<string, [string, string][]> {
  return existsSync(join(process.cwd(), 'data', 'history.json')) ? (read('history.json') as { byId: Record<string, [string, string][]> }).byId : {};
}

/** 회사 id → 키워드별 사업 내용 (data/business.json) */
export function loadBusiness(): BizFile['byId'] {
  return existsSync(join(process.cwd(), 'data', 'business.json')) ? (read('business.json') as BizFile).byId : {};
}

/** 회사 id → 상장 과정의 이슈와 조치 (data/listing-issues.json) */
export function loadListingIssues(): ListingIssues {
  return existsSync(join(process.cwd(), 'data', 'listing-issues.json')) ? (read('listing-issues.json') as { byId: ListingIssues }).byId : {};
}

/** 회사 id → 기술특례 전문평가 등급 (data/tech-grades.json). 읽지 못한 회사는 뺀다 */
export function loadTechGrades(): TechGrades {
  if (!existsSync(join(process.cwd(), 'data', 'tech-grades.json'))) return {};
  return Object.fromEntries(Object.entries((read('tech-grades.json') as { byId: Record<string, TechGrade | { none: true }> }).byId).filter((e): e is [string, TechGrade] => 'g' in e[1]));
}

/** 회사 id → 증권신고서 투자위험요소 제목 (data/risks.json). 아직 없으면 빈 값 */
export function loadRisks(): Record<string, RiskEntry> {
  return existsSync(join(process.cwd(), 'data', 'risks.json')) ? (read('risks.json') as { byId: Record<string, RiskEntry> }).byId : {};
}

/** 회사 id → AI 유사기업 (data/ai-peers.json). 아직 없으면 빈 값 */
export function loadAiPeers(records: IpoRecord[] = loadRecords()): Record<string, AiPeers> {
  if (!existsSync(join(process.cwd(), 'data', 'ai-peers.json'))) return {};
  return Object.fromEntries(Object.entries((read('ai-peers.json') as { byId: Record<string, AiPeers> }).byId).map(([id, p]) => [id, settleSimilar(id, p, records)]));
}

/** 회사 id → AI 한눈 요약 (data/ai-briefs.json). 아직 없으면 빈 값 */
export function loadAiBriefs(): Record<string, AiBrief> {
  return existsSync(join(process.cwd(), 'data', 'ai-briefs.json')) ? (read('ai-briefs.json') as { byId: Record<string, AiBrief> }).byId : {};
}

/** 회사 id → 테마 */
export function loadThemes(): Record<string, string[]> {
  return Object.fromEntries(Object.entries(loadThemeInfo()).map(([id, x]) => [id, x.t]));
}

/** 공시 10년치를 받아 둔 회사 (data/disclosure-index.json): id → 받은 날·건수 */
export function loadDisclosureIndex(): Record<string, { through: string; n: number; name?: string }> {
  return existsSync(join(process.cwd(), 'data', 'disclosure-index.json')) ? read('disclosure-index.json') : {};
}

/** 수집 사이에 바뀐 공모·상장 일정 (최근 30일) */
export function loadScheduleChanges(): import('./schedule-changes').ScheduleChange[] {
  const f = join(process.cwd(), 'data', 'schedule-changes.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf-8')) : [];
}
