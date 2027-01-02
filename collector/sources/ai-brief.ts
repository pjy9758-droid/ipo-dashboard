/** Claude로 기업 한눈 요약·테마·정정 변경점을 만들 때 쓰는 순수 함수들 (네트워크 없음) */
import { unsourced } from './number-check';
import { businessText } from './business';
import type { IpoRecord } from '../../src/lib/types';
import type { AiBrief } from '../../src/lib/ai-brief';
import { addDays } from '../../src/lib/dates';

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
function valuationSection(t: string, max = VAL_MAX): string | undefined {
  let best: { at: number; score: number } | undefined;
  for (const m of t.matchAll(/공모가격\s*(결정|산정)|희망공모가액|공모가액\s*산정/g)) {
    const score = (t.slice(m.index!, m.index! + 8000).match(VAL_WORDS) ?? []).length;
    if (score > 0 && (!best || score > best.score)) best = { at: m.index!, score };
  }
  return best ? t.slice(best.at, best.at + max) : undefined;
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
export function aiExcerpts(t: string, opts: { valMax?: number } = {}): AiExcerpts {
  const amendment = amendmentTable(t);
  const body = amendment ? t.slice(t.indexOf('대표이사 등의 확인')) : t;
  const out: AiExcerpts = { amendment, business: businessText(body)?.body, risk: riskSection(body), valuation: valuationSection(body, opts.valMax) };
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

/** 요약에 읽을 신고서: 마지막 [기재정정] 신고서, 없으면 최초 신고서 (확정 문서에는 사업 내용이 없다) */
export function briefDoc(list: { rceptNo: string; title: string }[] | undefined, initial: string): string {
  return (list ?? []).find(x => x.title.replace(/\s/g, '').startsWith('[기재정정]증권신고서'))?.rceptNo ?? initial;
}

const RECENT_DAYS = 120;
/** 요약할 회사: 최근 120일 안에 신고서를 낸 일반 공모. 같은 신고서로 이미 만든 곳은 건너뛰고, 새 정정이 나오면 다시 만든다 */
export function briefTargets(records: IpoRecord[], prev: Record<string, { rcept: string }>, today: string,
  docOf: (r: IpoRecord) => string | undefined, limit: number): { r: IpoRecord; rcept: string }[] {
  const from = addDays(today, -RECENT_DAYS);
  return records
    .filter(r => r.listingType === 'general' && (r.dates.registrationFiled ?? '') >= from)
    .sort((a, b) => (b.dates.registrationFiled ?? '').localeCompare(a.dates.registrationFiled ?? ''))
    .flatMap(r => { const rcept = docOf(r); return rcept && prev[r.id]?.rcept !== rcept ? [{ r, rcept }] : []; })
    .slice(0, limit);
}

export interface BriefOutput {
  summary: string; summary_evidence: string; valuation_note: string; valuation_evidence: string;
  risks: { title: string; detail: string; evidence: string }[]; themes: string[]; theme_reason: string;
  amendment: AiBrief['amendment'];
}
/** 모델 답을 저장할 모양으로: 근거 구절은 원문 대조 결과(ok)만 남긴다 */
export function toBrief(o: BriefOutput, source: string, rcept: string, at: string, model: string): AiBrief {
  return { rcept, at, model, summary: o.summary, summaryOk: evidenceFound(o.summary_evidence, source) && !unsourced(o.summary, source).length,
    valuation: o.valuation_note, valuationOk: evidenceFound(o.valuation_evidence, source) && !unsourced(o.valuation_note, source).length,
    risks: o.risks.map(x => ({ title: x.title, detail: x.detail, ok: evidenceFound(x.evidence, source) && !unsourced(`${x.title} ${x.detail}`, source).length })),
    themes: o.themes, amendment: o.amendment };
}

export const BRIEF_SYSTEM = `당신은 한국 IPO 공시를 읽고 IPO 업무 담당자를 위한 짧은 요약을 쓰는 분석가입니다.
규칙:
- 주어진 증권신고서 발췌문에 있는 내용만 씁니다. 발췌문에 없는 숫자나 사실은 쓰지 않습니다.
- 각 *_evidence 와 risks[].evidence 에는 발췌문에서 그대로 복사한 짧은 구절(40자 이내)을 넣습니다. 고쳐 쓰지 않습니다.
- summary: 무엇을 만들거나 파는 회사인지 2문장 이내. 홍보 문구는 빼고 사실만.
- valuation_note: 공모가를 어떤 방법·비교회사·배수·할인율로 정했는지 1~2문장. 발췌문에 없으면 "발췌문에서 확인 불가".
- risks: 이 회사에 고유한 위험 3개 (경기 변동 같은 일반론은 뺍니다).
- themes: 주어진 목록에서 이 회사의 주력 사업에 맞는 것만 0~3개. 부수 사업이나 고객사 업종으로 고르지 않습니다. 맞는 것이 없으면 빈 배열.
- amendment: 정정 전·후 표가 있으면 공모 조건(희망공모가, 주식 수, 일정, 비교회사, 배수 등) 중 바뀐 것만 items에 쓰고 note에 한 줄 요약. 단순 문구·기재 오류 정정은 빼고, 정정표가 없거나 바뀐 공모 조건이 없으면 changed=false.
- 투자 권유나 전망은 쓰지 않습니다. 문체는 "~한다/~이다".`;

/** 사용자 메시지와, 근거 대조에 쓸 원문 */
export function briefPrompt(r: IpoRecord, ex: AiExcerpts, themes: string[]): { user: string; source: string } {
  const source = [ex.amendment, ex.business, ex.risk, ex.valuation].filter(Boolean).join('\n');
  const user = `회사: ${r.name} (${r.market})\n\n테마 목록: ${themes.join(', ')}\n\n`
    + `<정정표>\n${ex.amendment ?? '(없음: 최초 신고서)'}\n</정정표>\n<사업의_내용>\n${ex.business ?? '(못 찾음)'}\n</사업의_내용>\n`
    + `<투자위험요소>\n${ex.risk ?? '(못 찾음)'}\n</투자위험요소>\n<공모가격_산정>\n${ex.valuation ?? '(못 찾음)'}\n</공모가격_산정>`;
  return { user, source };
}
