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

/** 공모가 산정 요약표: 평가모형, 적용 재무수치, 유사기업 배수, 주당 평가가액, 할인율. 정정 전·후가 함께 실리면 마지막 표 */
export function parseValuation(t: string): Valuation | undefined {
  const at = [...t.matchAll(/공모가\s*산정\s*요약표/g)].at(-1)?.index;
  if (at === undefined) return undefined;
  const seg = t.slice(at, at + 4000);
  const model = seg.match(/평가모형\s+(.+?)\s+적용\s*재무수치/)?.[1].trim();
  if (!model) return undefined;
  const basis = seg.match(/적용\s*재무수치\s+(.+?)\s+적용\s*산식/)?.[1].trim();
  // 배수: '유사기업 EV/EBITDA 배 17.89'(단위 칸이 앞) 또는 '비교회사 PER 37.17배'(숫자 뒤). 적용산식의 'PER(②) ÷'는 숫자가 없어 걸리지 않는다
  const PEER = '(?:유사기업|유사회사|비교회사|비교기업|비교대상회사|비교대상기업)\\s*(?:평균\\s*)?(?:적용\\s*)?[A-Za-z/]+\\s*(?:\\([①-⑩]\\))?\\s*';
  const mm = seg.match(new RegExp(PEER + '(?:배\\s+([\\d.,]+)|([\\d.,]+)\\s*배)'));
  const multiple = mm?.[1] ?? mm?.[2];
  // 주당 평가가액: '…[(①×②-③+④)÷⑤] 원 6,950' 또는 '주당 평가 가액 23,076원'. 참고사항 칸의 '주당 평가가액 산출'은 숫자가 바로 오지 않아 건너뛴다
  const pm = seg.match(/주당\s*평가\s*가액\s*(?:\[[^\]]*\])?\s*(?:원\s+([\d,]+)|([\d,]+)\s*원)/);
  const perShare = pm?.[1] ?? pm?.[2];
  // 할인율: '할인율 % 17.99% ~ 32.37%' 또는 '주당 평가가액에 대한 할인율 31.96% ~ 23.73%'
  const d = seg.match(/할인율\s*(?:%\s*)?([\d.]+)\s*%\s*~\s*([\d.]+)\s*%/);
  const v: Valuation = { model };
  if (basis) v.basis = basis;
  if (multiple) v.multiple = Number(multiple.replace(/,/g, ''));
  if (perShare) v.perShare = Number(perShare.replace(/,/g, ''));
  if (d) { const a = Number(d[1]), b = Number(d[2]); v.discount = [Math.min(a, b), Math.max(a, b)]; }
  return v;
}

const TRACKS: [ListingTrack, RegExp][] = [
  // 사업모델·성장성 추천은 회사 자신을 가리킬 때만 (신고서의 '유형별 외형요건 비교표' 칸 이름은 무시)
  ['bizmodel', /(당사|회사)[^.]{0,60}사업모델\s*특례/],
  ['growth', /(당사|회사)[^.]{0,60}성장성\s*추천|상장주선인의\s*성장성\s*추천을\s*받|성장성\s*추천\s*특례로/],
  ['tech', /기술성장\s*기업에\s*해당|(당사|회사)는\s*기술(특례상장|성장)기업|기술평가\s*특례기업으로서|기술특례\s*상장\s*기업으로|기술성\s*평가\s*특례|당사[는가]?[^.]{0,60}(기술성장\s*특례|기술평가\s*특례|혁신기술기업|기술성장\s*기업으로서)/],
  // 기술특례 신고서에도 '이익미실현기업' 규정 문구가 흔해서 기술특례 뒤에 본다
  ['unprofitable', /당사[는가]?[^.]{0,30}이익미실현|이익미실현\s*기업\s*(상장\s*)?(요건|특례)으로/],
];
/** 특례 문구가 없으면 일반. 공모·상장 이야기가 없는 문서는 판단하지 않는다 */
export function detectTrack(text: string): ListingTrack | undefined {
  return TRACKS.find(([, re]) => re.test(text))?.[0] ?? (/공모|상장/.test(text) ? 'general' : undefined);
}

const GROUP = /(우리사주조합|기관투자자[^:]{0,40}|일반청약자)\s*:\s*총\s*공모주식의\s*([\d.]+)\s*%\s*(?:~\s*([\d.]+)\s*%)?\s*\(\s*([\d,]+)\s*주\s*(?:~\s*([\d,]+)\s*주)?\s*\)/g;

/** 증권신고서·투자설명서 본문의 그룹별 배정, 청약증거금률, 환불일. 정정 전·후가 함께 실리면 마지막(정정 후)을 쓴다 */
export function parseOfferingTerms(xml: string): OfferingTerms {
  const t = plain(xml);
  const allotment: Allotment = {};
  for (const m of t.matchAll(GROUP)) {
    const key = m[1].startsWith('우리사주') ? 'employee' : m[1].startsWith('기관') ? 'institution' : 'retail';
    const g: AllotmentGroup = { pct: [Number(m[2]), Number(m[3] ?? m[2])], shares: [num(m[4])!, num(m[5] ?? m[4])!] };
    allotment[key] = g;
  }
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
  ['currentAssets', /^유동자산/], ['assets', /^자산총계/], ['currentLiabilities', /^유동부채/], ['liabilities', /^부채총계/],
  ['capital', /^자본금/], ['equity', /^자본총계/], ['revenue', /^(매출액|영업수익|수익\(매출액\))/],
  ['operatingIncome', /^영업(이익|손실)/], ['netIncome', /^당기순(이익|손실)/],
];
const UNIT: Record<string, number> = { 원: 1e6, 천원: 1e3, 백만원: 1 };

/** 금액 칸: "(1,234)"·"△1,234"는 음수, "-"는 없음 */
function amount(s: string, div: number): number | undefined {
  const neg = /^\(.*\)$|^△|^-\s*\d/.test(s);
  const v = s.replace(/[(),△\s-]/g, '');
  if (!/^\d+(\.\d+)?$/.test(v)) return undefined;
  return Math.round((neg ? -1 : 1) * Number(v) / div);
}

/** 요약재무정보 표 (자산총계·매출액이 있는 첫 표). 사업연도 열만, 최근 연도부터, 백만원.
 *  interim: true 이면 맨 앞에 분기·반기 열도 넣는다 (최근 주식수 계산용) */
export function parseSummaryFinancials(xml: string, opts: { interim?: boolean } = {}): AnnualStatement[] | undefined {
  const $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true } });
  for (const tb of $('table').toArray()) {
    const rows = $(tb).find('tr').toArray().map(tr => $(tr).find('td,th,te,tu').toArray().map(c => $(c).text().replace(/\s+/g, ' ').trim()));
    const labels = rows.map(r => (r[0] ?? '').replace(/\s/g, ''));
    if (!labels.some(l => /^자산총계/.test(l)) || !labels.some(l => /^(매출액|영업수익|수익\(매출액\))/.test(l))) continue;
    const before = $(tb).prevAll().slice(0, 4).text();
    const unit = /단위\s*:\s*(백만원|천원|원)/.exec(before + ' ' + rows.slice(0, 1).flat().join(' '))?.[1] ?? '원';
    const head = rows[0];
    const cols = head.map((h, i) => ({ i, year: Number(/(\d{4})/.exec(h)?.[1]), interim: /분기|반기/.test(h) }))
      .filter(c => c.i > 0 && c.year && (opts.interim || !c.interim));
    const out = cols.map(c => {
      const st: AnnualStatement = { year: c.year, ...(c.interim ? { interim: true } : {}) };
      for (const [key, re] of ROWS) {
        const row = rows.find((r, k) => re.test(labels[k]));
        const v = row?.[c.i] !== undefined ? amount(row[c.i], UNIT[unit]) : undefined;
        if (v !== undefined) (st as unknown as Record<string, number>)[key] = v;
      }
      return st;
    });
    return out.sort((a, b) => b.year - a.year || Number(!!b.interim) - Number(!!a.interim));
  }
  return undefined;
}
