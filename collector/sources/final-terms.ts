import * as cheerio from 'cheerio';
import type { FinalFile, FinalTerms } from '../../src/lib/final-terms';
import type { IpoRecord } from '../../src/lib/types';
import { shortAllotment as short } from '../../src/lib/final-terms';
import { wholeAllotment } from './dart-terms';
import { daysBetween } from '../../src/lib/dates';
import { parseNumber } from '../parse';
import { correctedBody, parseDartDemandResult, parseDemandDates, parsePriceBand } from './dart';

type Item = [no: string, title: string, ...rest: string[]];
const day = (no: string) => `${no.slice(0, 4)}-${no.slice(4, 6)}-${no.slice(6, 8)}`;
const isDate = (s: string) => { const m = /(20\d\d)\s*[년.\-/]\s*(\d{1,2})\s*[월.\-/]\s*(\d{1,2})/.exec(s); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : undefined; };
const total = (s: string) => /^(합?계|소계|총계)$/.test(s);

/** 증권발행실적보고서: 최초 배정, 청약·납입일, 인수기관별 인수금액 */
export function parseIssuanceReport(xml: string): Pick<FinalTerms, 'a' | 's' | 'p' | 'u'> {
  const $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } });
  const rowsOf = (t: unknown) => $(t as never).find('tr').toArray().map(tr => $(tr).find('td,th,te,tu').toArray().map(td => $(td).text().replace(/&cr;/g, ' ').replace(/\s+/g, ' ').trim()));
  const out: Pick<FinalTerms, 'a' | 's' | 'p' | 'u'> = {};
  for (const t of $('table').toArray()) {
    const rows = rowsOf(t), head = rows.slice(0, 2).flat().map(c => c.replace(/\s/g, '')).join('|');
    if (!out.s && head.includes('청약개시일')) {
      const d = rows.map(r => r.map(isDate).filter((x): x is string => !!x)).find(r => r.length >= 2);
      if (d) { out.s = [d[0], d[1]]; if (d[2]) out.p = d[2]; }
    } else if (!out.u && head.includes('인수기관') && head.includes('인수금액')) {
      const u = rows.slice(1).flatMap(r => { const n = parseNumber(r[1]), a = parseNumber(r[2]); return n && a && !total(r[0].replace(/\s/g, '')) ? [[r[0], n, a] as [string, number, number]] : []; });
      if (u.length) out.u = u;
    } else if (!out.a && head.includes('최초배정')) {
      const a: NonNullable<FinalTerms['a']> = {};
      for (const r of rows) {
        const l = r[0]?.replace(/\s/g, '') ?? '', n = parseNumber(r[1]), pct = parseNumber((r[2] ?? '').replace('%', ''));
        const k = l.startsWith('우리사주') ? 'employee' : l.startsWith('기관투자자') ? 'institution' : /^일반(투자자|청약자)/.test(l) ? 'retail' : undefined;
        if (k && n && pct !== undefined && !a[k]) a[k] = [n, pct];
      }
      // 기관과 일반이 함께 있고 비율이 100%에 가까운 표만 쓴다 (일반공모로 합친 옛 서식 제외)
      const sum = Object.values(a).reduce((x, v) => x + v[1], 0);
      if (a.institution && a.retail && Math.abs(sum - 100) < 1) out.a = a;
    }
  }
  return out;
}

/** 이 공모의 마지막 전체 문서: 투자설명서와 기재정정 신고서 가운데 가장 나중 것. 조건만 담은 발행조건확정과 첨부정정은 뺀다 */
export function latestFull(items: Item[], from: string, to: string): string | undefined {
  return items.filter(([no, t]) => { const n = t.replace(/\s/g, ''), d = day(no); return d >= from && d <= to && /^(\[기재정정\])?(투자설명서|증권신고서\(지분증권\))$/.test(n); }).map(x => x[0]).sort().at(-1);
}
/** 발행조건확정 문서 뒤에 내용을 또 고친 신고서 */
export function lateFix(items: Item[], terms: string | undefined, to: string): string | undefined {
  return terms ? items.filter(([no, t]) => no > terms && day(no) <= to && t.replace(/\s/g, '') === '[기재정정]증권신고서(지분증권)').map(x => x[0]).sort().at(-1) : undefined;
}

const empty = (v: unknown) => v == null || (Array.isArray(v) ? !v.length : typeof v === 'object' && 'none' in v);
/** 마지막 문서로 읽지 않은 회사를 덜어 낸다: 수집기가 그 회사만 다시 읽게 된다 */
export function stale<T>(byId: Record<string, T>, read: Record<string, string>, last: Map<string, string>): Record<string, T> {
  return Object.fromEntries(Object.entries(byId).filter(([id]) => !last.has(id) || read[id] === last.get(id)));
}
/** 다시 읽은 결과를 합친다. 새 문서에서 못 찾은 값은 앞서 읽은 값을 지키고, 실제로 받아 본 문서만 읽은 것으로 적는다 */
export function settle<T>(before: Record<string, T>, after: Record<string, T>, read: Record<string, string>, last: Map<string, string>, got: Set<string>): Record<string, T> {
  const out = { ...before };
  for (const [id, v] of Object.entries(after)) if (!empty(v) || !(id in before)) out[id] = v;
  for (const [id, no] of last) if (got.has(no) && id in after) read[id] = no;
  return out;
}

export interface FinalSources { issue?: string; late?: string; demand?: string; allot?: string[] }
/** 배정에서 한 몫이 빠진 회사 */
export const shortAllotment = (r: IpoRecord): boolean => short(r.offer.allotment);
/** 최종 공모주식수: 확정 공모금액 ÷ 공모가 (신고서의 주식수는 정정 전 값일 수 있다) */
export const offeredShares = ({ offer: o }: IpoRecord): number | undefined => (o.amountKrw && o.finalPrice ? Math.round(o.amountKrw / o.finalPrice) : o.shares);
/** 이 공모의 일정과 배정이 다 실린 문서: 마지막 전체 문서. 발행조건확정에는 수요예측 일정이 없다. 공시 목록이 없으면 조건 문서 */
export const rereadDoc = (r: IpoRecord, items: Item[], terms?: string): string | undefined =>
  latestFull(items, r.dates.registrationFiled ?? '', r.dates.listing ?? '9999') ?? terms;
/** 수요예측 날짜가 앞뒤가 안 맞거나 청약과 너무 먼 회사 */
export function oddDemand(r: IpoRecord): boolean {
  const { demandForecastStart: a, demandForecastEnd: b, subscriptionStart: s } = r.dates;
  return !!a && !!s && (!b || b < a || b > s || a > s || daysBetween(a, s) > 30);
}
export async function updateFinalTerms(records: IpoRecord[], prev: FinalFile, of: (r: IpoRecord) => FinalSources, doc: (no: string) => Promise<string | undefined>, limit: number): Promise<FinalFile> {
  const out = { ...prev };
  const todo = records.flatMap(r => { const s = of(r), e = prev[r.id] ?? {}; return (s.issue && e.i !== s.issue) || (s.late && e.l !== s.late) || (s.demand && e.k !== s.demand) || (s.allot?.length && e.q !== s.allot.join()) ? [{ r, s }] : []; }).slice(0, limit);
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let x = todo.shift(); x; x = todo.shift()) {
      const { r, s } = x, e: FinalTerms = { ...out[r.id] };
      try {
        if (s.issue && e.i !== s.issue) { const t = await doc(s.issue); if (t) Object.assign(e, { i: s.issue }, parseIssuanceReport(t)); }
        if (s.late && e.l !== s.late) {
          const t = await doc(s.late);
          if (t) {
            const v = parseDartDemandResult(correctedBody(t)), b = parsePriceBand(correctedBody(t).replace(/<[^>]+>/g, ' '));
            Object.assign(e, { l: s.late, ...(v.institutionalCompetition ? { ic: v.institutionalCompetition } : {}), ...(v.lockupRatio !== undefined && v.lockupRatio < 1 ? { lock: v.lockupRatio } : {}),
              ...(v.bids && Object.values(v.bids).some(Boolean) ? { bids: v.bids } : {}), ...(b.low && b.high && b.low < b.high ? { b: [b.low, b.high] } : {}) });
          }
        }
        if (s.demand && e.k !== s.demand) { const t = await doc(s.demand); if (t) { const d = parseDemandDates(correctedBody(t).replace(/<[^>]+>/g, ' ')); Object.assign(e, { k: s.demand, ...(d.start && d.end && d.start <= d.end ? { d: [d.start, d.end] } : {}) }); } }
        if (s.allot?.length && e.q !== s.allot.join()) {
          let got = 0;
          for (const no of s.allot) {
            const t = await doc(no); if (!t) continue; got++;
            const a = wholeAllotment(correctedBody(t), offeredShares(r), r.offer.allotment) ?? wholeAllotment(t, offeredShares(r), r.offer.allotment);
            if (a) { e.g = a; break; }
          }
          if (got) e.q = s.allot.join();
        }
        if (Object.keys(e).length) out[r.id] = e;
      } catch (err) { console.log(`최종 조건 ${r.name}: ${String(err).slice(0, 100)}`); }
    }
  }));
  return out;
}
