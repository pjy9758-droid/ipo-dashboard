import type { IpoRecord } from '../../src/lib/types';
import type { FloatEntry } from '../../src/lib/float';
import { addMonths } from '../../src/lib/dates';
/** 상장 뒤 유통가능물량과 매각제한(보호예수·의무보유) 표 읽기. AI 없이 DART 원문 표만 쓴다 */

const plain = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&cr;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** 합친 칸(ROWSPAN·COLSPAN)을 풀어 모든 줄의 칸 수를 맞춘다 */
export function tableGrid(xml: string): string[][] {
  const out: string[][] = [], hold: { left: number; text: string }[] = [];
  for (const tr of xml.match(/<TR\b[\s\S]*?<\/TR>/gi) ?? []) {
    const row: string[] = [];
    const drop = () => { while (hold[row.length]?.left > 0) { const h = hold[row.length]; h.left--; row.push(h.text); } };
    for (const m of tr.matchAll(/<(T[DHUE])\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      drop();
      const span = (k: string) => Number(new RegExp(`${k}\\s*=\\s*"?(\\d+)`, 'i').exec(m[2])?.[1] ?? 1) || 1;
      const text = plain(m[3]), rows = span('ROWSPAN');
      for (let i = span('COLSPAN'); i > 0; i--) { hold[row.length] = { left: rows - 1, text }; row.push(text); }
    }
    drop();
    if (row.length) out.push(row);
  }
  return out;
}

export const cellNum = (s: string | undefined): number | undefined => {
  const t = (s ?? '').replace(/\s/g, '');
  if (/^[-–—]$/.test(t)) return 0;
  return /^\d{1,3}(,\d{3})*(주)?$|^\d+(주)?$/.test(t) ? Number(t.replace(/[,주]/g, '')) : undefined;
};

export type LockKey = '15d' | '1m' | '3m' | '6m';
export interface LockAllotment { total: number; free: number; lock: Partial<Record<LockKey, number>> }
const LOCK_ROW: [RegExp, '15d' | '1m' | '3m' | '6m'][] = [[/^(15일|14일|2주|이주)/, '15d'], [/^(1개?월|30일)/, '1m'], [/^(3개?월|90일)/, '3m'], [/^(6개?월|180일)/, '6m']];

/** 기관투자자 의무보유확약기간별 '배정' 현황. 줄의 합이 계와 맞는 표만 쓴다 (수요예측 '신청' 표는 신청가격 칸이 있어 거른다) */
export function parseLockAllotment(doc: string): LockAllotment | undefined {
  let found: LockAllotment | undefined;
  for (const m of doc.matchAll(/<TABLE\b[\s\S]*?<\/TABLE>/gi)) {
    if (!m[0].includes('미확약')) continue;
    const g = tableGrid(m[0]);
    const head = g.slice(0, g.findIndex(r => r.some(c => cellNum(c) !== undefined))).flat().join(' ');
    if (/신청\s*가격|건수/.test(head) || !/수량|주식/.test(head)) continue;
    const width = Math.max(...g.map(r => r.length));
    // 합계 열: 비중 열이 짝지어 있으면 끝에서 둘째, 아니면 마지막
    const at = /비중|비율/.test(head) ? width - 2 : width - 1;
    const out: LockAllotment = { total: 0, free: 0, lock: {} }; let sum = 0, total: number | undefined;
    for (const r of g) {
      const label = r[0].replace(/\s/g, ''), v = cellNum(r[at]);
      if (v === undefined) continue;
      if (/^미확약/.test(label)) { out.free = v; sum += v; }
      else if (/^(합계|계|총계|소계)$/.test(label)) total = v;
      else { const k = LOCK_ROW.find(([re]) => re.test(label))?.[1]; if (k) { if (v) out.lock[k] = v; sum += v; } }
    }
    if (total && sum === total) found = { ...out, total };
  }
  return found;
}

/** 매각제한 기간 글 → 개월 수 (15일은 0.5). '상장일로부터 2년 6개월' → 30. 못 읽으면 undefined */
export function lockMonths(s: string): number | undefined {
  const t = s.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, '').replace(/반년/g, '6개월');
  const all = [...t.matchAll(/(?:(\d+)년)?(?:(\d+)(?:개월|월))?(?:(\d+)일)?/g)].filter(m => m[0]).map(m => Number(m[1] ?? 0) * 12 + Number(m[2] ?? 0) + (m[3] ? Number(m[3]) / 30 : 0));
  const uniq = [...new Set(all.filter(x => x > 0 && x <= 120))];
  return uniq.length === 1 ? uniq[0] : undefined;
}

export interface FloatTable { total: number; free: number; lock: { m: number; n: number; who: Record<string, number> }[]; unknown?: number }

/** 합친 칸이 위 줄에서 이어진 것인지 (이어진 칸의 주식 수를 두 번 더하지 않게) */
function carriedCells(xml: string): boolean[][] {
  const out: boolean[][] = [], hold: number[] = [];
  for (const tr of xml.match(/<TR\b[\s\S]*?<\/TR>/gi) ?? []) {
    const row: boolean[] = [];
    const drop = () => { while (hold[row.length] > 0) { hold[row.length]--; row.push(true); } };
    for (const m of tr.matchAll(/<(T[DHUE])\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      drop();
      const span = (k: string) => Number(new RegExp(`${k}\\s*=\\s*"?(\\d+)`, 'i').exec(m[2])?.[1] ?? 1) || 1;
      const rows = span('ROWSPAN');
      for (let i = span('COLSPAN'); i > 0; i--) { hold[row.length] = rows - 1; row.push(false); }
    }
    drop();
    if (row.length) out.push(row);
  }
  return out;
}

const RATIO = /지분율|비율|비중|%/, LOCK = /매각\s*제한|유통\s*제한|보호\s*예수|의무\s*보유|의무\s*예탁|매도\s*(?:제한|금지)|유통\s*불가/, FREE = /유통\s*가능/, PERIOD = /기간|시점|해제/;

/** 누구 물량인지 크게 묶기 */
export function holderGroup(t: string): string {
  const x = t.replace(/\s/g, '');
  if (/우리사주/.test(x)) return '우리사주조합';
  if (/의무인수|의무취득|상장주선인|주관회사|주관사|인수인/.test(x)) return '주관사';
  if (/자기주식|자사주/.test(x)) return '자기주식';
  if (/최대주주|특수관계|임원/.test(x)) return '최대주주 등';
  return '기존 주주';
}

/** 줄을 '유통제한물량'과 '유통가능물량' 두 묶음으로 나누고 주식 수는 한 칸에 적은 옛 모양 */
function readBlocks(body: string[][], carried: boolean[][], head: string[], perC: number[]): FloatTable | undefined {
  const flat = (x: string) => x.replace(/\s/g, ''), at = head.findIndex(h => /주식\s*수|보통주|수량/.test(h) && !/공모\s*전|지분율|비율/.test(h)), p = perC[0];
  if (at < 1) return undefined;
  const totalRow = body.filter(r => /합계|총계|^계$/.test(flat(r[0]))).at(-1), total = cellNum(totalRow?.[at]);
  if (!total) return undefined;
  let free = 0, lock = 0, unknown = 0; const by = new Map<number, { n: number; who: Map<string, number> }>();
  for (const [i, r] of body.entries()) {
    const kind = flat(r[0]), label = r.slice(0, at).map(flat);
    if (/합계|총계|^계$/.test(kind) || label.some(x => /소계|합계|^계$/.test(x)) || (label.length > 1 && label.every(x => x === kind))) continue;
    const n = carried[i]?.[at] ? 0 : cellNum(r[at]) ?? 0;
    if (!n) continue;
    if (/유통가능/.test(kind)) { free += n; continue; }
    if (!LOCK.test(kind)) return undefined;
    lock += n;
    const m = lockMonths(r[p] ?? '');
    if (m === undefined) { unknown += n; continue; }
    const e = by.get(m) ?? { n: 0, who: new Map<string, number>() }, w = holderGroup(r.slice(1, at).join(' '));
    e.n += n; e.who.set(w, (e.who.get(w) ?? 0) + n); by.set(m, e);
  }
  if (!free || !lock || Math.abs(free + lock - total) > Math.max(2, total * 0.0005) || unknown > lock * 0.1) return undefined;
  return { total, free, lock: [...by].sort((x, y) => x[0] - y[0]).map(([m, e]) => ({ m, n: e.n, who: Object.fromEntries([...e.who].sort((x, y) => y[1] - x[1])) })), ...(unknown ? { unknown } : {}) };
}

/** 주주별 '상장 후 유통제한 및 유통가능 주식 수' 표 하나 */
export function readFloatTable(xml: string): FloatTable | undefined {
  const rows = tableGrid(xml), carried = carriedCells(xml);
  const k = rows.findIndex(r => r.some(c => /^\d{1,3}(,\d{3})+(주)?$/.test(c.replace(/\s/g, ''))));
  if (k < 1) return undefined;
  const width = Math.max(...rows.map(r => r.length));
  const head = Array.from({ length: width }, (_, i) => [...new Set(rows.slice(0, k).map(r => r[i] ?? ''))].join(' '));
  const cols = (f: (h: string) => boolean) => head.flatMap((h, i) => (f(h) ? [i] : []));
  const freeC = cols(h => FREE.test(h) && !RATIO.test(h) && !PERIOD.test(h)), lockC = cols(h => LOCK.test(h) && !FREE.test(h) && !RATIO.test(h) && !/기간|시점|해제|사유|근거|비고|여부/.test(h));
  const perC = [...cols(h => PERIOD.test(h)), ...cols(h => /비고|사유/.test(h))];
  if (!freeC.length || !lockC.length) return perC.length ? readBlocks(rows.slice(k), carried.slice(k), head, perC) : undefined;
  if (!perC.length) return undefined;
  const body = rows.slice(k).map((r, i) => ({ r, c: carried[k + i] ?? [] }));
  const isSum = (r: string[]) => r.slice(0, 4).some(c => /소\s*계|합\s*계|총\s*계|^계$/.test(c));
  const totalRow = body.filter(({ r }) => /합\s*계|총\s*계|^\s*계\s*$/.test(r[0]) && !/소\s*계/.test(r[0])).at(-1)?.r;
  if (!totalRow) return undefined;
  for (const f of freeC) for (const l of [...lockC].reverse()) for (const p of perC) {
    const T = { lock: cellNum(totalRow[l]), free: cellNum(totalRow[f]) };
    if (!T.lock || T.free === undefined) continue;
    const by = new Map<number, { n: number; who: Map<string, number> }>(); let free = 0, lock = 0, unknown = 0;
    for (const { r, c } of body) {
      if (isSum(r)) continue;
      const a = c[f] ? 0 : cellNum(r[f]) ?? 0, b = c[l] ? 0 : cellNum(r[l]) ?? 0;
      free += a; lock += b;
      if (!b) continue;
      const m = lockMonths(r[p] ?? '');
      if (m === undefined) { unknown += b; continue; }
      const e = by.get(m) ?? { n: 0, who: new Map<string, number>() }, w = holderGroup(r.slice(0, 5).join(' '));
      e.n += b; e.who.set(w, (e.who.get(w) ?? 0) + b); by.set(m, e);
    }
    const near = (x: number, y: number) => Math.abs(x - y) <= Math.max(2, y * 0.0005);
    if (!near(free, T.free) || !near(lock, T.lock) || unknown > lock * 0.1) continue;
    return { total: T.free + T.lock, free: T.free, lock: [...by].sort((x, y) => x[0] - y[0]).map(([m, e]) => ({ m, n: e.n, who: Object.fromEntries([...e.who].sort((x, y) => y[1] - x[1])) })), ...(unknown ? { unknown } : {}) };
  }
  return undefined;
}

export interface FloatSchedule { total: number; steps: { m: number; n: number }[] }
const pctNum = (s: string | undefined) => { const m = /^(\d{1,3}(?:\.\d+)?)\s*%?$/.exec((s ?? '').trim()); return m && Number(m[1]) <= 100.5 ? Number(m[1]) : undefined; };
/** '상장일 유통가능' → 0, '상장후 1개월 뒤 유통가능' → 1. 기간 말이 아니면 undefined */
function stepMonth(label: string): number | undefined {
  const t = label.replace(/주\)|\(.*?\)/g, '').replace(/\s/g, '');
  if (t.length > 32) return undefined;
  const m = lockMonths(t.replace(/(\d+)월/g, '$1개월'));
  if (m !== undefined) return m;
  return /상장(일|직후|당일|시)/.test(t) && !/\d/.test(t) ? 0 : undefined;
}

/** '상장일, 상장 후 n개월 뒤 유통가능 주식 수' 표. 누적으로 적은 표와 그때 새로 풀리는 양만 적은 표가 섞여 있어 비율로 가린다 */
export function readFloatSchedule(xml: string): FloatSchedule | undefined {
  const g = tableGrid(xml);
  if (g.length < 2 || g.length > 24 || !/유통/.test(g.flat().join('')) || g.some(r => r.some(c => /주주명|성명/.test(c)))) return undefined;
  let raw: { m: number; n: number; p: number }[] = [];
  const take = (m: number | undefined, n: number | undefined, p: number | undefined) => { if (m !== undefined && n && p !== undefined && !raw.some(x => x.m === m)) raw.push({ m, n, p }); };
  const after = g[0].findIndex(h => /확약\s*후/.test(h) && !/비율/.test(h));   // '자발적 매각제한 확약 후' 칸이 따로 있으면 그쪽이 실제 물량
  for (const r of g) { const at = after > 0 && cellNum(r[after]) !== undefined ? after : r.findIndex((c, i) => i > 0 && /\d,\d{3}/.test(c) && cellNum(c) !== undefined); if (at > 0) take(stepMonth(r[0]), cellNum(r[at]), pctNum(r[at + 1])); }
  if (raw.length < 2) {
    raw = [];
    const n = g.find(r => /유통가능/.test(r[0].replace(/\s/g, '')) && r.slice(1).some(c => /\d,\d{3}/.test(c))), p = g.find(r => /비율|비중|지분율/.test(r[0]) && r.slice(1).some(c => pctNum(c) !== undefined));
    if (n && p) g[0].forEach((h, i) => { if (i > 0) take(stepMonth(h), cellNum(n[i]), pctNum(p[i])); });
  }
  raw.sort((a, b) => a.m - b.m);
  if (raw.length < 2 || raw[0].m !== 0) return undefined;
  // 표에 적힌 주식 수 ÷ 비율이 줄마다 같은 전체 주식 수를 가리켜야 한다
  const best = raw.reduce((a, b) => (b.p > a.p ? b : a)), total = best.p >= 99.995 ? best.n : Math.round(best.n / (best.p / 100));
  if (raw.some(x => Math.abs(x.n / total * 100 - x.p) > 0.6)) return undefined;
  const rising = raw.every((x, i) => i === 0 || x.n >= raw[i - 1].n), sum = raw.reduce((a, x) => a + x.p, 0);
  if (rising && !(raw.at(-1)!.p < 60 && Math.abs(sum - 100) < 0.6)) return { total, steps: raw.map(({ m, n }) => ({ m, n })) };
  if (sum > 100.6) return undefined;
  let acc = 0; const steps = raw.map(({ m, n }) => ({ m, n: (acc += n) }));
  return { total: Math.abs(sum - 100) < 0.6 ? acc : total, steps };
}

export interface FloatInfo { total: number; steps: { m: number; n: number }[]; who?: Record<string, Record<string, number>>; src: 'period' | 'holders'; left?: number }

/** 신고서 한 건의 표들에서 유통가능물량 일정을 만든다. 기간별 표가 먼저, 없으면 주주별 표를 기간으로 더한다 (뒤에 나온 표가 정정 후 값) */
/** 본문에 적힌 상장예정주식수 가운데 가장 자주 나오는 수 */
export function statedShares(doc: string): number | undefined {
  const n = new Map<number, number>();
  for (const m of plain(doc).matchAll(/상장\s?예정\s?주식\s?(?:총\s?)?수[^0-9]{0,25}(\d{1,3}(?:\s?,\s?\d{3}){2,})\s?주/g)) { const v = Number(m[1].replace(/\D/g, '')); n.set(v, (n.get(v) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}
/** stated: 본문의 상장예정주식수. 이보다 훨씬 작은 표는 일부 주주나 공모 전만 적은 것이라 쓰지 않는다 */
export function floatInfo(tables: string[], stated?: number): FloatInfo | undefined {
  const last = <T,>(f: (x: string) => T | undefined) => { for (let i = tables.length - 1; i >= 0; i--) { const v = f(tables[i]); if (v) return v; } return undefined; };
  const whole = (x: { total: number }) => !stated || x.total >= stated * .9;
  const s = last(x => { const v = readFloatSchedule(x); return v && whole(v) ? v : undefined; });
  // 정정 전 표가 앞에 실린 신고서가 있어 마지막 표를 쓴다. 일부 주주만 적은 작은 표는 거른다
  const hs = tables.map(readFloatTable).filter((x): x is FloatTable => !!x && whole(x)), top = Math.max(0, ...hs.map(x => x.total));
  const fit = hs.filter(x => x.total >= top * 0.7 && (!s || Math.abs(x.total - s.total) <= s.total * 0.02)), agree = (x: FloatTable) => !!s && Math.abs(s.steps[0].n - x.free) <= x.total * 0.02;
  const h = fit.filter(agree).at(-1) ?? fit.at(-1), same = h && agree(h);
  const who = h && (!s || same) ? Object.fromEntries(h.lock.map(x => [String(x.m), x.who])) : undefined;
  const short = s && s.total - s.steps.at(-1)!.n > s.total * 0.001;
  if (s && !(short && same && h && !h.unknown)) { const left = s.total - s.steps.at(-1)!.n; return { total: s.total, steps: s.steps, ...(who ? { who } : {}), src: 'period', ...(left > s.total * 0.001 ? { left } : {}) }; }
  if (!h) return undefined;
  let acc = h.free;
  return { total: h.total, steps: [{ m: 0, n: h.free }, ...h.lock.map(x => ({ m: x.m, n: (acc += x.n) }))], who, src: 'holders', ...(h.unknown ? { left: h.unknown } : {}) };
}

export type FloatFile = Record<string, FloatEntry | { none: true; seen: string }>;
interface Disc { rceptNo: string; date: string; title: string }
/** 이 기록과 짝이 되는 DART 공모. KIND의 제출일이 정정일인 곳이 있어, 같은 날이 없으면 예비심사 청구일과 상장일 사이의 마지막 신고서 */
export function offeringOf<T extends { corpCode: string; registrationFiled: string }>(r: IpoRecord, dart: T[]): T | undefined {
  const mine = dart.filter(d => d.corpCode === r.corpCode);
  return mine.find(d => d.registrationFiled === r.dates.registrationFiled)
    ?? mine.filter(d => r.dates.preReviewFiled && d.registrationFiled >= r.dates.preReviewFiled && d.registrationFiled <= (r.dates.listing ?? '9999')).sort((a, b) => a.registrationFiled.localeCompare(b.registrationFiled)).at(-1);
}
/** 이 공모의 신고서·투자설명서(새 것부터)와 증권발행실적보고서 번호 */
export function filingsFor(r: IpoRecord, disc: Disc[], known: string[], first?: string): { filings: string[]; report?: string } {
  const from = [r.dates.registrationFiled, first].filter(Boolean).sort()[0] ?? '', to = r.dates.listing ? addMonths(r.dates.listing, 1) : '9999';
  const mine = disc.filter(d => from && d.date >= from && d.date <= to);
  const f = mine.filter(d => /증권신고서\(지분증권\)|투자설명서/.test(d.title) && !/합병|채무|철회/.test(d.title)).map(d => d.rceptNo);
  return { filings: [...new Set([...f, ...known])].sort().reverse(), report: mine.filter(d => /증권발행실적보고서/.test(d.title)).map(d => d.rceptNo).sort().at(-1) };
}
export const docTables = (doc: string) => doc.match(/<TABLE\b[\s\S]*?<\/TABLE>/gi) ?? [];

/** 새 신고서가 나온 회사만 다시 읽는다. 최신 공시가 일부만 담은 정정이면 표가 있는 신고서까지 거슬러 올라간다 (한 회사에 6건까지) */
export async function updateFloat(records: IpoRecord[], prev: FloatFile, disc: Record<string, Disc[]>, known: (r: IpoRecord) => string[], doc: (no: string) => Promise<string | undefined>, limit: number, today: string, first: (r: IpoRecord) => string | undefined = () => undefined): Promise<FloatFile> {
  const out: FloatFile = { ...prev };
  let n = 0;
  for (const r of records) {
    if (n >= limit) break;
    if (r.listingType !== 'general' || !r.dates.registrationFiled) continue;
    const { filings, report } = filingsFor(r, disc[r.id] ?? [], known(r), first(r));
    if (!filings.length) continue;
    let e = out[r.id];
    const old = !process.env.FLOAT_ALL && !!r.dates.listing && addMonths(r.dates.listing, 2) < today;   // 상장 뒤 두 달이 지난 곳은 다시 볼 것이 없다
    const fresh = !e || (!old && filings[0] > (e.seen ?? ''));
    const wantInst = !!report && !!e && !('none' in e) && !e.inst;
    if (!fresh && !wantInst) continue;
    n++;
    try {
      if (fresh) {
        let got: FloatEntry | undefined, read = false;
        for (const no of filings.slice(0, 6)) {
          const x = await doc(no);
          if (!x) continue;
          read = true;
          const v = floatInfo(docTables(x), statedShares(x));
          if (v) { got = { no, seen: filings[0], ...v }; break; }
        }
        if (got) out[r.id] = e = { ...got, ...(e && !('none' in e) && e.inst ? { inst: e.inst } : {}) };
        else if (read && !e) out[r.id] = { none: true, seen: filings[0] };
        else if (read && e) out[r.id] = e = { ...e, seen: filings[0] };
      }
      if (report && e && !('none' in e) && !e.inst) {
        const x = await doc(report);
        if (x) out[r.id] = { ...e, inst: { no: report, lock: parseLockAllotment(x)?.lock } };
      }
    } catch (err) { console.log(`유통가능물량 ${r.name}: ${String(err).slice(0, 100)}`); }
  }
  return out;
}
