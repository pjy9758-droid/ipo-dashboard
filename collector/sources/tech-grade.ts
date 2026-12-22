/** 증권신고서에서 기술특례 전문평가기관의 등급을 읽는다. 문장이 분명할 때만 적고, 'A등급 이상'처럼 요건만 말한 글은 등급으로 보지 않는다 */
import type { TechGrade, TechGrades } from '../../src/lib/tech-grade';
import type { IpoRecord } from '../../src/lib/types';

/** 평가기관: 신고서에 쓰인 이름 → 보여 줄 이름 */
const AGENCIES: [RegExp, string][] = [
  [/기술보증기금/, '기술보증기금'], [/이크레더블/, '이크레더블'], [/(NICE|나이스)\s?평가정보/i, '나이스평가정보'], [/(NICE|나이스)\s?(디앤비|D&B|디엔비)/i, '나이스디앤비'],
  [/한국기업데이터/, '한국기업데이터'], [/한국평가데이터/, '한국평가데이터'], [/SCI\s?평가정보/i, 'SCI평가정보'], [/서울\s?평가정보/, '서울평가정보'], [/한국기술신용평가/, '한국기술신용평가'],
  [/한국발명진흥회/, '한국발명진흥회'], [/한국산업기술진흥원/, '한국산업기술진흥원'], [/한국산업기술\s?평가\s?관리원/, '한국산업기술평가관리원'], [/한국산업기술기획평가원/, '한국산업기술기획평가원'],
  [/한국보건산업진흥원/, '한국보건산업진흥원'], [/한국생명공학연구원/, '한국생명공학연구원'], [/한국과학기술정보연구원/, '한국과학기술정보연구원'], [/한국전자통신연구원/, '한국전자통신연구원'],
  [/한국과학기술기획평가원/, '한국과학기술기획평가원'], [/한국과학기술연구원/, '한국과학기술연구원'], [/과학기술정책연구원/, '과학기술정책연구원'], [/정보통신기술진흥센터/, '정보통신기술진흥센터'],
  [/정보통신기획평가원/, '정보통신기획평가원'], [/한국화학연구원/, '한국화학연구원'], [/한국기계연구원/, '한국기계연구원'], [/한국표준과학연구원/, '한국표준과학연구원'], [/한국에너지기술평가원/, '한국에너지기술평가원'],
  [/한국세라믹기술원/, '한국세라믹기술원'], [/한국재료연구원/, '한국재료연구원'], [/한국식품연구원/, '한국식품연구원'], [/농업기술실용화재단/, '농업기술실용화재단'], [/한국농업기술진흥원/, '한국농업기술진흥원'], [/한국콘텐츠진흥원/, '한국콘텐츠진흥원'],
];
const GR = '(?:AAA|AA|A|BBB|BB|B)', EDGE = '(?<![A-Za-z0-9+\\-&])', END = '(?![A-Za-z0-9+\\-&])';
/** 요건을 말하는 글: 'A등급과 BBB등급 이상' */
const RULE = new RegExp(`${EDGE}${GR}${END}(?:\\s?등급)?(?:\\s?(?:,|과|와|및|/|또는|&)\\s?${GR}${END}(?:\\s?등급)?)*\\s?(?:을|를)?\\s?이상`, 'g');
const RANK = ['B', 'BB', 'BBB', 'A', 'AA', 'AAA'];
const rank = (g: string) => RANK.indexOf(g);

/** 상장을 신청할 수 있는 결과인지: 하나는 A 이상, 다른 하나는 BBB 이상 (떨어진 첫 평가를 거른다) */
const passes = (g: string[]) => { const s = g.map(rank).sort((a, b) => b - a); return s[0] >= rank('A') && (s.length < 2 || s[1] >= rank('BBB')); };

function agenciesIn(text: string): string[] {
  return AGENCIES.map(([re, name]) => ({ name, at: text.search(re) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at).map(x => x.name);
}

function readSentence(cur: string, before: string): TechGrade | undefined {
  const s = cur.replace(RULE, ' ').replace(/^.*받아야\s?하(며|여|고)/, ' ');   // 앞의 요건 설명은 떼고 당사 결과만
  if (!/등급/.test(s) || !/(통보|취득|획득|수령|수취|부여|판정|평가되|평가를 받|받았|받은|받아|득\s?하)/.test(s) || /받아야|하여야|해야|필요합|신용\s?등급|신용평가\s?등급|기업신용|예비\s?기술\s?평가/.test(s)) return undefined;
  if (!/전문\s?평가|기술\s?(성\s?)?평가|평가\s?기관|사업모델/.test(before + cur)) return undefined;
  const hits = [...s.matchAll(new RegExp(`${EDGE}${GR}${END}`, 'g'))].filter(m => /등급/.test(s.slice(m.index!, m.index! + 45)) || /등급\s?(?:은\s|인\s)?(?:[A-Z]{1,3}\s?[,와과및]\s?)?$/.test(s.slice(Math.max(0, m.index! - 14), m.index!)));
  let g = hits.map(m => m[0]);
  if (!g.length || g.length > 3) return undefined;
  const two = /(2|두|양)\s?개?\s?(의\s)?(개\s)?(전문\s?평가\s?)?(기관|개?사|곳)/.test(before + s), all = /모두|각각|공히|(2|두)\s?개?\s?(사|기관)\s?(에게|에서)/.test(s.slice(Math.max(0, hits[0].index! - 60), hits.at(-1)!.index!));
  let a = agenciesIn(s); if (!a.length) a = agenciesIn(before);
  if (g.length === 1 && (two || a.length === 2)) { if (!all) return undefined; g = [g[0], g[0]]; }
  if (g.length === 1 && a.length !== 1 && !/(1|한)\s?개\s?(의\s)?(전문\s?)?(평가\s?)?(기관|사)/.test(s)) return undefined;   // 기관이 하나인지 분명하지 않음
  if (!passes(g)) return undefined;
  const out: TechGrade = { g };
  if (a.length === g.length) { out.a = a; if (new Set(g).size === 1 || /각각|순서대로|차례로/.test(s)) out.o = true; }
  return out;
}

/** 신고서 글에서 등급. 같은 말이 여러 번 나오므로 가장 많이 나온 결과, 같으면 나중 것. 두 기관의 결과가 있으면 기관 하나의 결과보다 먼저 본다 */
export function techGrade(text: string): TechGrade | undefined {
  const sentences = text.replace(/&cr;|&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').split(/(?<=니다\.?)\s?(?=[^)])/);
  const found = new Map<string, { n: number; at: number; v: TechGrade; pairs: Set<string> }>();
  sentences.forEach((cur, i) => {
    if (!/등급/.test(cur)) return;
    const v = readSentence(cur.slice(-900), (sentences[i - 1] ?? '').slice(-400));
    if (!v) return;
    const k = v.g.join(), o = found.get(k);
    const pairs = o?.pairs ?? new Set<string>(); if (v.a && v.o) pairs.add(v.a.map((n, j) => `${n} ${v.g[j]}`).sort().join());
    found.set(k, { n: (o?.n ?? 0) + 1, at: i, v: o && score(o.v) > score(v) ? o.v : v, pairs });
  });
  const top = [...found.values()].sort((x, y) => Number(y.v.g.length > 1) - Number(x.v.g.length > 1) || y.n - x.n || y.at - x.at)[0];
  const names = [...(top?.pairs ?? [])].map(k => k.replace(/ [AB]+/g, ''));
  if (top && new Set(names).size < names.length) { const v = { ...top.v }; delete v.o; return v; }   // 신고서가 앞뒤로 다르게 적음: 누가 어떤 등급을 줬는지 말하지 않는다
  return top?.v;
}
const score = (v: TechGrade) => (v.a ? 1 : 0) + (v.o ? 1 : 0);

export const GRADES_V = 1;
export interface GradesFile { v: number; byId: Record<string, TechGrade | { none: true }> }
/** 기술특례 계열 회사의 첫 증권신고서를 한 번씩만 읽는다. 받지 못한 문서는 적지 않아 다음에 다시 읽는다 */
export async function updateTechGrades(records: IpoRecord[], prev: GradesFile, first: (corp: string) => string | undefined, doc: (rcept: string) => Promise<string | undefined>, limit: number, checked: TechGrades = {}): Promise<GradesFile> {
  const byId: GradesFile['byId'] = prev.v === GRADES_V ? { ...prev.byId } : {};
  for (const [id, v] of Object.entries(checked)) byId[id] = v;   // 원문을 눈으로 대조한 값이 먼저
  let n = 0;
  for (const r of records) {
    if (n >= limit) break;
    const no = r.track && r.track !== 'general' && !byId[r.id] && r.corpCode ? first(r.corpCode) : undefined;
    if (!no) continue;
    n++;
    try { const xml = await doc(no); if (xml) byId[r.id] = techGrade(xml.replace(/<[^>]+>/g, ' ')) ?? { none: true }; } catch (e) { console.log(`기술평가 ${r.name}: ${String(e).slice(0, 100)}`); }
  }
  return { v: GRADES_V, byId };
}
