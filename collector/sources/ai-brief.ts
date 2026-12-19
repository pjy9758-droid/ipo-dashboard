/** Claude로 기업 한눈 요약·테마·정정 변경점을 만들 때 쓰는 순수 함수들 (네트워크 없음) */
import { businessText } from './business';

const RISK_MAX = 20000, VAL_MAX = 15000, AMEND_MAX = 12000;

export interface AiExcerpts { amendment?: string; business?: string; risk?: string; valuation?: string }

/** 목차는 다음 장 제목이 곧바로 나온다. 본문은 길다 → 다음 'IV.'까지 가장 긴 곳을 고른다 */
function riskSection(t: string): string | undefined {
  // 본문은 곧바로 '1. 사업위험'으로 시작한다. 그런 곳이 없으면 아무 곳이나 (가장 긴 곳)
  let best: { at: number; len: number; lead: boolean } | undefined;
  for (const m of t.matchAll(/투자위험요소/g)) {
    const rest = t.slice(m.index!);
    const next = rest.slice(10).search(/IV\.\s/);
    const len = next < 0 ? rest.length : next + 10;
    const lead = /^투자위험요소[\s\S]{0,40}1\.\s*사업\s*위험/.test(rest.slice(0, 80));
    const better = !best || (lead && !best.lead) || (lead === best.lead && len > best.len);
    if (better) best = { at: m.index!, len, lead };
  }
  return best ? t.slice(best.at, best.at + Math.min(best.len, RISK_MAX)) : undefined;
}

const VAL_WORDS = /PER|EV\/EBITDA|PSR|PBR|비교회사|유사회사|할인율/g;
function valuationSection(t: string): string | undefined {
  let best: { at: number; score: number } | undefined;
  for (const m of t.matchAll(/공모가격\s*(결정|산정)|희망공모가액|공모가액\s*산정/g)) {
    const score = (t.slice(m.index!, m.index! + 8000).match(VAL_WORDS) ?? []).length;
    if (score > 0 && (!best || score > best.score)) best = { at: m.index!, score };
  }
  return best ? t.slice(best.at, best.at + VAL_MAX) : undefined;
}

/** 정정 신고서 앞의 정정 전·후 표 ('대표이사 등의 확인' 앞) */
function amendmentTable(t: string): string | undefined {
  const i = t.indexOf('대표이사 등의 확인');
  if (i < 0) return undefined;
  const head = t.slice(0, i);
  if (!head.includes('정정 전') || !head.includes('정정 후')) return undefined;
  const s = head.indexOf('정정 사항') >= 0 ? head.indexOf('정정 사항') : Math.max(0, head.indexOf('정정 전') - 300);
  return head.slice(s, s + AMEND_MAX);
}

/** t: 태그를 지운 증권신고서 글 */
export function aiExcerpts(t: string): AiExcerpts {
  const amendment = amendmentTable(t);
  const body = amendment ? t.slice(t.indexOf('대표이사 등의 확인')) : t;
  const out: AiExcerpts = { amendment, business: businessText(body)?.body, risk: riskSection(body), valuation: valuationSection(body) };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v)) as AiExcerpts;
}

const squash = (s: string) => s.replace(/\s+/g, '');
/** 근거 인용이 원문에 실제로 있는지 (공백 무시) */
export function evidenceFound(quote: string, source: string): boolean {
  const q = squash(quote);
  return q.length > 0 && squash(source).includes(q);
}

/** Claude Opus 5.5 요금 (백만 토큰당 입력 $4, 출력 $20, 캐시 읽기 $0.20) */
export function costUsd(u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }): number {
  return (u.input_tokens * 4 + u.output_tokens * 20 + (u.cache_read_input_tokens ?? 0) * 0.2 + (u.cache_creation_input_tokens ?? 0) * 5) / 1e6;
}

const str = { type: 'string' } as const;
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

/** 구조화 출력 스키마. 테마는 사이트의 테마 목록 안에서만 고른다 */
export function briefSchema(themes: string[]) {
  return obj({
    summary: str,
    summary_evidence: str,
    valuation_note: str,
    valuation_evidence: str,
    risks: { type: 'array', items: obj({ title: str, detail: str, evidence: str }) },
    themes: { type: 'array', items: { type: 'string', enum: themes } },
    theme_reason: str,
    amendment: obj({ changed: { type: 'boolean' }, items: { type: 'array', items: obj({ field: str, before: str, after: str }) }, note: str }),
  });
}
