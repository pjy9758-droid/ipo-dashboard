import { loadCorpFill } from './sources/corp-fill';
import { loadBandFill } from './sources/band-fill';
import { moveIds } from './sources/id-moves';
import type { IpoRecord, Meta } from '../src/lib/types';
import { todayKst, addDays } from '../src/lib/dates';
import { mergeSources, type Unmatched } from './merge';
import { normalizeName } from './normalize';
import { validateRecords } from './validate';
import type { Holding } from '../src/lib/holdings';
import type { HoldingsCache } from './holdings';
import type { NewsItem } from './sources/news';
import type { PressRelease, Disclosure } from '../src/lib/types';
import type { KindPreReview, KindOffering, KindPriceResult, DartOffering, DartDemandResult, KindFinancials } from './sources/types';

/** 출처별로 파싱한 행 전체. data/raw.json 에 보관해 매 수집 때 최근 구간만 다시 받는다 */
export interface RawData {
  preReviews: KindPreReview[]; offerings: KindOffering[]; prices: KindPriceResult[];
  dart: DartOffering[]; results: DartDemandResult[];
  /** 예비심사 상세 URL → 실적. 한 번 받은 회사는 다시 받지 않는다 */
  financials?: Record<string, KindFinancials>;
  /** 주관사 물량: 발행조건확정 문서별로 읽은 결과. 다시 받지 않으려고 남긴다 */
  holdingsDocs?: HoldingsCache;
}

export interface CollectDeps {
  fetch: {
    kindPreReviews(from: string, to: string): Promise<KindPreReview[]>;
    kindOfferings(from: string, to: string): Promise<KindOffering[]>;
    kindPrices(from: string, to: string): Promise<KindPriceResult[]>;
    /** 예비심사 상세의 실적. 없으면 실적을 받지 않는다 */
    kindDetail?(url: string): Promise<KindFinancials>;
    /** DART 종목코드 → 회사번호. 실패하면 이름으로만 맞춘다 */
    dartCorpCodes?(): Promise<Record<string, string>>;
    dart(from: string, to: string, prev: Pick<RawData, 'dart' | 'results'>,
      kindOfferings: { name: string; registrationFiled: string; corpCode?: string }[], reviews?: { name: string; filed: string }[]): Promise<{ offerings: DartOffering[]; results: DartDemandResult[] }>;
    /** 주관사 물량. 없거나 실패하면 data/holdings.json 은 그대로 둔다 */
    holdings?(records: IpoRecord[], raw: RawData, today: string): Promise<Holding[]>;
    /** IPO 뉴스. 실패하면 data/news.json 은 그대로 둔다 */
    news?(): Promise<NewsItem[]>;
    /** 금융위·금감원·거래소 IPO 관련 보도. 실패하면 data/policy-news.json 은 그대로 둔다 */
    policyNews?(): Promise<NewsItem[]>;
    press?(): Promise<PressRelease[]>;
    /** 회사 한 곳의 최근 기사. 실패한 회사는 건너뛴다 */
    companyNews?(name: string): Promise<NewsItem[]>;
    /** 회사의 최근 DART 공시 */
    disclosures?(corpCode: string): Promise<Disclosure[]>;
  };
  readPrev(): RawData | null;
  write(files: { ipo: IpoRecord[]; meta: Meta; unmatched: Unmatched[]; raw: RawData; moves?: Record<string, string>; holdings?: Holding[]; news?: NewsItem[]; policyNews?: NewsItem[]; press?: PressRelease[]; companyNews?: Record<string, NewsItem[]>; disclosures?: Record<string, Disclosure[]> }): void;
  now(): Date;
  /** 다시 받을 구간의 시작일. 정기 수집은 최근 2년, 일괄 수집은 2016-01-01 */
  from: string;
  /** 현재가를 새로 받을 상장일의 시작. from보다 이르면 그 사이 상장사의 주가도 함께 받는다 */
  pricesFrom?: string;
}

/** from~to 를 달력 연도 단위 구간으로 나눈다 (KIND 한 번 조회를 작게 유지) */
export function yearWindows(from: string, to: string): [string, string][] {
  const out: [string, string][] = [];
  for (let s = from; s <= to; ) {
    const yearEnd = `${s.slice(0, 4)}-12-31`;
    const e = yearEnd < to ? yearEnd : to;
    out.push([s, e]);
    s = addDays(e, 1);
  }
  return out;
}

async function inWindows<T>(from: string, to: string, f: (a: string, b: string) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (const [a, b] of yearWindows(from, to)) out.push(...await f(a, b));
  return out;
}

/** 구간 안의 이전 행은 버리고 새로 받은 행으로 바꾼다. 같은 회사·같은 날짜 행은 하나만 남긴다
 *  (조회 중 목록이 밀려 같은 행이 두 쪽에 걸쳐 올 수 있다) */
function replaceWindow<T extends { name: string }>(prev: T[], next: T[], from: string, dateOf: (x: T) => string): T[] {
  const by = new Map<string, T>();
  for (const x of [...prev.filter(x => dateOf(x) < from), ...next]) by.set(`${x.name}|${dateOf(x)}`, x);
  return [...by.values()];
}

/** 휴장일에는 KIND가 현재가 칸에 첫날 종가를 주고 1개월~1년 뒤 주가를 모두 비워 준다.
 *  앞서 받은 지난 주가의 절반 넘게 사라졌으면 그 응답의 주가는 버리고 이전 값을 지킨다. 처음 보는 회사는 첫날 종가만 쓴다 */
export function keepPrices(prev: KindPriceResult[], next: KindPriceResult[]): KindPriceResult[] {
  const old = new Map(prev.map(x => [`${x.name}|${x.listing}`, x])), before = (x: KindPriceResult) => old.get(`${x.name}|${x.listing}`);
  const had = next.filter(x => before(x)?.month1 !== undefined);
  if (!had.length || had.filter(x => x.month1 === undefined).length * 2 <= had.length) return next;
  console.error(`KIND 주가가 비어 와서(휴장일) 이전 값 유지: ${had.length}곳`);
  return next.map(x => { const { latest: _l, latestDate: _d, ...first } = x; return before(x) ?? first; });
}

/** 최근 2년 청구 기업 중 아직 실적이 없는 곳만 상세 화면을 받는다. 한 곳이 실패해도 나머지는 계속 */
async function collectFinancials(preReviews: KindPreReview[], prev: Record<string, KindFinancials>, since: string,
  fetchDetail?: (url: string) => Promise<KindFinancials>): Promise<Record<string, KindFinancials>> {
  const out = { ...prev };
  if (!fetchDetail) return out;
  for (const p of preReviews) {
    if (!p.kindUrl || p.preReviewFiled < since || out[p.kindUrl]) continue;
    try { out[p.kindUrl] = await fetchDetail(p.kindUrl); }
    catch (e) { console.error(`financials skipped for ${p.name}: ${(e as Error).message}`); }
  }
  return out;
}

/** 기사를 모을 회사: 스팩 제외, 최근 2년 안에 청구·신고했고 아직 상장 전이거나 상장한 지 180일 이내. 최대 200곳 */
export function newsTargets(records: IpoRecord[], today: string): IpoRecord[] {
  const since = addDays(today, -730), listedSince = addDays(today, -180);
  return records
    .filter(r => r.listingType !== 'spac' && (r.dates.preReviewFiled ?? r.dates.registrationFiled ?? r.dates.listing ?? '') >= since
      && (!r.dates.listing || r.dates.listing >= listedSince))
    .sort((a, b) => (b.dates.listing ?? b.dates.registrationFiled ?? b.dates.preReviewFiled ?? '').localeCompare(a.dates.listing ?? a.dates.registrationFiled ?? a.dates.preReviewFiled ?? ''))
    .slice(0, 200);
}

/** 정기 수집. 반환값은 프로세스 종료 코드 (0 성공, 1 실패: 이전 파일 유지) */
export async function runCollect(deps: CollectDeps): Promise<number> {
  const now = deps.now();
  const today = todayKst(now);
  const prevRaw = deps.readPrev();
  const prev: RawData = prevRaw ?? { preReviews: [], offerings: [], prices: [], dart: [], results: [] };
  try {
    const [preReviews, offerings, prices] = [
      await inWindows(deps.from, today, deps.fetch.kindPreReviews),
      await inWindows(deps.from, today, deps.fetch.kindOfferings),
      await inWindows(deps.from, today, deps.fetch.kindPrices).then(p => keepPrices(prev.prices, dropUnclosed(p, now))),
    ];
    if (deps.pricesFrom && deps.pricesFrom < deps.from) {
      // 수집 기간보다 오래된 상장사. 현재가만 바뀌므로 못 받으면 이전 값을 쓰고 넘어간다
      try { prices.unshift(...keepPrices(prev.prices, await inWindows(deps.pricesFrom, addDays(deps.from, -1), deps.fetch.kindPrices))); }
      catch (e) { console.error(`오래된 상장사 주가 건너뜀: ${(e as Error).message}`); }
    }
    // DART의 회사 구분은 현재 기준이라, KIND 공모기업 목록으로 IPO 신고서를 골라낸다
    // KIND 공모기업 목록에 빠진 상장사(예: 2016년 녹십자랩셀)는 상장일 45일 전을 신고서 제출일로 보고 맞춰 본다
    let corpCodes: Record<string, string> = {};
    try { corpCodes = (await deps.fetch.dartCorpCodes?.()) ?? {}; }
    catch (e) { console.error(`DART corp codes skipped: ${(e as Error).message}`); }
    const allPrices = [...prev.prices, ...prices];
    const corpOf = (name: string) => {
      const sc = allPrices.find(p => p.stockCode && normalizeName(p.name) === normalizeName(name))?.stockCode;
      return sc ? corpCodes[sc] : undefined;
    };
    const withCorp = <T extends { name: string; registrationFiled: string }>(x: T) => {
      const corpCode = corpOf(x.name);
      return { name: x.name, registrationFiled: x.registrationFiled, ...(corpCode ? { corpCode } : {}) };
    };
    const kindOffers = [...prev.offerings, ...offerings];
    const offered = new Set(kindOffers.map(o => normalizeName(o.name)));
    const listedOnly = allPrices
      .filter(p => !offered.has(normalizeName(p.name)))
      .map(p => ({ name: p.name, registrationFiled: addDays(p.listing, -45) }));
    const cands = [...kindOffers, ...listedOnly].map(withCorp);
    // KIND 공모기업 목록에 안 올라오는 새 신고서는 심사 승인 명단으로 찾는다
    const reviewed = preReviews.filter(p => p.outcome === 'approved' && !/합병/.test(p.typeHint ?? '') && p.preReviewFiled >= addDays(today, -540)).map(p => ({ name: p.name, filed: p.preReviewFiled }));
    const dart = await deps.fetch.dart(deps.from, today, prev, [...new Map(cands.map(x => [x.name + x.registrationFiled, x])).values()], reviewed);
    const outsideWindow = new Set(prev.dart.filter(o => o.registrationFiled < deps.from).map(o => o.corpCode));
    const raw: RawData = {
      preReviews: replaceWindow(prev.preReviews, preReviews, deps.from, x => x.preReviewFiled),
      offerings: replaceWindow(prev.offerings, offerings, deps.from, x => x.registrationFiled),
      prices: replaceWindow(prev.prices, prices, deps.from, x => x.listing),
      dart: replaceWindow(prev.dart, dart.offerings, deps.from, x => x.registrationFiled),
      // 신고서가 창 밖이면 DART가 그 공모를 다시 읽지 않는다. 그런 공모의 결과 문서는 창 안이어도 이전 값을 남긴다
      results: replaceWindow(prev.results.filter(x => x.filed < deps.from || outsideWindow.has(x.corpCode)), dart.results, '9999', x => x.filed),
      // 이미 읽은 주관사 물량 문서. 넘기지 않으면 매번 400여 건을 처음부터 다시 받는다
      ...(prev.holdingsDocs ? { holdingsDocs: prev.holdingsDocs } : {}),
      financials: await collectFinancials(preReviews, prev.financials ?? {}, addDays(today, -730), deps.fetch.kindDetail),
    };
    const corpFill = loadCorpFill();
    const { records, unmatched, moves } = mergeSources(raw, corpFill, loadBandFill());
    validateRecords(records, mergeSources(prev, corpFill).records);
    const meta: Meta = {
      updatedAt: now.toISOString(),
      sources: {
        kind: { ok: true, count: raw.preReviews.filter(x => x.preReviewFiled >= deps.from).length
          + raw.offerings.filter(x => x.registrationFiled >= deps.from).length + raw.prices.filter(x => x.listing >= deps.from).length },
        dart: { ok: true, count: raw.dart.filter(x => x.registrationFiled >= deps.from).length
          + raw.results.filter(x => x.filed >= deps.from).length },
      },
    };
    let holdings: Holding[] | undefined;
    try { holdings = await deps.fetch.holdings?.(records, raw, today); }
    catch (e) { console.error(`holdings skipped: ${(e as Error).message}`); }
    let news: NewsItem[] | undefined;
    try { news = await deps.fetch.news?.(); }
    catch (e) { console.error(`news skipped: ${(e as Error).message}`); }
    let policyNews: NewsItem[] | undefined;
    try { policyNews = await deps.fetch.policyNews?.(); }
    catch (e) { console.error(`policy news skipped: ${(e as Error).message}`); }
    let press: PressRelease[] | undefined;
    try { press = await deps.fetch.press?.(); }
    catch (e) { console.error(`press releases skipped: ${(e as Error).message}`); }
    let companyNews: Record<string, NewsItem[]> | undefined;
    if (deps.fetch.companyNews) {
      const got: Record<string, NewsItem[]> = {};
      let okCount = 0;
      for (const r of newsTargets(records, today)) {
        try { const items = await deps.fetch.companyNews(r.name); okCount++; if (items.length) got[r.id] = items; }
        catch (e) { console.error(`company news skipped (${r.name}): ${(e as Error).message}`); }
      }
      if (okCount) companyNews = got;   // 모두 실패하면 이전 파일을 그대로 둔다
    }
    // 최근 DART 공시: 기사와 같은 대상 중 DART 회사번호가 있는 회사
    let disclosures: Record<string, Disclosure[]> | undefined;
    if (deps.fetch.disclosures) {
      const got: Record<string, Disclosure[]> = {};
      let okCount = 0;
      for (const r of newsTargets(records, today).filter(x => x.corpCode)) {
        try {
          const items = await deps.fetch.disclosures(r.corpCode!); okCount++;
          if (items.length) got[r.id] = [...items].sort((a, b) => b.rceptNo.localeCompare(a.rceptNo));
        } catch (e) { console.error(`disclosures skipped (${r.name}): ${(e as Error).message}`); }
      }
      if (okCount) disclosures = got;
    }
    deps.write({ ipo: records, meta, unmatched, raw, moves, ...(holdings ? { holdings } : {}), ...(news ? { news } : {}), ...(policyNews ? { policyNews } : {}), ...(press ? { press } : {}),
      ...(companyNews ? { companyNews } : {}), ...(disclosures ? { disclosures } : {}) });
    return 0;
  } catch (e) {
    console.error(`collect failed: ${(e as Error).message}`);
    return 1;
  }
}

// ---- 진입점: npm run collect (최근 2년 다시 받기: 예비심사 결과는 청구 후 1년이 넘어 바뀌기도 한다) ----
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fetchKindPreReviews, fetchKindOfferings, fetchKindPrices, fetchKindPreReviewDetail } from './sources/kind';
import { fetchDartData, fetchDocument, fetchDartCorpCodes, fetchDartDisclosures } from './sources/dart';
import { collectHoldings } from './holdings';
import { dropUnclosed } from './sources/live';
import { fetchNews, fetchPolicyNews, fetchCompanyNews, mergeNewsHistory } from './sources/news';
import { fetchFscPress } from './sources/fsc';
import { detectScheduleChanges, mergeScheduleChanges, type ScheduleChange } from '../src/lib/schedule-changes';

export function fileDeps(from: string): CollectDeps {
  const key = process.env.DART_API_KEY;
  if (!key) throw new Error('DART_API_KEY is not set');
  const json = (v: unknown) => JSON.stringify(v, null, 1) + '\n';
  return {
    fetch: {
      kindPreReviews: fetchKindPreReviews, kindOfferings: fetchKindOfferings,
      // 공모가 대비 주가는 상장일 기준이라 신고서보다 늦다. 구간 시작을 그대로 쓴다
      kindPrices: fetchKindPrices,
      kindDetail: fetchKindPreReviewDetail,
      dartCorpCodes: () => fetchDartCorpCodes(key),
      dart: (f, t, prev, kind, reviews) => fetchDartData(f, t, key, prev, kind, reviews),
      holdings: (records, raw, today) => collectHoldings(records, raw, today, n => fetchDocument(n, key), raw.holdingsDocs ??= {}),
      news: () => fetchNews(),
      policyNews: () => fetchPolicyNews(),
      press: () => fetchFscPress(),
      companyNews: name => fetchCompanyNews(name),
      disclosures: corp => fetchDartDisclosures(corp, key, todayKst(new Date())),
    },
    readPrev: () => existsSync('data/raw.json') ? JSON.parse(readFileSync('data/raw.json', 'utf-8')) as RawData : null,
    write: ({ ipo, meta, unmatched, raw, moves, holdings, news, policyNews, press, companyNews, disclosures }) => {
      if (holdings) writeFileSync('data/holdings.json', json(holdings));
      if (news) writeFileSync('data/news.json', json(news));
      if (policyNews) writeFileSync('data/policy-news.json', json(mergeNewsHistory(existsSync('data/policy-news.json') ? JSON.parse(readFileSync('data/policy-news.json', 'utf-8')) : [], policyNews)));
      if (press) writeFileSync('data/press.json', json(press));
      if (companyNews) writeFileSync('data/company-news.json', json(companyNews));
      if (disclosures) writeFileSync('data/disclosures.json', json(disclosures));
      writeFileSync('data/raw.json', json(raw));
      // 상호를 바꿔 합친 회사: 옛 id에 묶인 테마·위험요소 등을 남은 id로 옮긴다
      if (moves && Object.keys(moves).length) console.log(`renamed companies joined: ${Object.keys(moves).length}, moved entries: ${moveIds(moves)}`);
      writeFileSync('data/unmatched.json', json(unmatched));
      // 일정 변경 기록: 지난 수집과 비교해 가까운 일정이 옮겨진 것을 쌓는다 (홈에 '일정 변경' 표시)
      try {
        const old = existsSync('data/ipo.json') ? JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as typeof ipo : [];
        const log = existsSync('data/schedule-changes.json') ? JSON.parse(readFileSync('data/schedule-changes.json', 'utf-8')) as ScheduleChange[] : [];
        const now = new Date(), today = todayKst(now);
        const found = detectScheduleChanges(old, ipo, now.toISOString(), today);
        writeFileSync('data/schedule-changes.json', json(mergeScheduleChanges(log, found, today)));
        if (found.length) console.log(`일정 변경 ${found.length}건: ${found.map(c => `${c.name} ${c.field} ${c.from}→${c.to}`).join(', ')}`);
      } catch (e) { console.warn('schedule changes skipped:', (e as Error).message); }
      writeFileSync('data/ipo.json', json(ipo));
      writeFileSync('data/meta.json', json(meta));   // 마지막에 써서, 중간에 멈추면 갱신 시각이 바뀌지 않는다
    },
    now: () => new Date(),
    from,
    pricesFrom: '2016-01-01',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const from = addDays(todayKst(), -730);
  process.exitCode = await runCollect(fileDeps(from));
}
