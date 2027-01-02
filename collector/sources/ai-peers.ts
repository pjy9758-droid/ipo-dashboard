/** Claude로 유사기업을 찾을 때 쓰는 순수 함수들 (네트워크 없음) */
import { keepSourced } from './number-check';
import type { IpoRecord } from '../../src/lib/types';
import type { AiExcerpts } from './ai-brief';
import { evidenceFound } from './ai-brief';
import type { AiPeers } from '../../src/lib/ai-peers';
import type { ListedCorp } from './corp-list';

export interface PoolItem { id: string; name: string; year: number; industry?: string; biz?: string }

/** 유사 딜 후보: 2021년부터 오늘까지 상장한 일반·스팩합병 회사, 최근 순 */
export function peerPool(records: IpoRecord[], info: Record<string, { s?: string }>, today: string, fromYear = 2021): PoolItem[] {
  return records
    .filter(r => (r.listingType === 'general' || r.listingType === 'spac_merger') && r.dates.listing && r.dates.listing <= today && Number(r.dates.listing.slice(0, 4)) >= fromYear)
    .sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!))
    .map(r => ({ id: r.id, name: r.name, year: Number(r.dates.listing!.slice(0, 4)),
      ...(r.financials?.industry ? { industry: r.financials.industry } : {}), ...(info[r.id]?.s ? { biz: info[r.id].s } : {}) }));
}

const MK = { KOSPI: '코스피', KOSDAQ: '코스닥' } as const;
/** 후보 목록: 전체 상장사 한 줄씩 (최근 IPO는 'IPO 연도 id=…'와 사업 요약을 붙임), 목록에 없는 최근 IPO는 뒤에 */
export function poolText(pool: PoolItem[], corps: ListedCorp[] = []): string {
  const ipo = new Map(pool.map(p => [p.name, p]));
  const tag = (p: PoolItem) => ` | IPO ${p.year} id=${p.id}${p.biz ? ` | ${p.biz}` : ''}`;
  const lines = corps.map(c => { const p = ipo.get(c.name); ipo.delete(c.name); return `${c.name} | ${MK[c.market]} | ${c.industry || '-'} | ${c.products || '-'}${p ? tag(p) : ''}`; });
  for (const p of ipo.values()) lines.push(`${p.name} | - | ${p.industry ?? '-'} | -${tag(p)}`);
  return lines.join('\n');
}

const str = { type: 'string' } as const;
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
/** 신고서에 적힌 평가 내용만 묻는 칸 */
export const disclosedSchema = () => obj({ method: str, multiple: str, criteria: str, criteria_evidence: str,
  peers: { type: 'array', items: obj({ name: str, evidence: str }) },
  excluded: { type: 'array', items: obj({ name: str, reason: str }) } });
export function peersSchema() {
  return obj({
    disclosed: disclosedSchema(),
    profile: obj({ products: str, customers: str, revenue_model: str, export_share: str }),
    listed: { type: 'array', items: obj({ name: str, reason: str }) },
    similar: { type: 'array', items: obj({ id: str, reason: str }) },
  });
}

export interface PeersOutput {
  disclosed: { method: string; multiple: string; criteria: string; criteria_evidence: string; peers: { name: string; evidence: string }[]; excluded: { name: string; reason: string }[] };
  profile: { products: string; customers: string; revenue_model: string; export_share: string };
  listed: { name: string; reason: string }[];
  similar: { id: string; reason: string }[];
}

/** 근거 구절을 원문과 대조하고, 유사 딜은 후보 목록에 있는 다른 회사만 (중복 없이 5곳까지) */
export function checkPeers(o: PeersOutput, pool: PoolItem[], source: string, selfId: string, corps: ListedCorp[] = [], selfName = '') {
  const byId = new Map(pool.map(p => [p.id, p]));
  const seen = new Set<string>(), dropped: string[] = [], similar: { id: string; name: string; reason: string }[] = [];
  for (const x of o.similar) {
    const p = byId.get(x.id);
    if (!p || x.id === selfId || seen.has(x.id) || similar.length >= 5) { dropped.push(x.id); continue; }
    seen.add(x.id); similar.push({ id: x.id, name: p.name, reason: x.reason });
  }
  const corpBy = new Map(corps.map(c => [c.name, c]));
  const seenL = new Set<string>(), listed: { name: string; market: ListedCorp['market']; industry: string; reason: string }[] = [];
  for (const x of o.listed ?? []) {
    const c = corpBy.get(x.name);
    if (!c || x.name === selfName || seenL.has(x.name) || listed.length >= 8) continue;
    seenL.add(x.name); listed.push({ name: c.name, market: c.market, industry: c.industry, reason: x.reason });
  }
  return {
    listed,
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
- <상장_후보>는 국내 유가·코스닥 상장사 전체입니다 (회사 | 시장 | 업종 | 주요제품, 최근 IPO 회사는 뒤에 'IPO 연도 id=…'와 사업 요약).
- listed: 상장_후보 전체에서 이 회사와 제품·고객·매출 구조가 가장 비슷한 상장사 최대 8곳을 비슷한 순서로. name은 목록의 회사명 그대로. 신고서 비교회사와 겹쳐도 됩니다. reason은 무엇이 같은지 한 줄 (예: "같은 플랜트 기자재 수주형, 수출 비중 90% 이상").
- similar: 'IPO 연도 id=…'가 붙은 회사 중에서만 가장 비슷한 5곳, id는 'id=' 뒤 값 그대로. reason은 한 줄.
- listed와 similar 모두 파는 물건·서비스가 같거나 고객 시장(누가 무엇에 쓰려고 사는가)이 같은 곳만 고릅니다. 플랫폼, B2B 중개, 자체 브랜드, 수주형, 구독형, 기술특례처럼 사업 방식이나 상장 방식만 같은 곳은 고르지 않습니다 (예: 약국 의약품 플랫폼에 축산물 직거래 플랫폼은 안 됨). 업종 이름만 같고 사업이 다른 곳도 마찬가지입니다. 5곳을 채우지 말고 맞는 곳만 고릅니다.
- 투자 권유나 전망은 쓰지 않습니다. 문체는 "~한다/~이다".`;

/** 사용자 메시지와 근거 대조용 원문 */
export function peersPrompt(r: IpoRecord, ex: AiExcerpts): { user: string; source: string } {
  const source = [ex.business, ex.valuation].filter(Boolean).join('\n');
  const user = `회사: ${r.name} (${r.market}, id ${r.id})\n\n<사업의_내용>\n${ex.business ?? '(못 찾음)'}\n</사업의_내용>\n<공모가격_산정>\n${ex.valuation ?? '(못 찾음)'}\n</공모가격_산정>`;
  return { user, source };
}

/** 사이트에 저장할 모양: 원문에서 확인된 비교회사·기준만 남긴다 */
export function toPeers(c: ReturnType<typeof checkPeers>, rcept: string, at: string, model: string, source?: string): AiPeers {
  const d = c.disclosed, sure = (t: string) => source ? keepSourced(tidyText(t), source) : tidyText(t);
  return { rcept, at, model, method: sure(d.method), multiple: sure(d.multiple),
    ...(d.criteriaOk && d.criteria ? { criteria: d.criteria } : {}),
    peers: d.peers.filter(p => p.ok).map(p => tidyName(p.name)), excluded: d.excluded.map(x => ({ ...x, name: tidyName(x.name) })), similar: c.similar, listed: c.listed };
}

/** 만들 회사: from 이후 신고서를 냈거나 상장한 일반 공모, 최근 순. 같은 신고서로 이미 만든 곳은 건너뛴다 */
export function peersTargets(records: IpoRecord[], prev: Record<string, { rcept: string }>, docOf: (r: IpoRecord) => string | undefined,
  limit: number, from: string): { r: IpoRecord; rcept: string }[] {
  const key = (r: IpoRecord) => r.dates.registrationFiled ?? r.dates.listing ?? '';
  return records
    .filter(r => r.listingType === 'general' && ((r.dates.registrationFiled ?? '') >= from || (r.dates.listing ?? '') >= from))
    .sort((a, b) => key(b).localeCompare(key(a)))
    .flatMap(r => { const rcept = docOf(r); return rcept && (prev[r.id]?.rcept ?? '') < rcept ? [{ r, rcept }] : []; })   // 접수번호는 날짜순: 마지막 신고서로 읽은 곳을 처음 것으로 되돌리지 않는다
    .slice(0, limit);
}

export const DISCLOSED_SYSTEM = `당신은 한국 IPO 증권신고서의 '공모가격 산정' 부분을 정리하는 분석가입니다. 발췌문에 적힌 최종 내용만 씁니다.
- method: 평가 방법. multiple: 적용 배수와 비교회사별 배수, 주당 평가가액과 할인율, 희망공모가. criteria: 비교회사 선정 기준. peers: 최종 비교회사. excluded: 기준에서 빠진 후보와 이유. 없으면 빈 문자열이나 빈 배열.
- 정정 전 값과 정정 후 값이 함께 있으면 정정 후 값만 씁니다.
- criteria_evidence 와 peers[].evidence 에는 발췌문에서 그대로 복사한 짧은 구절(40자 이내)을 넣습니다. 고쳐 쓰지 않습니다.
- 투자 권유나 전망은 쓰지 않습니다. 문체는 "~한다/~이다".`;

const bare = (s: string) => s.replace(/[\s,.·()-]/g, '').toLowerCase();
/** 회사 꼬리말((주), ㈜)을 떼고, 전에 쓰던 이름이 있으면 그 이름으로 (한 회사가 두 이름으로 갈라지지 않게) */
export function tidyName(name: string, known: string[] = []): string {
  const n = name.replace(/\s*(㈜|\(주\)|주식회사)\s*/g, ' ').replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
  return known.find(k => bare(n) === bare(k)) ?? known.find(k => bare(k).length >= 4 && bare(n).startsWith(bare(k))) ?? n;
}
/** '발췌문에 없다' 같은 작업용 문장과 괄호를 뺀다 */
export const tidyText = (s: string): string => s.replace(/\([^()]*발췌문[^()]*\)/g, '').split(/(?<=다\.|\)\.)\s+/).filter(x => !x.includes('발췌문')).join(' ').trim();

/** 다시 읽은 평가 내용만 갈아 끼운다. 원문에서 확인되는 비교회사가 없거나 배수가 비면 null (옛 값을 둔다) */
export function mergeDisclosed(prev: AiPeers, d: PeersOutput['disclosed'], source: string, rcept: string, at: string, model: string): AiPeers | null {
  const peers = d.peers.filter(p => evidenceFound(p.evidence, source)).map(p => tidyName(p.name, prev.peers));
  const multiple = keepSourced(tidyText(d.multiple), source), method = keepSourced(tidyText(d.method), source);
  if (!peers.length || !multiple) return null;
  const criteria = d.criteria && evidenceFound(d.criteria_evidence, source) ? tidyText(d.criteria) : undefined;
  const was = prev.excluded.map(x => x.name);
  return { ...prev, rcept, at, model, method, multiple, criteria, peers, excluded: d.excluded.map(x => ({ name: tidyName(x.name, was), reason: tidyText(x.reason) })) };
}
