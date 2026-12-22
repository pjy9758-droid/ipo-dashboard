import type { AiPeers } from './ai-peers';
import type { IpoRecord } from './types';

/** 비슷한 딜의 기준: 파는 물건·서비스가 같거나 고객 시장이 같아야 한다. 플랫폼·자체 브랜드·수주처럼 사업 방식만 같은 곳은 뺀다.
 *  이 기준을 세우기 전(2026-12-23)에 AI가 고른 추천을 하나씩 읽고 뺀 목록. 그 뒤의 추천은 프롬프트(collector/sources/ai-peers.ts)가 같은 기준을 쓴다 */
const DROP: Record<string, string[]> = {
  바로팜: ['미트박스', '딜리셔스'], 미트박스: ['블루엠텍', '딜리셔스', '바로팜'], 딜리셔스: ['미트박스', '바로팜', '원티드랩'], 레몬헬스케어: ['쿠콘', '더즌'],
  세나테크놀로지: ['케이앤에스아이앤씨', '동인기연'], 크리에이츠: ['에이럭스', '스코넥'], 하나에어로: ['현대힘스'], 채비: ['대명에너지'], 삼진식품: ['나라셀라'],
  데이원컴퍼니: ['밀리의서재'], 레메디: ['민테크'], 액스비스: ['퓨런티어'], 그래피: ['넥스트바이오메디컬'], 폴레드: ['에이피알', '마녀공장', '스튜디오삼익', '와이즈플래닛컴퍼니'],
  니어스랩: ['스트라드비젼'], 달바글로벌: ['에이치피오'], 유캐스트: ['코츠테크놀로지'], 엔알비: ['씨케이솔루션', '영광', '롯데렌탈'], '(주)이노테크': ['나래나노텍'],
  피스피스스튜디오: ['달바글로벌', '마녀공장'], 에이유브랜즈: ['스튜디오삼익', '와이즈플래닛컴퍼니'], 와이즈플래닛컴퍼니: ['에이피알', '마녀공장'],
};
const key = (s: string) => s.replace(/㈜|\(주\)|주식회사|\s/g, '');

/** 신고서 비교회사 가운데 딜 기록이 있는 곳을 먼저, 나머지를 AI 추천으로. 상호가 바뀐 회사는 지금 기록에 잇는다 */
export function settleSimilar(id: string, p: AiPeers, records: IpoRecord[]): AiPeers {
  const byId = new Map(records.map(r => [r.id, r])), byName = nameIndex(records), me = byId.get(id), drop = DROP[me?.name ?? ''] ?? [];
  const out: AiPeers['similar'] = [];
  const find = (name: string) => byName.get(key(name));
  const ai = p.similar.flatMap(x => { const r = byId.get(x.id) ?? find(x.name); return r ? [{ r, x }] : []; });
  const has = (r: IpoRecord) => r.id === id || out.some(o => o.id === r.id);
  for (const n of p.peers) {
    const r = find(n); if (!r || !r.dates.listing || r.listingType !== 'general' || has(r)) continue;
    out.push({ id: r.id, name: r.name, reason: ai.find(a => a.r.id === r.id)?.x.reason ?? '', filing: true });
  }
  for (const { r, x } of ai) if (!has(r) && !drop.includes(x.name) && !drop.includes(r.name)) out.push({ id: r.id, name: r.name, reason: x.reason });
  return { ...p, similar: out };
}

const cache = new WeakMap<IpoRecord[], Map<string, IpoRecord>>();
function nameIndex(records: IpoRecord[]): Map<string, IpoRecord> {
  let m = cache.get(records); if (m) return m;
  m = new Map();
  // 지금 이름이 옛 이름보다, 상장한 기록이 청구만 한 기록보다 먼저
  const rank = [...records].sort((a, b) => Number(!!b.dates.listing) - Number(!!a.dates.listing));
  for (const r of rank) if (!m.has(key(r.name))) m.set(key(r.name), r);
  for (const r of rank) for (const n of r.formerNames ?? []) if (!m.has(key(n))) m.set(key(n), r);
  cache.set(records, m); return m;
}
