import * as cheerio from 'cheerio';
import type { AllotmentGroup, Allotment, AnnualStatement, ListingTrack, Valuation } from '../../src/lib/types';

export const plain = (xml: string) => xml.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const num = (s?: string) => (s === undefined ? undefined : Number(s.replace(/,/g, '')));
const last = <T,>(xs: T[]) => xs.at(-1);

export interface OfferingTerms {
  allotment?: Allotment;
  /** 청약증거금률 (%) */
  depositRate?: { institution?: number; retail?: number };
  refundDate?: string;
  /** 상장 트랙. 회사 자신을 가리키는 문구로만 판단한다 (규정 인용문의 '기술성장기업'은 무시) */
  track?: ListingTrack;
  /** 공모가 산정 요약표 (정정 후) */
  valuation?: Valuation;
}

const METHOD = '(PER|EV\\/EBITDA|PSR|PBR|EV\\/Sales)';
const PEER = '(?:유사기업|유사회사|비교회사|비교기업|비교대상회사|비교대상기업)';
const toNum = (x?: string) => (x ? Number(x.replace(/,/g, '')) : undefined);
const lastOf = (t: string, re: RegExp) => [...t.matchAll(re)].at(-1);
function build(model: string, o: { basis?: string; multiple?: string; perShare?: string; d?: RegExpMatchArray | null }): Valuation {
  const v: Valuation = { model };
  if (o.basis) v.basis = o.basis;
  if (o.multiple) v.multiple = toNum(o.multiple);
  if (o.perShare) v.perShare = toNum(o.perShare);
  if (o.d) { const a = Number(o.d[1]), b = Number(o.d[2]); v.discount = [Math.min(a, b), Math.max(a, b)]; }
  return v;
}

/** 공모가 산정 요약표(2024년쯤부터)로 읽고, 없으면 예전 신고서 문구로 읽는다. 정정 전·후가 함께 실리면 마지막 것 */
export function parseValuation(t: string): Valuation | undefined {
  const at = lastOf(t, /공모가\s*산정\s*요약표/g)?.index;
  return at === undefined ? parseOldValuation(t) : parseSummaryTable(t.slice(at, at + 4000));
}

function parseSummaryTable(seg: string): Valuation | undefined {
  const model = seg.match(/평가모형\s+(.+?)\s+적용\s*재무수치/)?.[1].trim();
  if (!model) return undefined;
  const basis = seg.match(/적용\s*재무수치\s+(.+?)\s+적용\s*산식/)?.[1].trim();
  // 배수: '유사기업 EV/EBITDA 배 17.89'(단위 칸이 앞), '비교회사 PER 37.17배', '유사기업 PER 27.39'(단위 없음), '유사기업 PBR 1.31x'.
  // 적용산식의 'PER(②) ÷'는 숫자가 없어 걸리지 않는다
  // '유사기업의 PER 25.98배'처럼 '의'가 붙거나, '배 19.87.'처럼 숫자 뒤에 마침표가 붙기도 한다
  const mm = seg.match(new RegExp(PEER + '\\s*(?:의\\s*)?(?:평\\s*균\\s*)?(?:적용\\s*)?[A-Za-z/]+\\s*(?:\\(배\\)\\s*)?(?:\\([①-⑩]\\))?\\s*(?:배\\s+([\\d,]*\\d(?:\\.\\d+)?)|([\\d.,]*\\d)\\s*(?:배|x|X)?)'));
  // 주당 평가가액: '…[(①×②-③+④)÷⑤] 원 6,950' 또는 '주당 평가 가액 23,076원'. 참고사항 칸의 '주당 평가가액 산출'은 숫자가 바로 오지 않아 건너뛴다
  const pm = seg.match(/주당\s*평가\s*가액\s*(?:\[[^\]]*\])?\s*(?:원\s+([\d,]+)|([\d,]+)\s*원)/);
  // 할인율: '할인율 % 17.99% ~ 32.37%', '주당 평가가액에 대한 할인율 31.96% ~ 23.73%', '할인율* 40.65%~24.28%'
  const d = seg.match(/할인율\s*\*?\s*(?:%\s*)?([\d.]+)\s*%\s*~\s*([\d.]+)\s*%/);
  return build(model, { basis, multiple: mm?.[1] ?? mm?.[2], perShare: pm?.[1] ?? pm?.[2], d });
}

/** 요약표 전 신고서(2021~2023): '상기 PER Valuation 결과', '적용 PER (H) 22.51 배', '유사회사 평균 PER(배) (E) 28.85',
 *  '주당 평가가액 19,379원 평가액 대비 할인율 32.9% ~ 43.2%'. 방법 이름이 없으면 읽지 않는다 */
function parseOldValuation(t: string): Valuation | undefined {
  const named = lastOf(t, new RegExp('상기\\s*' + METHOD + '\\s*(?:Valuation|상대가치|방식|평가)', 'g'))?.[1];
  // '적용 EV/EBITDA 거래배수 42.0x'(일진하이솔루스), '당기순이익 평균 PER 27.54배'(문장 속, 이노시뮬레이션)
  const mm = lastOf(t, new RegExp('(?:적용|' + PEER + '\\s*평균)\\s*' + METHOD + '\\s*(?:(?:거래\\s*)?배수\\s*)?(?:\\(배\\)\\s*)?(?:\\([A-Z]\\)\\s*)?(\\d+(?:\\.\\d+)?)\\s*(?:배|x)?', 'g'))
    ?? lastOf(t, new RegExp('평균\\s*' + METHOD + '\\s*(\\d+(?:\\.\\d+)?)\\s*배', 'g'));
  const model = named ?? mm?.[1];
  if (!model) return undefined;
  const perShare = lastOf(t, /주당\s*평가\s*가액\s*([\d,]+)\s*원\s*평가액\s*대비\s*할인율/g)?.[1]
    ?? lastOf(t, /주당\s*평가\s*가액\s*(?:은|는)?\s*(?:\([A-Z]\)\s*(?:=[^원\d]{0,30})?)?\s*([\d,]+)\s*원/g)?.[1];
  const d = lastOf(t, /평가액\s*대비\s*할인율\s*(?:주\s*\d\)\s*)?([\d.]+)\s*%\s*~\s*([\d.]+)\s*%/g)
    ?? lastOf(t, /평가\s*가?액\s*대비\s*([\d.]+)\s*%\s*~\s*([\d.]+)\s*%\s*할인/g);
  return build(model, { multiple: mm?.[1] === model ? mm[2] : undefined, perShare, d });
}

const TRACKS: [ListingTrack, RegExp][] = [
  // 사업모델·성장성 추천은 회사 자신을 가리킬 때만 (신고서의 '유형별 외형요건 비교표' 칸 이름은 무시)
  ['bizmodel', /(당사|회사)[^.]{0,60}사업모델\s*특례/],
  ['growth', /(당사|회사)[^.]{0,60}성장성\s*추천|상장주선인의\s*성장성\s*추천을\s*받|성장성\s*추천\s*특례로/],
  ['tech', /기술성장\s*기업에\s*해당(?!\s*(하지|되지|하는|되는|사항|여부))|(당사|회사)는\s*기술(특례상장|성장)기업(?!에\s*해당\s*(하지|되지))|기술평가\s*특례기업으로서|기술특례\s*상장\s*기업으로|기술성\s*평가\s*특례|당사[는가]?[^.]{0,60}(기술성장\s*특례|기술평가\s*특례|혁신기술기업|기술성장\s*기업으로서)/],
  // 기술특례 신고서에도 '이익미실현기업' 규정 문구가 흔해서 기술특례 뒤에 본다
  ['unprofitable', /당사[는가]?[^.]{0,30}이익미실현|이익미실현\s*기업\s*(상장\s*)?(요건|특례)으로/],
];
/** 특례 문구가 없으면 일반. 공모·상장 이야기가 없는 문서는 판단하지 않는다 */
export function detectTrack(text: string): ListingTrack | undefined {
  return TRACKS.find(([, re]) => re.test(text))?.[0] ?? (/공모|상장/.test(text) ? 'general' : undefined);
}

const GROUP = /(우리사주조합|기관투자자(?:(?!일반(?:청약자|투자자)|우리사주)[^:]){0,60}|일반(?:청약자|투자자))\s*:\s*총\s*공모주식의\s*([\d.]+)\s*%\s*(?:~\s*([\d.]+)\s*%)?\s*\(\s*([\d,]+)\s*주\s*(?:~\s*([\d,]+)\s*주)?\s*\)/g;

/** '청약대상자 유형별 공모대상 주식수' 표의 줄: 기관투자자 1,220,000주 69.32% */
const GROUP_ROW = /(우리사주조합|기관투자자|일반(?:청약자|투자자))\s*(?:\([^)]{0,60}\)\s*)?([\d,]+)\s*주\s*\|?\s*([\d.]+)\s*%/g;
const groupOf = (s: string) => (s.startsWith('우리사주') ? 'employee' : s.startsWith('기관') ? 'institution' : 'retail') as keyof Allotment;

/** 2016~2018년 서식의 줄: 일반투자자 300,000주(20.0%) */
const GROUP_PAREN = /(우리사주조합|기관투자자|일반(?:청약자|투자자))\s*(?:\(?주\s*\d\)\)?\s*)?([\d,]+)\s*주?\s*\(\s*([\d.]+)\s*%\s*\)/g;
/** 범위로 적은 표의 줄: 일반청약자 1,600,000주~ 1,920,000주 25.0%~ 30.0% */
const GROUP_RANGE = /(우리사주조합|기관투자자|일반(?:청약자|투자자))\s*(?:\([^)]{0,60}\)\s*)?([\d,]+)\s*주\s*~\s*([\d,]+)\s*주\s*\|?\s*([\d.]+)\s*%\s*~\s*([\d.]+)\s*%/g;
/** 빠진 몫이 있는 회사를 다시 읽을 때: 문장과 두 가지 표에서, 주식수가 총 공모주식수와 비율대로 맞는 값만 모은다. 합이 100%가 안 되면 쓰지 않는다 */
export function wholeAllotment(xml: string, total?: number, had: Allotment = {}): Allotment | undefined {
  const t = plain(xml), known = Object.values(had).filter(g => g!.pct[1] > 1).map(g => Math.round(g!.shares[1] / g!.pct[1] * 100));
  type Pair = [number, number];
  const one = (all: number, wordsFirst: boolean): Allotment | undefined => {
    const out: Allotment = {}, share = (n: number) => n / all * 100, fits = (n: number, pct: number) => Math.abs(share(n) - pct) < 0.6;
    const add = (label: string, p: Pair, n: Pair, onlyIfMissing = false) => {
      const k = groupOf(label);
      if (!fits(n[0], p[0]) || !fits(n[1], p[1]) || (onlyIfMissing && out[k])) return;
      out[k] = { pct: p.map((x, i) => (Math.abs(share(n[i]) - x) < 0.15 ? x : Math.round(share(n[i]) * 10) / 10)) as Pair, shares: n };
    };
    for (const m of t.matchAll(GROUP_PAREN)) add(m[1], [Number(m[3]), Number(m[3])], [num(m[2])!, num(m[2])!]);
    for (const m of t.matchAll(GROUP_ROW)) add(m[1], [Number(m[3]), Number(m[3])], [num(m[2])!, num(m[2])!]);
    for (const m of t.matchAll(GROUP_RANGE)) add(m[1], [Number(m[4]), Number(m[5])], [num(m[2])!, num(m[3])!]);
    for (const m of t.matchAll(GROUP)) add(m[1], [Number(m[2]), Number(m[3] ?? m[2])], [num(m[4])!, num(m[5] ?? m[4])!], !wordsFirst);
    for (const k of ['employee', 'institution', 'retail'] as const) { const g = had[k]; if (g && !out[k] && fits(g.shares[1], g.pct[1])) out[k] = g; }
    const sum = (i: 0 | 1) => Object.values(out).reduce((x, g) => x + g!.pct[i], 0);
    return out.institution && out.retail && sum(0) < 101 && sum(1) > 99 ? out : undefined;
  };
  for (const all of [total, ...known]) if (all) { const a = one(all, true) ?? one(all, false); if (a) return a; }
  return undefined;
}

/** 증권신고서·투자설명서 본문의 그룹별 배정, 청약증거금률, 환불일. 정정 전·후가 함께 실리면 마지막(정정 후)을 쓴다 */
export function parseOfferingTerms(xml: string): OfferingTerms {
  const t = plain(xml);
  const allotment: Allotment = {};
  for (const m of t.matchAll(GROUP)) {
    const key = groupOf(m[1]);
    const g: AllotmentGroup = { pct: [Number(m[2]), Number(m[3] ?? m[2])], shares: [num(m[4])!, num(m[5] ?? m[4])!] };
    allotment[key] = g;
  }
  const row: Allotment = {};
  for (const m of t.matchAll(GROUP_ROW)) row[groupOf(m[1])] = { pct: [Number(m[3]), Number(m[3])], shares: [num(m[2])!, num(m[2])!] };
  for (const k of ['employee', 'institution', 'retail'] as const) if (!allotment[k] && row[k]) allotment[k] = row[k];   // 문장으로 못 읽은 몫만 표에서
  const dep = last([...t.matchAll(/청약증거금\S*\s*기관투자자\s*([\d.]+)\s*%\s*일반청약자\s*([\d.]+)\s*%/g)]);
  const ref = last([...t.matchAll(/환불[^.]{0,40}?(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/g)]);
  const out: OfferingTerms = {};
  const track = detectTrack(t);
  if (track) out.track = track;
  const valuation = parseValuation(t);
  if (valuation) out.valuation = valuation;
  if (Object.keys(allotment).length) out.allotment = allotment;
  if (dep) out.depositRate = { institution: Number(dep[1]), retail: Number(dep[2]) };
  if (ref) out.refundDate = `${ref[1]}-${ref[2].padStart(2, '0')}-${ref[3].padStart(2, '0')}`;
  return out;
}

const ROWS: [keyof AnnualStatement, RegExp][] = [
  ['currentAssets', /^유동자산/], ['assets', /^자산(?:총계|합계)/], ['currentLiabilities', /^유동부채/], ['liabilities', /^부채(?:총계|합계)/],
  ['capital', /^자본금/], ['equity', /^자본(?:총계|합계)/], ['revenue', /^(매출액|영업수익|수익\(매출액\)|매출$|매출및지분법)/],
  ['operatingIncome', /^영업(?:이익|손실|손익)/], ['netIncome', /^(?:연결)?(?:당기|분기|반기)(?:\(?(?:당기|분기|반기)\)?)?순(?:이익|손실|손익)/],
];
const UNIT: Record<string, number> = { 원: 1e6, 천원: 1e3, 백만원: 1 };

/** 금액 칸: "(1,234)"·"△1,234"는 음수, "-"는 없음 */
function amount(s: string, div: number): number | undefined {
  const neg = /^\(.*\)$|^△|^-\s*\d/.test(s);
  const v = s.replace(/[(),△\s-]/g, '');
  if (!/^\d+(\.\d+)?$/.test(v)) return undefined;
  return Math.round((neg ? -1 : 1) * Number(v) / div);
}

/** 회사 자신의 '요약재무정보' 항목. 신고서 앞쪽(투자위험, 인수인의 의견)에는 비교회사와 거래처의 재무표가 먼저 나온다 */
function summarySection(xml: string): string | undefined {
  const heads = [...xml.matchAll(/<TITLE\b[^>]*>([\s\S]*?)<\/TITLE>/gi)];
  if (!heads.length) return xml;
  const i = heads.findIndex(m => /요약(?:연결|별도)?재무(?:정보|제표|사항)/.test(m[1].replace(/<[^>]+>|&nbsp;|\s/g, '')));
  return i < 0 ? undefined : xml.slice(heads[i].index!, heads[i + 1]?.index ?? undefined);
}
const lines = (html: string): string[] => html.replace(/<BR\s*\/?>|<\/P>|&cr;/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);

/** 회사의 요약재무정보 (연결이 먼저 나오면 연결). 사업연도 열만, 최근 연도부터, 백만원. 자산이 부채와 자본의 합과 다른 해는 버린다.
 *  interim: true 이면 맨 앞에 분기·반기 열도 넣는다 (최근 주식수 계산용) */
export function parseSummaryFinancials(xml: string, opts: { interim?: boolean } = {}): AnnualStatement[] | undefined {
  const sec = summarySection(xml);
  if (!sec) return undefined;
  let unit: string | undefined, out: AnnualStatement[] | undefined, width = 0;
  for (const m of sec.matchAll(/<TABLE\b[\s\S]*?<\/TABLE>/gi)) {
    const flat = (t: string) => t.replace(/<[^>]+>|&nbsp;|&cr;/gi, ' ');
    const raw = [...m[0].matchAll(/<TR\b[^>]*>([\s\S]*?)<\/TR>/gi)].map(r => [...r[1].matchAll(/<T[DHEU]\b[^>]*>([\s\S]*?)<\/T[DHEU]>/gi)].map(c => lines(c[1])));
    const u = [...`${flat(sec.slice(Math.max(0, m.index! - 1500), m.index!)).slice(-260)} ${raw.slice(0, 3).flat(2).join(' ')}`.matchAll(/단위\s*[:：]?\s*([^\s),\]]+)|\((백만원|천원|원)\)/g)].at(-1);
    if (u) unit = u[1] ?? u[2];
    // 여러 줄을 한 칸에 적은 줄은 나눈다. 이름과 값의 줄 수가 다르면 첫 줄만 믿는다
    const rows = raw.flatMap((r): string[][] => {
      const n = r[0]?.length ?? 0;
      if (n < 2 || !r.slice(1).some(c => c.length > 1 && /\d/.test(c[1]))) return [[(r[0] ?? []).join(''), ...r.slice(1).map(c => c.join(' '))]];
      const same = r.slice(1).every(c => c.length === n);
      return same ? r[0].map((l, k) => [l, ...r.slice(1).map(c => c[k])]) : [[r[0][0], ...r.slice(1).map(c => c[0] ?? '')]];
    });
    const label = (r: string[]) => (r[0] ?? '').replace(/[\s[\]ㆍ·・\-Ⅰ-Ⅻ]|^[IVX]+\.|^\d+\.|<|>|&lt;|&gt;/g, '');
    const bs = rows.findIndex(r => /^자산(총계|합계)|^자산의?총계/.test(label(r)));
    if (out && bs >= 0) break;   // 두 번째 재무상태표(별도)부터는 보지 않는다
    if (bs < 0 && !out) continue;
    const div = unit ? UNIT[unit] : undefined;
    if (!div) return undefined;
    if (!out) {
      width = rows[bs].length - 1;
      const heads = rows.slice(0, bs).filter(r => r.length >= width && !/\d,\d{3}/.test(r.join(' ')));
      const cols = Array.from({ length: width }, (_, k) => heads.map(r => r[r.length - width + k] ?? '').join(' '));
      out = cols.map((h): AnnualStatement => {
        const y = /(20\d\d)/.exec(h), months = [...h.matchAll(/20\d\d\s*[년.\-/]\s*(\d{1,2})/g)].map(x => Number(x[1]));
        return { year: y ? Number(y[1]) : 0, ...(/분기|반기/.test(h) || (months.length && months.at(-1) !== 12) ? { interim: true } : {}) };
      });
    }
    for (const [key, re] of ROWS) {
      const row = rows.find(r => r.length === width + 1 && re.test(label(r)));
      if (row) out.forEach((st, k) => { if (st[key as 'assets'] === undefined) { const v = amount(row[k + 1].split(' ')[0] === row[k + 1] ? row[k + 1] : row[k + 1].replace(/\s/g, ''), div); if (v !== undefined) (st as unknown as Record<string, number>)[key] = v; } });
    }
    if (out.some(st => st.revenue !== undefined || st.netIncome !== undefined)) break;
  }
  const good = out?.filter(st => st.year && (opts.interim || !st.interim) && !(st.assets !== undefined && st.liabilities !== undefined && st.equity !== undefined && Math.abs(st.assets - st.liabilities - st.equity) > Math.max(3, st.assets * .005)));
  return good?.length ? good.sort((a, b) => b.year - a.year || Number(!!b.interim) - Number(!!a.interim)) : undefined;
}

/** 정정 문서(발행조건확정 등)에 공모가 산정 요약표가 없어 배수·주당 평가가액이 빠지면 처음 신고서 값으로 채운다 (같은 평가모형일 때만) */
export function fillValuation(latest?: Valuation, first?: Valuation): Valuation | undefined {
  if (!latest) return first;
  if (!first || first.model.replace(/\s/g, '') !== latest.model.replace(/\s/g, '')) return latest;
  const out: Valuation = { ...latest };
  if (out.basis == null && first.basis != null) out.basis = first.basis;
  if (out.multiple == null && first.multiple != null) out.multiple = first.multiple;
  if (out.perShare == null && first.perShare != null) out.perShare = first.perShare;
  if (out.discount == null && first.discount != null) out.discount = first.discount;
  return { model: out.model, ...(out.basis != null ? { basis: out.basis } : {}), ...(out.multiple != null ? { multiple: out.multiple } : {}), ...(out.perShare != null ? { perShare: out.perShare } : {}), ...(out.discount ? { discount: out.discount } : {}) };
}
