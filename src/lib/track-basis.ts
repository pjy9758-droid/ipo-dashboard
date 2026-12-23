import type { ListingTrack } from './types';

/** 트랙 근거: t는 신고서가 스스로 밝힌 트랙, q는 그 문장 */
export type TrackBasis = { t: ListingTrack; q: string };
export type TrackBases = Record<string, TrackBasis | { none: true }>;

const NOT = /(기술\s?성장\s?기업|특례\s?(상장\s?)?(기업|대상)?|이익\s?미실현\s?기업)\s?(에|에는|이|은)?\s?(해당(하지|되지)\s?않|아닙니다|아님|아닌\s?일반)|기술\s?성장\s?기업의\s?요건으로[^.]{0,20}상장을?\s?하지\s?않/;
/** 할인율 표본으로 든 다른 회사들, 비교회사 설명, 상장요건 표 */
const OTHERS = /(신규\s?)?상장(한|된)\s?[^.]{0,30}(기업|추천|미실현|특례)|일반\s?기업\s?및\s?(기술\s?성장|기술\s?특례)|(당사|동사)와\s?(동일|유사)한|통해\s?상장한|①|택일|해당\s?사항\s?없음/;
/** 규정 문구: 성장성 추천과 사업모델 특례가 함께 쓴다. 이 말뿐이면 성장성 추천으로 보되, 사업모델이라 밝힌 문장이 있으면 그쪽이 맞다 */
const LEGAL = /성장성을\s?평가하여\s?추천한/;
const TRACKS: [ListingTrack, RegExp][] = [
  ['growth', /성장성\s?['’"]?\s?(특례|추천)/],
  ['bizmodel', /사업\s?모델\s?(기업|특례|평가\s?특례|\s?등에\s?대한\s?평가)/],
  ['growth', LEGAL],
  ['tech', /기술\s?성장\s?(기업|특례)|기술\s?특례|기술\s?(성\s?)?평가\s?특례|혁신\s?기술\s?기업/],
  ['unprofitable', /이익\s?미실현/],
];
/** 회사가 그 제도를 적용받는다는 말 */
const APPLIED = /적용|으로서|기업으로|통한\s?코스닥|상장되는|추진|요건에\s?충족|요건을\s?충족|에\s?해당(합|하는|하여|하며)|기업입니다|자격을\s?부여/;
/** 심사 승인이나 상장요건을 말하는 문장이 가장 분명한 근거다 */
const DIRECT = /상장\s?요건\s?중|상장\s?예비\s?심사\s?(신청\s?|청구\s?)?(승인|를|을)|요건을\s?기반으로|상장\s?규정[^.]{0,60}(의하여|의한|따른|따라)|금번\s?공모/;

const LONG = 180;
/** 너무 긴 문장은 트랙을 밝힌 절이 끝나는 쉼표에서 멈춘다 */
function brief(q: string, k: number): string {
  if (q.length <= LONG) return `${q}.`;
  const c = q.indexOf(',', k); return c > 0 && c < q.length - 20 ? `${q.slice(0, c)} (이하 생략)` : `${q}.`;
}

export function trackBasis(text: string): TrackBasis | undefined {
  const seen = new Map<string, { t: ListingTrack; q: string; n: number; s: number }>();
  for (const raw of text.replace(/\s+/g, ' ').split(/(?<=[다음])\s?\.(?=\s|$|[가-힣])/)) {
    const at = [...raw.matchAll(/(당사|동사)(?!자)/g)].map(m => m.index);
    if (!at.length) continue;
    const like = raw.match(/(당사|동사)와\s?같은\s?(비바이오\s?)?기술\s?성장\s?기업의[^.]*$/);   // 할인율 표본을 말하며 스스로를 기술성장기업이라 부름
    if (like && !seen.has(`${like[0]}.`)) { seen.set(`${like[0]}.`, { t: 'tech', q: `${like[0]}.`, n: 1, s: 1 }); continue; }
    if (OTHERS.test(raw)) continue;
    const no = NOT.test(raw);
    const found = TRACKS.find(([, re]) => re.test(raw)), k = found ? raw.search(found[1]) : -1;
    if (!found || (!no && !APPLIED.test(raw))) continue;
    if (no && !/(기술\s?성장\s?기업|특례\s?상장)/.test(raw)) continue;   // '사업모델 특례에는 해당하지 않음'은 기술특례 회사도 쓴다
    const near = no ? raw.search(NOT) : k, before = at.filter(i => i < near && !/^(당사|동사)와 같/.test(raw.slice(i)));
    const start = before.filter(i => /^(당사|동사)[는가]/.test(raw.slice(i))).at(-1) ?? before[0]; if (start === undefined || near - start > 200) continue;
    const q = brief(raw.slice(start).trim(), near - start), t: ListingTrack = no ? 'general' : found[0];
    const o = seen.get(q); if (o) { o.n++; continue; }
    seen.set(q, { t, q, n: 1, s: /의무\s?보유|보호\s?예수|아래와\s?같/.test(raw) ? 0 : DIRECT.test(raw) ? 2 : 1 });
  }
  const all = [...seen.values()];
  if (!all.length) {
    const box = text.replace(/\s+/g, ' ').match(/특례상장\s?(?:유형|등\s?여부)\s?(?:특례상장\s?(?:등\s?)?적용법규\s?)?(?:해당\s?사항\s?없음\s?|-\s?){0,3}((?:이익\s?미실현|기술\s?성장|기술\s?특례|성장성\s?추천|사업\s?모델)[가-힣]*(?:\s(?:트랙|특례|기업))?)/)?.[1];
    const t = box && TRACKS.find(([, re]) => re.test(box) || re.test(`${box} 특례`))?.[0];
    return t ? { t, q: `특례상장 유형 칸에 ‘${box.replace(/(기업|특례)(?:의|에|을|를)?(?:코스닥.*)?$/, '$1')}’으로 적음` } : undefined;
  }
  const special = all.filter(x => x.t !== 'general'), pool = special.length ? special : all;
  const s = Math.max(...pool.map(x => x.s)), top = pool.filter(x => x.s === s);
  // 같은 무게면 좁은 제도(성장성 추천, 사업모델)가 넓은 말(기술성장기업)보다 정확하다
  const order = ['growth', 'bizmodel', 'tech', 'unprofitable', 'general'], t = order.find(o => top.some(x => x.t === o)) as ListingTrack;
  const sure = t === 'growth' && !top.some(x => x.t === 'growth' && TRACKS[0][1].test(x.q)) ? all.filter(x => x.t === 'bizmodel') : [];
  if (sure.length) return { t: 'bizmodel', q: sure.sort((a, b) => b.s - a.s || a.q.length - b.q.length)[0].q };
  const best = top.filter(x => x.t === t).sort((a, b) => a.q.length - b.q.length)[0];
  return { t, q: best.q };
}
