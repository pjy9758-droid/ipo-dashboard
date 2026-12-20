/** Claude로 유사기업을 찾을 때 쓰는 순수 함수들 (네트워크 없음) */
import type { IpoRecord } from '../../src/lib/types';
import type { AiExcerpts } from './ai-brief';
import { evidenceFound } from './ai-brief';
import type { AiPeers } from '../../src/lib/ai-peers';

export interface PoolItem { id: string; name: string; year: number; industry?: string; biz?: string }

/** 유사 딜 후보: 2021년부터 오늘까지 상장한 일반·스팩합병 회사, 최근 순 */
export function peerPool(records: IpoRecord[], info: Record<string, { s?: string }>, today: string, fromYear = 2021): PoolItem[] {
  return records
    .filter(r => (r.listingType === 'general' || r.listingType === 'spac_merger') && r.dates.listing && r.dates.listing <= today && Number(r.dates.listing.slice(0, 4)) >= fromYear)
    .sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!))
    .map(r => ({ id: r.id, name: r.name, year: Number(r.dates.listing!.slice(0, 4)),
      ...(r.financials?.industry ? { industry: r.financials.industry } : {}), ...(info[r.id]?.s ? { biz: info[r.id].s } : {}) }));
}

export const poolText = (pool: PoolItem[]) => pool.map(p => `${p.id} | ${p.name} | ${p.year} | ${p.industry ?? '-'} | ${p.biz ?? '-'}`).join('\n');

const str = { type: 'string' } as const;
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
export function peersSchema() {
  return obj({
    disclosed: obj({ method: str, multiple: str, criteria: str, criteria_evidence: str,
      peers: { type: 'array', items: obj({ name: str, evidence: str }) },
      excluded: { type: 'array', items: obj({ name: str, reason: str }) } }),
    profile: obj({ products: str, customers: str, revenue_model: str, export_share: str }),
    similar: { type: 'array', items: obj({ id: str, reason: str }) },
  });
}

export interface PeersOutput {
  disclosed: { method: string; multiple: string; criteria: string; criteria_evidence: string; peers: { name: string; evidence: string }[]; excluded: { name: string; reason: string }[] };
  profile: { products: string; customers: string; revenue_model: string; export_share: string };
  similar: { id: string; reason: string }[];
}

/** 근거 구절을 원문과 대조하고, 유사 딜은 후보 목록에 있는 다른 회사만 (중복 없이 5곳까지) */
export function checkPeers(o: PeersOutput, pool: PoolItem[], source: string, selfId: string) {
  const byId = new Map(pool.map(p => [p.id, p]));
  const seen = new Set<string>(), dropped: string[] = [], similar: { id: string; name: string; reason: string }[] = [];
  for (const x of o.similar) {
    const p = byId.get(x.id);
    if (!p || x.id === selfId || seen.has(x.id) || similar.length >= 5) { dropped.push(x.id); continue; }
    seen.add(x.id); similar.push({ id: x.id, name: p.name, reason: x.reason });
  }
  return {
    disclosed: { ...o.disclosed, criteriaOk: evidenceFound(o.disclosed.criteria_evidence, source),
      peers: o.disclosed.peers.map(p => ({ name: p.name, ok: evidenceFound(p.evidence, source) })) },
    profile: o.profile, similar, dropped,
  };
}

export const PEERS_SYSTEM = `당신은 한국 IPO 공시를 읽고 IPO 업무 담당자를 위해 유사기업을 정리하는 분석가입니다.
규칙:
- disclosed: 증권신고서 '공모가격 산정' 발췌문에 적힌 내용만 씁니다. 평가 방법(method), 적용 배수(multiple), 비교회사 선정 기준(criteria), 최종 비교회사(peers), 기준에서 빠진 후보와 이유(excluded). 발췌문에 없으면 빈 문자열이나 빈 배열.
- criteria_evidence 와 peers[].evidence 에는 발췌문에서 그대로 복사한 짧은 구절(40자 이내)을 넣습니다. 고쳐 쓰지 않습니다.
- profile: '사업의 내용' 발췌문으로 주요 제품·서비스, 주요 고객, 매출 구조(수주·구독·제품 판매 등), 수출 비중을 각각 한 줄로. 없으면 "확인 불가".
- similar: 아래 <상장_후보> 목록에서만 고릅니다. 이 회사와 제품·고객·매출 구조가 가장 비슷한 회사 5곳을 비슷한 순서로, id는 목록의 맨 앞 값 그대로. reason은 무엇이 같은지 한 줄 (예: "같은 플랜트 기자재 수주형, 수출 비중 90% 이상"). 업종 이름만 같고 사업이 다르면 고르지 않습니다. 비슷한 곳이 5곳보다 적으면 그만큼만.
- 투자 권유나 전망은 쓰지 않습니다. 문체는 "~한다/~이다".`;

/** 사용자 메시지와 근거 대조용 원문 */
export function peersPrompt(r: IpoRecord, ex: AiExcerpts): { user: string; source: string } {
  const source = [ex.business, ex.valuation].filter(Boolean).join('\n');
  const user = `회사: ${r.name} (${r.market}, id ${r.id})\n\n<사업의_내용>\n${ex.business ?? '(못 찾음)'}\n</사업의_내용>\n<공모가격_산정>\n${ex.valuation ?? '(못 찾음)'}\n</공모가격_산정>`;
  return { user, source };
}

/** 사이트에 저장할 모양: 원문에서 확인된 비교회사·기준만 남긴다 */
export function toPeers(c: ReturnType<typeof checkPeers>, rcept: string, at: string, model: string): AiPeers {
  const d = c.disclosed;
  return { rcept, at, model, method: d.method, multiple: d.multiple,
    ...(d.criteriaOk && d.criteria ? { criteria: d.criteria } : {}),
    peers: d.peers.filter(p => p.ok).map(p => p.name), excluded: d.excluded, similar: c.similar };
}
