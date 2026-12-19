/** 증권신고서에서 'II. 사업의 내용'의 사업의 개요·주요 제품 글을 뽑는다 (테마 분류용) */
const HEAD = 1500, BODY = 15000;

export interface BusinessText { head: string; body: string; summary: string }

/** t: 태그를 지운 증권신고서 글 (dart-terms의 plain) */
export function businessText(raw: string): BusinessText | undefined {
  const t = raw.replace(/&cr;/g, ' ').replace(/\s+/g, ' ');
  const starts = [...t.matchAll(/1\.\s*사업의\s*개요/g)].map(m => m.index!);
  for (const s of starts) {
    const next = t.slice(s, s + 40000).search(/2\.\s*주요\s*제품/);
    const between = next >= 0 ? t.slice(s, s + next).replace(/1\.\s*사업의\s*개요/, '').replace(/[\s\d.\-·]/g, '') : '본문';
    if (next >= 0 && between.length < 4) continue;   // 목차: 사이에 쪽 번호뿐
    const rest = t.slice(s);
    const prod = rest.search(/2\.\s*주요\s*제품/);
    const after = prod >= 0 ? rest.slice(prod + 10).search(/3\.\s*(원재료|생산|매출)/) : -1;
    const end = Math.min(BODY, after >= 0 ? prod + 10 + after : BODY);
    const body = rest.slice(0, end);
    const lead = body.replace(/^1\.\s*사업의\s*개요\s*/, '').replace(/^(가\.\s*)?(사업\s*개황|사업의\s*개요|산업의\s*특성)\s*/, '');
    const m = lead.match(/^.{6,240}?니다\./);
    return { head: body.slice(0, HEAD), body, summary: (m ? m[0] : lead.slice(0, 160)).trim() };
  }
  return undefined;
}

import type { IpoRecord } from '../../src/lib/types';
import { keywordHits } from '../../src/lib/themes';
import { plain } from './dart-terms';

/** 낱말 목록을 바꾸면 올린다 (전부 다시 읽음) */
export const THEMES_V = 1;
/** 테마 낱말을 더하면 올린다: 예전에 센 회사는 값을 유지한 채 조금씩 다시 센다 */
export const KEYWORDS_V = 2;
export type ThemeEntry = { s: string; h: Record<string, [number, number]>; k?: number } | { none: true; k?: number };
export interface ThemesFile { v: number; byId: Record<string, ThemeEntry> }

/** 상장 회사의 첫 증권신고서에서 사업 내용 낱말을 센다. 최근 상장부터, 한 번에 limit건 */
export async function updateThemes(records: IpoRecord[], prev: ThemesFile, rceptOf: (corpCode: string) => string | undefined,
  docOf: (rceptNo: string) => Promise<string | undefined>, limit: number): Promise<ThemesFile> {
  const byId: Record<string, ThemeEntry> = prev.v === THEMES_V ? { ...prev.byId } : {};
  const newest = (a: IpoRecord, b: IpoRecord) => (b.dates.listing ?? b.dates.registrationFiled ?? '9').localeCompare(a.dates.listing ?? a.dates.registrationFiled ?? '9');
  const can = records.filter(r => r.corpCode && rceptOf(r.corpCode));
  const fresh = can.filter(r => !byId[r.id]).sort(newest);
  const stale = can.filter(r => byId[r.id] && (byId[r.id].k ?? 1) < KEYWORDS_V).sort(newest);
  for (const r of [...fresh, ...stale].slice(0, limit)) {
    let doc: string | undefined;
    try { doc = await docOf(rceptOf(r.corpCode!)!); } catch (e) { console.warn(`테마 ${r.name}: ${(e as Error).message}`); continue; }
    const b = doc ? businessText(plain(doc)) : undefined;
    byId[r.id] = b ? { s: b.summary, h: keywordHits(b.body, b.head), k: KEYWORDS_V } : { none: true, k: KEYWORDS_V };
  }
  return { v: THEMES_V, byId };
}
