import type { TrackBases } from './track-basis';
import type { IpoRecord, ListingTrack } from './types';

/** 증권신고서 투자위험요소 제목 (data/risks.json): b 사업위험, c 회사위험, e 기타위험 */
/** k: 제목이 아닌 위험요소 장 본문에서 찾은 특례 문구 (제목이 없던 옛 신고서용) */
export type RiskHeadings = { b: string[]; c: string[]; e: string[]; k?: ListingTrack };
export type RiskEntry = RiskHeadings | { none: true };

/** 위험 유형: 위에서부터 먼저 맞는 것 (자금 조달이 원재료 '조달'보다 먼저) */
const CATS: [string, RegExp][] = [
  ['기술특례·이익 미실현', /기술성장|기술특례|특례\s?(상장|적용)|이익\s?미실현/],
  ['관리종목·상장폐지', /관리\s?종목|상장\s?폐지/],
  ['자금 조달·공모자금', /자금\s?조달|공모\s?자금|추가\s?자금/],
  ['수익성·추정 실적', /수익성|추정\s?손익|추정\s?실적|적자|손실|성장성/],
  ['재무안정성·유동성', /재무\s?안정|유동성|차입|부채/],
  ['현금흐름', /현금\s?흐름/],
  ['매출채권·재고', /매출\s?채권|재고/],
  ['경기·전방산업', /경기|전방|업황|목표\s?시장|시장\s?성장|수요/],
  ['경쟁 심화', /경쟁/],
  ['매출처 편중', /편중|의존|매출처|거래처|고객|거래\s?관계/],
  ['원재료·공급망', /원재료|원자재|공급망|외주|조달|부품\s?수급/],
  ['정책·규제', /정책|규제|법규|법령|인허가|승인|정부\s?(지원|정책)/],
  ['지식재산권', /지적\s?재산|지식\s?재산|특허/],
  ['생산·설비·납기', /설비|증설|공장|생산\s?능력|시설\s?투자|납기|수주|양산|품질/],
  ['기술·제품 개발', /기술|연구\s?개발|개발|대체|진부화|임상|파이프라인/],
  ['신규·해외 사업', /신규\s?사업|신사업|해외|사업\s?확장|사업\s?다각화/],
  ['환경·안전', /환경|안전|화학/],
  ['핵심 인력', /인력|인재/],
  ['지배구조·경영권', /경영권|지배|최대주주|경영\s?(안정|독립)|독립성/],
  ['내부통제·공시', /내부\s?회계|내부\s?정보|공시|위법/],
  ['특수관계 거래', /특수\s?관계|관계\s?회사/],
  ['소송·분쟁', /소송|분쟁|우발/],
  ['환율', /환율|외환/],
  ['주식보상', /주식\s?보상|주식매수선택권/],
];

export function riskCategory(title: string): string {
  return CATS.find(([, re]) => re.test(title))?.[0] ?? '그 밖의 위험';
}

export interface RiskRow { category: string; count: number; share: number; examples: { id: string; name: string; title: string }[] }

/** 같은 제목인지 보는 열쇠: 띄어쓰기·기호와 끝의 "관련/에 따른/로 인한 위험"을 뺌 */
export function riskKey(title: string): string {
  return title.replace(/[\s·,.'"()\[\]\-]/g, '')
    .replace(/(에대한|에따른|에의한|으로인한|로인한|관련|등)?(위험|리스크|불확실성)$/, '')
    .replace(/(에대한|에따른|에의한|으로인한|로인한|관련)$/, '');
}

type Entry = { r: IpoRecord; titles: string[] };
function entries(records: IpoRecord[], risks: Record<string, RiskEntry>): Entry[] {
  const out: Entry[] = [];
  for (const r of records) {
    const h = risks[r.id];
    if (h && !('none' in h)) out.push({ r, titles: [...h.b, ...h.c] });
  }
  return out;
}

/** 회사 수별로 같은 제목을 센다 (한 회사가 두 번 써도 한 번) */
function keyCounts(es: Entry[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of es) for (const k of new Set(e.titles.map(riskKey))) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

/** 회사들이 신고서에 쓴 위험(사업·회사위험)을 유형별로: 쓴 회사 비율 순.
 *  예시는 since 이후 상장사에서 최근 순으로, 3곳 이상이 똑같이 쓴 공통 문구는 뺀다 */
export function riskBenchmark(records: IpoRecord[], risks: Record<string, RiskEntry>, since = '', maxExamples = Infinity): { companies: number; rows: RiskRow[] } {
  const es = entries(records, risks);
  const common = keyCounts(es);
  const by = new Map<string, Set<string>>();
  for (const e of es) for (const t of e.titles) {
    const cat = riskCategory(t);
    by.set(cat, (by.get(cat) ?? new Set()).add(e.r.id));
  }
  const ex = new Map<string, RiskRow['examples']>();
  const recent = es.filter(e => (e.r.dates.listing ?? '') >= since)
    .sort((a, b) => (b.r.dates.listing ?? '').localeCompare(a.r.dates.listing ?? '', 'ko'));
  for (const e of recent) {
    const used = new Set<string>();
    for (const t of e.titles) {
      const cat = riskCategory(t);
      const list = ex.get(cat) ?? [];
      if (used.has(cat) || list.length >= maxExamples || (common.get(riskKey(t)) ?? 0) >= 3) continue;
      used.add(cat); list.push({ id: e.r.id, name: e.r.name, title: t }); ex.set(cat, list);
    }
  }
  const companies = es.length;
  const rows = [...by].map(([category, ids]) => ({ category, count: ids.size, share: companies ? ids.size / companies : 0, examples: ex.get(category) ?? [] }));
  return { companies, rows: rows.sort((a, b) => b.count - a.count || a.category.localeCompare(b.category, 'ko')) };
}

export interface TitleRow { title: string; category: string; count: number; companies: { id: string; name: string }[] }

/** 고른 회사들이 쓴 위험 제목을 같은 제목끼리 묶어 쓴 회사 수 순으로 (2곳 이상만) */
export function themeTitles(records: IpoRecord[], risks: Record<string, RiskEntry>, limit = 20): TitleRow[] {
  const by = new Map<string, { titles: Map<string, number>; companies: { id: string; name: string }[] }>();
  for (const e of entries(records, risks)) {
    const seen = new Set<string>();
    for (const t of e.titles) {
      const k = riskKey(t);
      const g = by.get(k) ?? { titles: new Map<string, number>(), companies: [] as { id: string; name: string }[] };
      g.titles.set(t, (g.titles.get(t) ?? 0) + 1);
      if (!seen.has(k)) { seen.add(k); g.companies.push({ id: e.r.id, name: e.r.name }); }
      by.set(k, g);
    }
  }
  return [...by.values()].filter(g => g.companies.length >= 2).map(g => {
    const title = [...g.titles].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
    return { title, category: riskCategory(title), count: g.companies.length, companies: g.companies };
  }).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, 'ko')).slice(0, limit);
}

/** 특례 상장 신고서는 기타위험에 '기술성장기업 상장요건 적용 위험' 같은 제목을 거의 빠짐없이 쓴다.
 *  기술특례 문구를 이익미실현보다 먼저 본다 (기술특례 제목에도 '이익 미실현'이 흔함) */
const RISK_TRACKS: [ListingTrack, RegExp][] = [
  ['bizmodel', /사업\s?모델\s?특례/],
  ['growth', /성장성\s?추천/],
  ['tech', /기술\s?성장\s?(기업|특례)|기술\s?특례|기술성\s?평가|혁신\s?기술\s?기업|기술평가\s?특례/],
  ['unprofitable', /이익\s?미실현\s?기업/],
];
export function trackFromRisks(h: RiskHeadings): ListingTrack | undefined {
  const titles = [...h.b, ...h.c, ...h.e];
  return RISK_TRACKS.find(([, re]) => titles.some(t => re.test(t)))?.[0] ?? h.k;
}

/** 본문에서는 회사 자신을 가리키는 문장만 본다. 상장규정을 옮긴 '기술성장기업의 상장을 위하여' 같은 문구는 어느 신고서에나 있다 */
const SELF = '(당사|동사)[는은가]?\\s?[^.]{0,60}?';
const TEXT_TRACKS: [ListingTrack, RegExp][] = [
  ['bizmodel', new RegExp(`${SELF}사업\\s?모델\\s?특례`)],
  ['growth', new RegExp(`${SELF}성장성\\s?추천`)],
  ['tech', new RegExp(`${SELF}(기술\\s?성장\\s?기업|기술\\s?특례\\s?(상장\\s?)?기업)\\s?(으로|에\\s?해당|이며|입니다)`)],
  ['unprofitable', new RegExp(`${SELF}이익\\s?미실현\\s?기업`)],
];
export function trackFromText(text: string): ListingTrack | undefined {
  return TEXT_TRACKS.find(([, re]) => re.test(text))?.[0];
}

/** 신고서 문구로 찾은 트랙을 위험요소 제목으로 바로잡는다.
 *  특례 제목이 있으면 그 트랙, 위험요소를 읽었는데 특례 제목이 없으면 일반, 못 읽었으면 '일반'은 짐작이라 지운다 */
export function applyRiskTracks(records: IpoRecord[], risks: Record<string, RiskEntry>, basis: TrackBases = {}): IpoRecord[] {
  return records.map(r => {
    if (r.listingType !== 'general') return r;
    const b = basis[r.id];   // 신고서가 스스로 밝힌 문장
    if (b && 't' in b && (r.market !== 'KOSPI' || b.t === 'general')) return b.t === r.track ? r : { ...r, track: b.t };
    const h = risks[r.id];
    const read = h && !('none' in h);
    const fromRisk = read ? trackFromRisks(h) : undefined;
    const track = fromRisk ?? (b ? 'general' : r.track && r.track !== 'general' ? r.track : read ? 'general' : undefined);
    return track === r.track ? r : { ...r, track };
  });
}

/** 상세페이지에 보여 줄 트랙 근거: 신고서 문장, 없으면 투자위험 제목. 보이는 트랙과 어긋나는 문장은 근거가 아니다 */
export function trackReason(track: ListingTrack | undefined, basis: TrackBases[string] | undefined, risk: RiskEntry | undefined): { by: string; q: string } | undefined {
  if (!track) return undefined;
  if (basis && 't' in basis) return basis.t === track ? { by: '증권신고서', q: basis.q } : undefined;
  if (track === 'general') return basis ? { by: '증권신고서', q: '특례 상장을 적용받는다는 문장 없음' } : undefined;
  const re = RISK_TRACKS.find(([t]) => t === track)?.[1];
  const title = re && risk && !('none' in risk) ? [...risk.e, ...risk.c, ...risk.b].find(x => re.test(x)) : undefined;
  return title ? { by: '증권신고서 투자위험 제목', q: title } : undefined;
}
