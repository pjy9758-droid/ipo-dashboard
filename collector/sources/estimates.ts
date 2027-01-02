/** 추정 실적 vs 실제 실적: 증권신고서의 추정 손익계산서(Claude가 읽음)와 상장 뒤 DART 주요 계정 */
import type { IpoRecord } from '../../src/lib/types';
import type { EstimateEntry, EstimatesFile, Figures, Statement } from '../../src/lib/estimates';
import { evidenceFound } from './ai-brief';

export const ESTIMATES_V = 1;
const EXCERPT = 6500;

/** 공모가 산정 요약표 + 본문의 '추정 손익계산서' 표 부분. 추정치를 쓰지 않은 신고서는 없음 */
export function estimateExcerpt(text: string): string | undefined {
  const t = text.replace(/\s+/g, ' ');
  let best: number | undefined;
  // 표 제목이 여러 모양이고(추정 손익계산서, 추정실적 세부 내역, 추정 당기순이익 산정), 표가 제목 앞에 오기도 한다
  for (const m of t.matchAll(/추정\s*(포괄)?\s*손익\s*계산서|추정\s*실적|추정\s*당기순이익\s*(의\s*)?산정/g)) {
    const near = t.slice(Math.max(0, m.index! - 3000), m.index! + 3000);
    if (/매출/.test(near) && /당기\s*순\s*(이익|손실|손익)/.test(near) && YEAR_E.test(near) && /\d{1,3}(,\d{3})+/.test(near)) { best = m.index!; break; }
  }
  // 연도에 (E) 표시가 없는 옛 표: 추정 손익 제목 가까이에 매출(영업수익)과 당기순이익 숫자 줄이 있으면 쓴다
  if (best === undefined) for (const m of t.matchAll(/추정\s*(포괄)?\s*손익|추정\s*(한|하는)?\s*(향후\s*)?(당사의\s*)?손익계산서|추정\s*당기순이익/g)) {
    const near = t.slice(Math.max(0, m.index! - 1500), m.index! + 3000);
    if (/매출|영업수익/.test(near) && /당기\s*순\s*(이익|손실|손익)\S*\s*\(?-?\d{1,3}(,\d{3})+/.test(near) && /20\d\d\s*(년|연도)/.test(near)) { best = m.index!; break; }
  }
  if (best === undefined) return undefined;
  const v = t.indexOf('공모가 산정 요약표');
  const summary = v >= 0 ? t.slice(v, v + 1800) + '\n\n' : '';
  return summary + t.slice(Math.max(0, best - 3000), best + EXCERPT);
}
/** 추정 연도 표시: 2026년(E), 2025 년 (F), 추정 3기, 2024E */
const YEAR_E = /\(\s*[EF]\s*\)|20\d\d\s*[EF]\b|추정\s*\d+\s*기|20\d\d\s*년?\s*\(\s*(추정|예상)\s*\)/;

export interface EstimateOutput {
  statement: string; unit: string; usedYears: number[];
  years: { year: number; revenue: number | null; operatingIncome: number | null; netIncome: number | null }[];
  quote: string;
}

const num = { type: ['number', 'null'] } as const;
/** 구조화 출력 스키마 */
export const estimateSchema = {
  type: 'object', additionalProperties: false,
  required: ['statement', 'unit', 'usedYears', 'years', 'quote'],
  properties: {
    statement: { type: 'string', enum: ['별도', '연결', '알 수 없음'] },
    unit: { type: 'string', enum: ['원', '천원', '백만원', '억원'] },
    usedYears: { type: 'array', items: { type: 'integer' } },
    years: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['year', 'revenue', 'operatingIncome', 'netIncome'],
      properties: { year: { type: 'integer' }, revenue: num, operatingIncome: num, netIncome: num } } },
    quote: { type: 'string' },
  },
};

export const ESTIMATE_SYSTEM = `증권신고서 일부를 받아 회사가 제시한 추정 손익계산서의 추정 연도 숫자만 그대로 옮긴다.
- 표에 (E), 추정, 추정 1기처럼 추정으로 표시된 연도만 years에 넣는다. 실적·가결산 연도는 넣지 않는다.
- 숫자는 표에 적힌 단위 그대로 옮기고 unit에 그 단위를 적는다. 없으면 null.
- 시나리오가 여럿이면 공모가 산정에 쓴 시나리오(보통 중립)를 쓴다.
- usedYears: 공모가 산정에 실제로 쓴 추정 연도 (요약표의 '20XX년 추정 당기순이익').
- quote: 당기순이익 줄을 원문 그대로 짧게 (숫자 확인용).`;

export function estimatePrompt(r: IpoRecord, excerpt: string): string {
  return `회사: ${r.name}\n\n<신고서>\n${excerpt}\n</신고서>`;
}

const SCALE: Record<string, number> = { 원: 1e-6, 천원: 1e-3, 백만원: 1, 억원: 100 };
const toMil = (v: number | null, unit: string) => (v == null ? null : Math.round(v * (SCALE[unit] ?? 1)));

/** Claude 답을 저장 모양으로 (백만원). 인용이 원문에 없으면 ok=false */
export function toEstimate(out: EstimateOutput, source: string, rcept: string, at: string): EstimateEntry | undefined {
  const est: Record<string, Figures> = {};
  for (const y of out.years) {
    const f = { rev: toMil(y.revenue, out.unit), op: toMil(y.operatingIncome, out.unit), net: toMil(y.netIncome, out.unit) };
    if (f.rev != null || f.net != null) est[String(y.year)] = f;
  }
  if (!Object.keys(est).length) return undefined;
  const statement: Statement = out.statement === '연결' ? '연결' : '별도';
  return { rcept, at, statement, used: out.usedYears, est, ok: evidenceFound(out.quote, source), actual: {} };
}

type KeyAccounts = { status?: string; message?: string; list?: { account_nm: string; fs_div: string; sj_div: string; thstrm_amount: string; currency?: string }[] };
/** DART 단일회사 주요계정(fnlttSinglAcnt) 응답에서 매출액·영업이익·당기순이익 (백만원). 원하는 재무제표가 없으면 다른 쪽 */
export function parseKeyAccounts(j: KeyAccounts, want: Statement): (Figures & { fs: Statement }) | undefined {
  const rows = (j.list ?? []).filter(x => x.sj_div === 'IS' && (!x.currency || x.currency === 'KRW'));   // 달러로 공시하는 회사는 원화 추정과 비교할 수 없다
  const pick = (fs: 'OFS' | 'CFS') => {
    const of = rows.filter(x => x.fs_div === fs);
    if (!of.length) return undefined;
    const get = (re: RegExp) => { const x = of.find(a => re.test(a.account_nm.replace(/\s/g, ''))); return x && x.thstrm_amount && x.thstrm_amount !== '-' ? Math.round(Number(x.thstrm_amount.replace(/,/g, '')) / 1e6) : null; };
    return { rev: get(/^(매출액|수익\(매출액\)|영업수익)/), op: get(/^영업이익/), net: get(/^당기순이익/), fs: (fs === 'OFS' ? '별도' : '연결') as Statement };
  };
  const first = want === '별도' ? 'OFS' : 'CFS', second = want === '별도' ? 'CFS' : 'OFS';
  return pick(first) ?? pick(second);
}

/**
 * 추정치를 아직 안 읽은 회사: 일반 상장, 첫 추정 연도 실적이 나왔을 만큼 지난 회사 (상장 다음 해 3월 말 이후).
 * 공모가를 실적치로만 정한 회사는 뺀다. 최근 상장부터 limit곳
 */
export function estimateTargets(records: IpoRecord[], prev: EstimatesFile, rceptOf: (corpCode: string) => string | undefined, today: string, limit: number, retry: Set<string> = new Set()) {
  const byId = prev.v === ESTIMATES_V ? prev.byId : {};
  const open = (id: string) => !byId[id] || (retry.has(id) && 'none' in byId[id]!);
  return records
    .filter(r => r.listingType === 'general' && r.corpCode && rceptOf(r.corpCode) && r.dates.listing && open(r.id))
    .filter(r => `${Number(r.dates.listing!.slice(0, 4)) + 1}-03-31` < today)
    .filter(r => !/^실적/.test(r.offer.valuation?.basis ?? ''))
    .sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!))
    .slice(0, limit)
    .map(r => ({ r, rcept: rceptOf(r.corpCode!)! }));
}

/** 실제 실적을 아직 안 채운 연도: 추정 연도 중 사업보고서가 나왔을 연도 (다음 해 3월 말 이후) */
export function actualYearsDue(e: EstimateEntry, today: string): string[] {
  return Object.keys(e.est).filter(y => `${Number(y) + 1}-03-31` < today && !e.actual[y]);
}

type Actual = EstimateEntry['actual'][string];
/** 이미 받은 실제 실적을 오늘 다시 읽을 회사인가. 회사마다 1~28일 가운데 하루가 정해져 달마다 한 번씩 돌아온다 */
export const recheckToday = (id: string, today: string): boolean => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 28 + 1 === Number(today.slice(8, 10));
/** 다시 읽은 실적이 옛것과 다르면 새 값. 같거나, 못 받았거나, 있던 값이 빈칸이 됐거나, 추정과 다른 재무제표로 바뀌면 undefined (옛 값을 지킨다) */
export function fresherActual(old: Actual, next: Actual | undefined, want: Statement): Actual | undefined {
  if (!next || (next.fs !== old.fs && next.fs !== want)) return undefined;
  const M = ['rev', 'op', 'net'] as const;
  if (M.some(k => old[k] != null && next[k] == null)) return undefined;
  return next.fs !== old.fs || M.some(k => old[k] !== next[k]) ? next : undefined;
}

export type { EstimateEntry, EstimatesFile };
export const isEstimate = (x: EstimatesFile['byId'][string]): x is EstimateEntry => !('none' in x);

/** 두 발췌의 천 단위 숫자가 모두 같은지. 같으면 추정치가 바뀌지 않은 것이라 AI가 다시 읽지 않는다 */
export function sameFigures(before?: string, after?: string): boolean {
  const nums = (t?: string) => new Set(t?.match(/\d{1,3}(?:,\d{3})+/g) ?? []);
  const a = nums(before), b = nums(after);
  return a.size > 0 && [...a].every(x => b.has(x));
}
/** 다시 읽은 추정이 옛것보다 모자란가: 있던 값이 빈칸이 됐거나, 뒤 연도가 사라졌거나, 남은 연도는 그대로인데 앞 연도만 빠졌다.
    최종 신고서에 순이익 한 해만 다시 적힌 회사가 많아, 그대로 받으면 매출과 다른 연도가 지워진다 */
function shrinks(old: EstimateEntry['est'], next: EstimateEntry['est']): boolean {
  const M = ['rev', 'op', 'net'] as const, first = Object.keys(next).sort()[0], both = Object.keys(old).filter(y => next[y]), gone = Object.keys(old).filter(y => !next[y]);
  if (both.some(y => M.some(k => old[y][k] != null && next[y][k] == null))) return true;
  const same = both.every(y => M.every(k => Math.abs((old[y][k] ?? 0) - (next[y][k] ?? 0)) <= 1));
  return gone.length > 0 && (same || gone.some(y => y > first));
}
/** 최종 신고서로 다시 읽은 값. 확인되지 않은 값이면 undefined (옛 값을 지킨다). 실제 실적은 같은 재무제표일 때만 이어 쓴다 */
export function reread(old: EstimateEntry, next?: EstimateEntry): EstimateEntry | undefined {
  return next?.ok && !shrinks(old.est, next.est) ? { ...next, actual: next.statement === old.statement ? old.actual : {} } : undefined;
}
/** 추정치를 마지막 문서로 읽지 않은 회사 */
export function finalTargets(records: IpoRecord[], byId: EstimatesFile['byId'], rceptOf: (corpCode: string) => string | undefined) {
  return records.flatMap(r => {
    const e = byId[r.id], no = r.corpCode && rceptOf(r.corpCode);
    return e && isEstimate(e) && no && no !== e.rcept ? [{ r, e, rcept: no }] : [];
  });
}
