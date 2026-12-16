import * as cheerio from 'cheerio';
import type { Market, ReviewOutcome } from '../../src/lib/types';
import { parseNumber, parseDateOpt, parseRange } from '../parse';
import type { KindFinancials } from './types';
import type { KindPreReview, KindOffering, KindPriceResult } from './types';

export const KIND_BASE = 'https://kind.krx.co.kr';

const MARKET: Record<string, Market> = { '유가증권': 'KOSPI', '코스닥': 'KOSDAQ', '코넥스': 'KONEX' };
const OUTCOME: Record<string, ReviewOutcome | undefined> = {
  '청구서접수': undefined, '심사승인': 'approved', '상장승인': 'approved', '심사미승인': 'rejected',
  '심사철회': 'withdrawn', '공모철회': 'withdrawn', '상장철회': 'withdrawn', '승인효력기간만료': 'withdrawn',
};

function fail(what: string): never { throw new Error(`KIND layout changed: ${what}`); }

/** 응답의 '전체 N건' */
export function kindTotal(html: string): number {
  const total = Number(/전체\s*<em>([\d,]+)<\/em>\s*건/.exec(html)?.[1]?.replace(/,/g, '') ?? NaN);
  if (!Number.isFinite(total)) fail('total count not found');
  return total;
}

/** 표 머리글(summary 속성 또는 thead)에 필수 열이 다 있는지, 행 수가 '전체 N건'과 맞는지 검사하고 데이터 행을 돌려준다 */
function rowsOf(html: string, required: string[], minCells: number) {
  const $ = cheerio.load(html);
  const table = $('table.list').first();
  if (!table.length) fail('table not found');
  // 머리글이 서버에서 채워져 오면 그것을, 스크립트로 채우는 화면이면 summary 속성을 본다
  const ths = table.find('thead th');
  const header = ths.length ? ths.text().replace(/\s+/g, '') : (table.attr('summary') ?? '').replace(/\s+/g, '');
  for (const col of required) if (!header.includes(col.replace(/\s+/g, ''))) fail(`missing column ${col}`);
  const total = kindTotal(html);
  const rows = table.find('tbody tr').toArray().filter(tr => $(tr).find('td').length >= minCells);
  // 여러 쪽이면 한 쪽의 행 수는 전체보다 적다. 합계가 전체와 맞는지는 fetchKindAll이 검사한다
  if (rows.length > total || (total > 0 && rows.length === 0)) fail(`rows ${rows.length} vs total ${total}`);
  return { $, rows };
}

const cellTexts = ($: cheerio.CheerioAPI, tr: unknown) =>
  $(tr as never).find('td').toArray().map(td => $(td).text().replace(/\s+/g, ' ').trim());
const marketOf = ($: cheerio.CheerioAPI, tr: unknown): Market | undefined =>
  MARKET[$(tr as never).find('td').first().find('img').attr('alt') ?? ''];
const nameOf = ($: cheerio.CheerioAPI, tr: unknown) => {
  const td = $(tr as never).find('td').first();
  return (td.attr('title') ?? td.text()).replace(/\s+/g, ' ').trim();
};
const splitList = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

export function parseKindPreReviews(html: string): KindPreReview[] {
  const { $, rows } = rowsOf(html, ['회사명', '상장유형', '청구일', '결과확정일', '심사결과', '상장주선인'], 6);
  return rows.map(tr => {
    const c = cellTexts($, tr);
    const market = marketOf($, tr) ?? fail(`unknown market on ${c[0]}`);
    const resultKey = c[4].replace(/\s/g, '');
    if (!(resultKey in OUTCOME)) fail(`unknown review result ${c[4]}`);
    const bizProcNo = /fnDetailView\('(\d+)'\)/.exec($(tr).attr('onclick') ?? '')?.[1];
    return {
      name: nameOf($, tr), market, preReviewFiled: parseDateOpt(c[2]) ?? fail('missing 청구일'),
      reviewResult: parseDateOpt(c[3]), outcome: OUTCOME[resultKey], resultRaw: c[4], typeHint: c[1],
      underwriters: splitList(c[5]),
      kindUrl: bizProcNo ? `${KIND_BASE}/listinvstg/listinvstgcom.do?method=searchListInvstgCorpDetail&bizProcNo=${bizProcNo}` : undefined,
    };
  });
}

export function parseKindOfferings(html: string): KindOffering[] {
  const { $, rows } = rowsOf(html, ['회사명', '신고서제출일', '수요예측일정', '청약일정', '납입일', '공모금액', '상장예정일'], 9);
  return rows.map(tr => {
    const c = cellTexts($, tr);
    const [dfS, dfE] = parseRange(c[2]);
    const [subS, subE] = parseRange(c[3]);
    const amount = parseNumber(c[6]);
    return {
      name: nameOf($, tr), market: marketOf($, tr), registrationFiled: parseDateOpt(c[1]) ?? fail('missing 신고서제출일'),
      demandForecastStart: dfS, demandForecastEnd: dfE, subscriptionStart: subS, subscriptionEnd: subE,
      finalPrice: parseNumber(c[5]), amountKrw: amount === undefined ? undefined : amount * 1_000_000,
      listing: parseDateOpt(c[7]), underwriters: splitList(c[8]),
    };
  });
}

export function parseKindPrices(html: string): KindPriceResult[] {
  const { $, rows } = rowsOf(html, ['회사명', '상장일', '공모가', '시가', '종가'], 9);
  const latestDate = html.match(/최근거래일\s*\((\d{4}-\d{2}-\d{2})\)/)?.[1];
  return rows.map(tr => {
    const c = cellTexts($, tr);
    const n = (i: number) => { const v = parseNumber(c[i]); return v ? v : undefined; };  // 0 = 아직 없음
    const isur = $(tr).find('td').first().attr('onclick')?.match(/fnDetailView\('([0-9A-Z]{5})'/)?.[1];
    const out: KindPriceResult = { name: c[0], listing: parseDateOpt(c[2]) ?? fail('missing 상장일'), firstDayClose: n(7),
      stockCode: isur ? `${isur}0` : undefined,
      adjOfferPrice: n(4) && n(3) && n(4) !== n(3) ? n(4) : undefined,
      month1: n(9), month3: n(11), month6: n(13), year1: n(15), latest: n(17), latestDate };
    if (!out.latest) delete out.latestDate;
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as unknown as KindPriceResult;
  });
}

/** 예비심사 상세: 청구 때 낸 최근 사업연도 실적 (단위 백만원) */
export function parseKindPreReviewDetail(html: string): KindFinancials {
  const $ = cheerio.load(html);
  const field = new Map<string, string>();
  $('th').each((_, th) => { field.set($(th).text().replace(/\s/g, ''), $(th).next('td').text().replace(/\s+/g, ' ').trim()); });
  if (!field.has('매출액(수익)') || !field.has('순이익')) fail('pre-review detail has no 매출액/순이익');
  const won = (k: string) => parseNumber(field.get(k)?.replace(/\(백만원\)/, ''));
  const text = (k: string) => field.get(k) || undefined;
  const num = (k: string) => parseNumber(field.get(k)?.replace(/명|원|주|%/g, ''));
  const out: KindFinancials = { industry: text('업종'), revenue: won('매출액(수익)'),
    pretaxIncome: won('법인세차감전계속사업이익'), netIncome: won('순이익'), equity: won('자기자본'),
    ceo: text('대표이사'), phone: text('대표전화'), homepage: text('홈페이지'), companyType: text('기업구분'),
    address: text('본점소재지'), mainProducts: text('주요제품'), founded: parseDateOpt(field.get('설립일')),
    employees: num('종업원수'), largestHolder: text('최대주주'), largestHolderPct: num('최대주주지분율'),
    faceValue: num('주당액면가'), auditor: text('감사인'), listingShares: num('상장(예정)주식수'), offerShares: num('공모(예정)주식수') };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as KindFinancials;
}

// ---- 네트워크 (얇게) ----
import { fetchText } from '../http';

const PAGE = 100;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

async function kindPost(path: string, form: Record<string, string>): Promise<string> {
  const url = `${KIND_BASE}${path}`;
  return fetchText(url, { minIntervalMs: 2000, retries: 3, init: {
    method: 'POST', body: new URLSearchParams(form).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'User-Agent': UA, Referer: url },
  } });
}

/** 모든 쪽을 받아 파싱하고, 받은 행 수가 '전체 N건'과 같은지 확인한다 */
async function fetchKindAll<T>(path: string, form: Record<string, string>, parse: (h: string) => T[]): Promise<T[]> {
  const out: T[] = [];
  let total = Infinity;
  for (let page = 1; out.length < total; page++) {
    const html = await kindPost(path, { ...form, currentPageSize: String(PAGE), pageIndex: String(page) });
    total = kindTotal(html);
    const rows = parse(html);
    if (total > 0 && rows.length === 0) fail(`page ${page} empty before reaching total ${total}`);
    out.push(...rows);
    if (total === 0) break;
  }
  if (out.length !== total) fail(`rows ${out.length} vs total ${total}`);
  return out;
}

export const fetchKindPreReviews = (from: string, to: string) =>
  fetchKindAll('/listinvstg/listinvstgcom.do', {
    method: 'searchListInvstgCorpSub', forward: 'listinvstgcom_sub', orderMode: '2', orderStat: 'D', marketType: '',
    listTypeArrStr: '01|02|03|04|05|06|07|', invstgRsltArrStr: '01|02|03|04|05|08|07|06|',
    searchCorpName: '', fromDate: from, toDate: to,
  }, parseKindPreReviews);

export const fetchKindOfferings = (from: string, to: string) =>
  fetchKindAll('/listinvstg/pubofrprogcom.do', {
    method: 'searchPubofrProgComSub', forward: 'pubofrprogcom_sub', orderMode: '1', orderStat: 'D', marketType: '',
    searchCorpName: '', fromDate: from, toDate: to,
  }, parseKindOfferings);

/** 예비심사 상세 화면 (GET) */
export const fetchKindPreReviewDetail = async (url: string) =>
  parseKindPreReviewDetail(await fetchText(url, { minIntervalMs: 2000, retries: 3, init: { headers: { 'User-Agent': UA, Referer: url } } }));

/** 상장일 기준, 한 번에 3년 이내만 조회된다 */
export const fetchKindPrices = (from: string, to: string) =>
  fetchKindAll('/listinvstg/pubprcCmpStkprcByIssue.do', {
    method: 'pubprcCmpStkprcByIssueSub', forward: 'pubprcCmpStkprcByIssue_sub', marketType: '',
    searchCorpName: '', fromDate: from, toDate: to,
  }, parseKindPrices);
