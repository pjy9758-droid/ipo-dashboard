/** 비교회사 사전: 증권신고서에 적힌 비교회사를 모아 어디에 몇 번, 어떤 배수로 쓰였는지 정리한다 */
import type { IpoRecord } from './types';
import type { AiPeers } from './ai-peers';

export interface PeerUse { id: string; company: string; date: string; method: string; multiple?: number }
export interface PeerEntry { name: string; count: number; foreign: boolean; methods: string[]; low?: number; high?: number; uses: PeerUse[] }

const dateOf = (r: IpoRecord) => r.dates.registrationFiled ?? r.dates.listing ?? '';
/** 영문 이름(해외 상장사) */
const isForeign = (name: string) => /^[A-Za-z0-9 .,&()'-]+$/.test(name);

export function peerDictionary(peers: Record<string, AiPeers>, records: IpoRecord[]): PeerEntry[] {
  const byId = new Map(records.map(r => [r.id, r]));
  const map = new Map<string, PeerUse[]>();
  for (const [id, p] of Object.entries(peers)) {
    const r = byId.get(id);
    if (!r) continue;
    const v = r.offer.valuation;
    for (const name of new Set(p.peers)) {
      const use: PeerUse = { id, company: r.name, date: dateOf(r), method: v?.model ?? '', ...(v?.multiple != null ? { multiple: v.multiple } : {}) };
      map.set(name, [...(map.get(name) ?? []), use]);
    }
  }
  return [...map.entries()].map(([name, uses]) => {
    uses.sort((a, b) => b.date.localeCompare(a.date));
    const xs = uses.flatMap(u => (u.multiple != null ? [u.multiple] : []));
    return { name, count: uses.length, foreign: isForeign(name), methods: [...new Set(uses.map(u => u.method).filter(Boolean))],
      ...(xs.length ? { low: Math.min(...xs), high: Math.max(...xs) } : {}), uses };
  }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
}

/** 제외 사유 묶음 (위에서부터 먼저 맞는 것) */
const KINDS: [string, RegExp][] = [
  ['결산월 다름', /결산/],
  ['해외 기업', /해외|중국|외국|국외/],
  ['적자·재무 기준', /적자|손실|순이익|영업이익|재무|감사의견|자본잠식/],
  ['사업이 다름', /사업|매출\s*비중|제품|무관|전방|업종/],
  ['규모 차이', /규모|시가총액|매출액/],
  ['상장 기간', /상장\s*(후|기간|된 지|일)|신규\s*상장|거래\s*정지|관리종목/],
];
export const reasonKind = (reason: string) => KINDS.find(([, re]) => re.test(reason))?.[0] ?? '기타';

export interface ExcludedItem { id: string; company: string; name: string; reason: string }
export function exclusionReasons(peers: Record<string, AiPeers>, records: IpoRecord[]): { kind: string; items: ExcludedItem[] }[] {
  const byId = new Map(records.map(r => [r.id, r]));
  const map = new Map<string, ExcludedItem[]>();
  for (const [id, p] of Object.entries(peers)) {
    const r = byId.get(id);
    if (!r) continue;
    for (const x of p.excluded) {
      const k = reasonKind(x.reason);
      map.set(k, [...(map.get(k) ?? []), { id, company: r.name, name: x.name, reason: x.reason }]);
    }
  }
  return [...map.entries()].map(([kind, items]) => ({ kind, items }))
    .sort((a, b) => b.items.length - a.items.length || a.kind.localeCompare(b.kind, 'ko'));
}
