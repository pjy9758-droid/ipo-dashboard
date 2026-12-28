/** 증권신고서 'III. 투자위험요소'에서 위험 제목을 뽑는다 (사업·회사·기타) */
import type { IpoRecord, ListingTrack } from '../../src/lib/types';
import { trackFromText } from '../../src/lib/risks';

export interface RiskHeadings { b: string[]; c: string[]; e: string[]; k?: ListingTrack }

/** 신고서 원문(XML)에서 투자위험요소 부분만 줄 단위 글로 (문단·표 칸마다 한 줄) */
export function riskSectionLines(xml: string): string[] {
  const starts = [...xml.matchAll(/>\s*(III|Ⅲ)\.\s*투자위험요소\s*</g)].map(m => m.index);   // 옛 신고서는 로마 숫자 한 글자(Ⅲ)
  if (!starts.length) return [];
  // 정정표와 목차에도 같은 제목이 있다: 다음 제목이나 IV장까지 잘라 가장 긴 것이 본문
  const seg = starts.map((at, i) => {
    const rest = xml.slice(at + 1, starts[i + 1] ?? at + 1_500_000), endAt = rest.search(/>\s*(IV|Ⅳ)\.\s*인수인의\s*의견/);
    return endAt >= 0 ? rest.slice(0, endAt + 1) : rest;
  }).reduce((a, b) => (b.length > a.length ? b : a));
  return ('>' + seg)
    .replace(/<\/(P|TR|TD|TH|TABLE|TITLE)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&cr;/g, ' ')
    .split('\n')
    .map(l => l.replace(/^>/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** 다시 읽어 제목이 40% 넘게 줄거나 없어지면 문서를 잘못 읽은 것으로 보고 앞서 읽은 값을 지킨다. kept: 지킨 회사 */
export function keepFuller(before: RisksFile['byId'], after: RisksFile['byId']): { byId: RisksFile['byId']; kept: string[] } {
  const n = (x: RisksFile['byId'][string] | undefined) => (x && 'b' in x ? x.b.length + x.c.length + x.e.length : 0);
  const kept = Object.keys(before).filter(id => n(after[id]) < n(before[id]) * .6);
  return { byId: { ...after, ...Object.fromEntries(kept.map(id => [id, before[id]])) }, kept };
}

const MARKS = '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허';
const HEAD = new RegExp(`^[${MARKS}]\\.\\s*(.+)$`);
const SECTION = /^[123]\.\s*(사업|회사|기타)\s*위험\s*$/;
const END_WORD = /(위험|사항|가능성|미부여|포함|변경)(?=[\s(]|$)/;
const MAX_TITLE = 80;

/** 줄 목록에서 위험 제목만: 가·나·다… 로 시작하고 '위험·사항·가능성'으로 끝나는 짧은 제목 (법 조항 나열은 뺌) */
export function riskHeadings(lines: string[]): RiskHeadings {
  const out: RiskHeadings = { b: [], c: [], e: [] };
  const key = { 사업: 'b', 회사: 'c', 기타: 'e' } as const;
  const fb: RiskHeadings = { b: [], c: [], e: [] };   // 짧은 제목이 없던 옛 신고서: 문단 첫 문장
  let sec: 'b' | 'c' | 'e' | undefined;
  for (const line of lines) {
    const s = line.match(SECTION);
    if (s) { sec = key[s[1] as keyof typeof key]; continue; }
    if (!sec) continue;
    const m = line.match(HEAD);
    if (!m) continue;
    const body = m[1];
    const end = body.match(END_WORD);
    if (!end || end.index! > MAX_TITLE) {
      const first = body.match(/^.{10,120}?니다\./)?.[0];
      if (first && !fb[sec].includes(first)) fb[sec].push(first);
      continue;
    }
    let title = body.slice(0, end.index! + end[0].length).trim();
    const tail = body.slice(end.index! + end[0].length).trim();
    if (tail.startsWith('(') && tail.indexOf(')') > 0 && tail.indexOf(')') < 40) title += ' ' + tail.slice(0, tail.indexOf(')') + 1);
    if (/^(제\s?\d|영\s?제|[가-하]목)/.test(title)) continue;
    if (!out[sec].includes(title)) out[sec].push(title);
  }
  if (!out.b.length && !out.c.length && !out.e.length) {
    Object.assign(out, fb);
    const k = trackFromText(lines.join(' '));
    if (k) out.k = k;
  }
  return out;
}


export interface RiskItem { t: string; s: string }
export interface RiskDetail { b: RiskItem[]; c: RiskItem[]; e: RiskItem[] }
const SUMMARY_MAX = 600;
const STOP = /^(\(\d+\)|\([가-하]\)|\[|※|주\s?\d*\)|<)/;

/** 제목과 그 뒤 글 나누기 (riskHeadings와 같은 규칙). 제목이 아니면 undefined */
function splitTitle(body: string): { title: string; rest: string } | undefined {
  const end = body.match(END_WORD);
  if (!end || end.index! > MAX_TITLE) return undefined;
  let title = body.slice(0, end.index! + end[0].length).trim();
  let rest = body.slice(end.index! + end[0].length).trim();
  if (rest.startsWith('(') && rest.indexOf(')') > 0 && rest.indexOf(')') < 40) { title += ' ' + rest.slice(0, rest.indexOf(')') + 1); rest = rest.slice(rest.indexOf(')') + 1).trim(); }
  if (/^(제\s?\d|영\s?제|[가-하]목)/.test(title)) return undefined;
  return { title, rest };
}

/** 600자 안에서 문장이 끝나는 곳까지 */
function cutSummary(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= SUMMARY_MAX) return t;
  const cut = t.slice(0, SUMMARY_MAX);
  const at = cut.lastIndexOf('니다.');
  return at > 0 ? cut.slice(0, at + 3) : cut;
}

/** 위험 제목마다 바로 아래 요약 문단 (신고서가 제목 밑 상자에 쓰는 글). 첫 소제목·표 앞에서 멈춘다.
 *  짧은 제목이 없는 옛 신고서는 문단 첫 문장을 제목, 나머지를 요약으로 */
export function riskDetails(lines: string[]): RiskDetail {
  const out: RiskDetail = { b: [], c: [], e: [] }, fb: RiskDetail = { b: [], c: [], e: [] };
  const key = { 사업: 'b', 회사: 'c', 기타: 'e' } as const;
  let sec: 'b' | 'c' | 'e' | undefined;
  let cur: { t: string; parts: string[]; open: boolean } | undefined;
  const flush = () => { if (cur && sec && !out[sec].some(x => x.t === cur!.t)) out[sec].push({ t: cur.t, s: cutSummary(cur.parts.join(' ')) }); cur = undefined; };
  for (const line of lines) {
    const sm = line.match(SECTION);
    if (sm) { flush(); sec = key[sm[1] as keyof typeof key]; continue; }
    if (!sec) continue;
    const m = line.match(HEAD);
    if (m) {
      const sp = splitTitle(m[1]);
      if (sp) { flush(); cur = { t: sp.title, parts: sp.rest ? [sp.rest] : [], open: true }; continue; }
      const first = m[1].match(/^.{10,120}?니다\./)?.[0];
      if (first && !fb[sec].some(x => x.t === first)) fb[sec].push({ t: first, s: cutSummary(m[1].slice(first.length)) });
      if (cur) cur.open = false;
      continue;
    }
    if (!cur?.open) continue;
    if (STOP.test(line) || (line.length < 20 && !line.includes('니다'))) { cur.open = false; continue; }
    cur.parts.push(line);
  }
  flush();
  return out.b.length + out.c.length + out.e.length ? out : fb;
}

/** 뽑는 규칙을 바꾸면 올린다 (전부 다시 읽음) */
export const RISKS_V = 4;   // 2: 옛 신고서의 Ⅲ. 투자위험요소 3: 제목 없는 옛 신고서는 첫 문장과 본문 특례 문구 4: 본문 특례 문구는 회사 자신을 가리킬 때만
export type RiskEntry = RiskHeadings | { none: true };
export interface RisksFile { v: number; byId: Record<string, RiskEntry> }

/**
 * 상장 회사의 최초 증권신고서에서 위험 제목을 모은다. 최근 상장부터.
 * seen: 같은 실행에서 이미 받은 문서에서 뽑아 둔 것 (다시 받지 않음, limit에 안 셈)
 */
export async function updateRisks(records: IpoRecord[], prev: RisksFile, rceptOf: (corpCode: string) => string | undefined,
  headingsOf: (rceptNo: string) => Promise<RiskHeadings | null | undefined>, limit: number,
  seen: Map<string, RiskHeadings | null> = new Map()): Promise<RisksFile> {
  // 판이 바뀌면 제목을 못 찾았던 회사와 본문으로 트랙을 정한 회사(k)만 다시 읽는다 (나머지 제목은 그대로)
  const byId: Record<string, RiskEntry> = prev.v === RISKS_V ? { ...prev.byId }
    : Object.fromEntries(Object.entries(prev.byId).filter(([, h]) => !('none' in h) && !h.k));
  const newest = (a: IpoRecord, b: IpoRecord) => (b.dates.listing ?? b.dates.registrationFiled ?? '9').localeCompare(a.dates.listing ?? a.dates.registrationFiled ?? '9');
  let fetched = 0;
  for (const r of records.filter(x => x.corpCode && rceptOf(x.corpCode) && !byId[x.id]).sort(newest)) {
    const no = rceptOf(r.corpCode!)!;
    let h: RiskHeadings | null | undefined;
    if (seen.has(no)) h = seen.get(no);
    else {
      if (fetched >= limit) continue;
      fetched++;
      try { h = await headingsOf(no); } catch (e) { console.warn(`위험요소 ${r.name}: ${(e as Error).message}`); continue; }
    }
    if (h === undefined) continue;
    byId[r.id] = h && h.b.length + h.c.length + h.e.length ? h : { none: true };
  }
  return { v: RISKS_V, byId };
}

/** 지금 규칙으로 아직 읽어야 할 회사 수 (일괄 다시 읽기가 언제 멈출지 정할 때) */
export function risksRemaining(records: IpoRecord[], prev: RisksFile, rceptOf: (corpCode: string) => string | undefined): number {
  const done = (id: string) => { const h = prev.byId[id]; return !!h && (prev.v === RISKS_V || (!('none' in h) && !h.k)); };
  return records.filter(r => r.corpCode && rceptOf(r.corpCode) && !done(r.id)).length;
}

/** 위험 제목별 요약 문단 (data/risk-text.json). 화면에서 회사마다 따로 받는다 */
export const RISK_TEXT_V = 1;
export type RiskTextEntry = RiskDetail | { none: true };
export interface RiskTextFile { v: number; byId: Record<string, RiskTextEntry> }

export async function updateRiskText(records: IpoRecord[], prev: RiskTextFile, rceptOf: (corpCode: string) => string | undefined,
  detailOf: (rceptNo: string) => Promise<RiskDetail | null | undefined>, limit: number,
  seen: Map<string, RiskDetail | null> = new Map()): Promise<RiskTextFile> {
  const byId: Record<string, RiskTextEntry> = prev.v === RISK_TEXT_V ? { ...prev.byId } : {};
  const newest = (a: IpoRecord, b: IpoRecord) => (b.dates.listing ?? b.dates.registrationFiled ?? '9').localeCompare(a.dates.listing ?? a.dates.registrationFiled ?? '9');
  let fetched = 0;
  for (const r of records.filter(x => x.corpCode && rceptOf(x.corpCode) && !byId[x.id]).sort(newest)) {
    const no = rceptOf(r.corpCode!)!;
    let d: RiskDetail | null | undefined;
    if (seen.has(no)) d = seen.get(no);
    else {
      if (fetched >= limit) continue;
      fetched++;
      try { d = await detailOf(no); } catch (e) { console.warn(`위험 요약 ${r.name}: ${(e as Error).message}`); continue; }
    }
    if (d === undefined) continue;
    byId[r.id] = d && d.b.length + d.c.length + d.e.length ? d : { none: true };
  }
  return { v: RISK_TEXT_V, byId };
}

export function riskTextRemaining(records: IpoRecord[], prev: RiskTextFile, rceptOf: (corpCode: string) => string | undefined): number {
  const byId = prev.v === RISK_TEXT_V ? prev.byId : {};
  return records.filter(r => r.corpCode && rceptOf(r.corpCode) && !byId[r.id]).length;
}
