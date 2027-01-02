import type { IpoRecord } from '../../src/lib/types';
import type { Holding } from '../../src/lib/holdings';
import { brokerShort } from '../../src/lib/brokers';
import { offeredShares } from '../../src/lib/clean';
import { addDays } from '../../src/lib/dates';
import type { Problem } from './crosscheck';

const eok = (n: number) => `${(n / 1e8).toFixed(1)}억`, num = (n: number) => n.toLocaleString('en-US'), off = (a: number, b: number, t: number) => Math.abs(a / b - 1) > t;
/** 공모하지 않고 이름이 바뀌거나 합쳐진 증권사 (거래소 목록에는 옛 이름이 남는다) */
const MERGED = new Set(['CS']);

/** 인수단: 몫의 합은 공모금액, 한 몫은 주식 수 곱하기 공모가, 대표주관사는 거래소 목록과 같아야 한다 */
export function checkSyndicate(records: IpoRecord[]): Problem[] {
  return records.flatMap((r): Problem[] => {
    const { syndicate: s, amountKrw: A, finalPrice: p, underwriters } = r.offer;
    if (!s?.length || !A || !r.dates.listing || (r.listingType !== 'general' && r.listingType !== 'transfer')) return [];
    const bad = (what: string): Problem[] => [{ name: r.name, id: r.id, hide: 'syndicate', what }], sum = s.reduce((t, m) => t + (m.amount ?? 0), 0);
    if (sum && off(sum, A, .005)) return bad(`인수단 금액의 합 ${eok(sum)}, 공모금액 ${eok(A)}`);
    const odd = s.find(m => p && m.amount && m.shares && off(m.amount / m.shares, p, .005)); if (odd) return bad(`${odd.name}의 인수금액이 주식 수 곱하기 공모가와 다름`);
    const mine = new Set(s.map(m => brokerShort(m.name))), lost = (underwriters ?? []).map(brokerShort).filter(b => !mine.has(b) && !MERGED.has(b));
    return lost.length ? bad(`거래소의 주관사 ${lost.join(', ')}이(가) 신고서 인수단에 없음`) : [];
  });
}

export interface MergerRow { co: string; spac: string; keep?: string; coPrice?: number; spacPrice?: number; ratio?: number; board?: string; meeting?: string; merged?: string; listing?: string; outcome?: string }
/** 스팩 합병: 합병비율은 두 회사 가액의 비율(소멸하는 쪽 나누기 남는 쪽)이고, 날짜는 이사회, 총회, 합병, 상장의 차례다 */
export function checkMergers(list: MergerRow[], today: string): Problem[] {
  return list.flatMap((m): Problem[] => {
    const x = m.coPrice && m.spacPrice ? m.coPrice / m.spacPrice : undefined, d = [m.board, m.meeting, m.merged, m.listing].filter((v): v is string => !!v), out: Problem[] = [];
    if (x && m.ratio && off(m.keep === 'co' ? 1 / x : x, m.ratio, .005)) out.push({ name: m.co, what: `합병비율 ${m.ratio}, 두 회사의 가액으로는 ${(m.keep === 'co' ? 1 / x : x).toFixed(4)}` });
    if (d.some((v, i) => i > 0 && v < d[i - 1])) out.push({ name: m.co, what: `합병 날짜의 앞뒤가 바뀜: ${d.join(', ')}` });
    if (!m.merged && !m.listing && m.outcome !== 'withdrawn' && m.meeting && m.meeting < addDays(today, -120)) out.push({ name: m.co, what: `합병 주주총회(${m.meeting})가 지났는데 합병일이 없음` });
    return out;
  });
}

/** 증권사 보유 물량: 공모주식보다 많을 수 없고, 취득금액은 주식 수 곱하기 단가다 */
export function checkHoldings(list: Holding[], records: IpoRecord[]): Problem[] {
  const by = new Map(records.map(r => [r.id, r]));
  return list.flatMap((h): Problem[] => {
    const r = by.get(h.recordId), n = r && offeredShares(r), who = `${h.broker} 보유 물량`; if (!r) return [{ name: h.company, what: `${who}의 회사를 찾을 수 없음` }];
    if (h.shares && n && h.shares > n) return [{ name: h.company, what: `${who} ${num(h.shares)}주가 공모주식 ${num(n)}주보다 많음` }];
    return h.shares && h.amountKrw && h.pricePerShare && off(h.amountKrw, h.shares * h.pricePerShare, .01) ? [{ name: h.company, what: `${who}의 취득금액 ${eok(h.amountKrw)}, 주식 수 곱하기 단가는 ${eok(h.shares * h.pricePerShare)}` }] : [];
  });
}
