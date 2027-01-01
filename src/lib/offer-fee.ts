import type { IpoRecord } from './types';

/** 투자설명서의 인수인 표: 인수인마다 [인수수량, 인수금액, 인수대가(수수료)], 원문 순서 그대로. no는 접수번호, once는 같은 금액을 문서의 다른 자리에서 찾지 못한 곳 (data/offer-fees.json) */
export type FeeFile = Record<string, { list: [number, number, number][]; no: string; final?: true; once?: true } | { none: true; no: string }>;
/** 신고서 요약(DART API)에 인수단이 비어 있던 회사의 인수인별 [이름, 구분, 수량, 금액, 수수료(읽은 곳만)]. 증권발행실적보고서 원문에서 옮겼다. no는 접수번호 (data/syndicates.json) */
export type SyndicateFile = Record<string, { no: string; list: [name: string, role: string, shares: number, amount: number, fee?: number][] }>;
export const applySyndicates = (records: IpoRecord[], file: SyndicateFile): IpoRecord[] => records.map(r => (r.offer.syndicate?.length || !file[r.id] ? r
  : { ...r, offer: { ...r.offer, syndicate: file[r.id].list.map(([name, role, shares, amount, fee]) => ({ name, role, shares, amount, ...(fee ? { fee } : {}) })) } }));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
/** 표의 인수금액 합이 확정 공모금액과 같은가 */
export const atFinal = (list: [number, number, number][], amount: number) => Math.abs(sum(list.map(x => x[1])) / amount - 1) <= .005;

/** 인수단의 금액과 수수료를 확정 공모가 기준으로 바꾼다. 신고서 요약(DART API)의 값은 희망가 하단 기준이라 확정 뒤와 다르다.
    확정 전 표만 있으면 비운다: 확정 때 성과수수료가 더해지는 곳이 많아, 수수료율로 어림잡으면 틀린다 */
export function applyFees(records: IpoRecord[], fees: FeeFile): IpoRecord[] {
  return records.map(r => {
    const { amountKrw: A, finalPrice: p, syndicate: syn } = r.offer, x = fees[r.id];
    if (!A || !p || (r.listingType !== 'general' && r.listingType !== 'transfer')) return r;
    const doc = x && 'list' in x ? x.list : undefined;
    const list = doc ?? (syn?.length && syn.every(m => m.shares && m.amount && m.fee) ? syn.map(m => [m.shares!, m.amount!, m.fee!] as [number, number, number]) : undefined);
    if (!list) return r;
    const W = sum(list.map(x => x[1])), F = sum(list.map(x => x[2])), final = (x && 'list' in x && x.final) || atFinal(list, A);
    const total = F, ok = final && total / A >= .002 && total / A <= .15 && W / A > .3 && W / A < 3;
    // 인수인이 한 곳뿐이고 주관사도 한 곳이면 그 회사가 전부 인수한 것 (DART 요약에 인수인이 비어 있는 회사)
    const sole = [...new Set(r.offer.underwriters)];
    if (!syn?.length && ok && doc?.length === 1 && sole.length === 1) return { ...r, offer: { ...r.offer, syndicate: [{ name: sole[0], role: '대표', shares: doc[0][0], amount: A, fee: Math.round(total) }] } };
    if (!syn?.length) return ok ? { ...r, offer: { ...r.offer, feeKrw: Math.round(total) } } : r;
    const own = syn.every(m => m.fee) ? sum(syn.map(m => m.fee!)) : 0;
    const syndicate = doc && doc.length === syn.length
      ? syn.map((m, i) => ({ ...m, shares: doc[i][0], amount: doc[i][1], fee: ok ? Math.round(doc[i][2] / F * total) : undefined }))
      : syn.map(m => ({ ...m, fee: ok && own ? Math.round(m.fee! / own * total) : undefined }));
    return { ...r, offer: { ...r.offer, syndicate: syndicate.map(({ fee, ...m }) => (fee == null ? m : { ...m, fee })) } };
  });
}
/** 인수수수료 합계(원). 한 곳이라도 모르면 비운다 */
export const feeTotal = (r: IpoRecord): number | null => { const s = r.offer.syndicate; if (!s?.length) return r.offer.feeKrw ?? null; return s.every(m => m.fee) ? sum(s.map(m => m.fee!)) : null; };
