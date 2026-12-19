/** Claude가 증권신고서를 읽고 만든 기업 한눈 요약 (data/ai-briefs.json) */
export interface AiBrief {
  rcept: string;            // 읽은 신고서 접수번호
  at: string;               // 만든 날 (KST)
  model: string;
  summary: string;
  summaryOk: boolean;       // 근거 구절이 원문에 그대로 있는지
  valuation: string;
  valuationOk: boolean;
  risks: { title: string; detail: string; ok: boolean }[];
  themes: string[];
  amendment: { changed: boolean; items: { field: string; before: string; after: string }[]; note: string };
}
export interface AiBriefsFile { v: number; byId: Record<string, AiBrief> }

/** 테마를 새로 만든 날: 그 전에 만든 AI 요약은 이 테마를 고를 수 없었으므로 키워드 규칙 결과를 더한다 */
const THEME_ADDED: Record<string, string> = { '신약 개발': '2026-12-20' };

/** AI 요약이 있는 회사는 AI가 고른 테마를 쓴다 (키워드 규칙보다 정확) */
export function applyBriefThemes<T extends { t: string[] }>(info: Record<string, T>, briefs: Record<string, AiBrief>): Record<string, T> {
  const out = { ...info };
  for (const [id, b] of Object.entries(briefs)) {
    const later = (out[id]?.t ?? []).filter(t => THEME_ADDED[t] && (b.at ?? '') < THEME_ADDED[t] && !b.themes.includes(t));
    out[id] = { ...(out[id] ?? {}), t: [...b.themes, ...later] } as T;
  }
  return out;
}
