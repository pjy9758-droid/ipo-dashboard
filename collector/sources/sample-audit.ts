import type { IpoRecord } from '../../src/lib/types';

/** 매주 무작위 회사의 화면 값이 공시 원문에 그대로 적혀 있는지 찾는다. 읽기 프로그램을 쓰지 않아, 그 프로그램의 실수도 잡힌다 */
export interface Item { label: string; v: number; kind: 'won' | 'million' | 'ratio' }
export interface SampleRun { at: string; companies: number; values: number; bad: { name: string; what: string }[]; /** 원문을 받지 못한 회사 */ unread: number }

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
export const pickSample = (records: IpoRecord[], day: string, n: number): IpoRecord[] =>
  records.filter(r => (r.listingType === 'general' || r.listingType === 'transfer') && r.corpCode && r.dates.listing && r.offer.finalPrice).map(r => ({ r, h: hash(`${day}|${r.id}`) })).sort((a, b) => a.h - b.h).slice(0, n).map(x => x.r);

export function itemsOf(r: IpoRecord): Item[] {
  const out: Item[] = [], add = (label: string, v: number | undefined, kind: Item['kind']) => { if (v) out.push({ label, v: Math.abs(v), kind }); }, s = r.statements?.find(x => !x.interim);
  add('공모가', r.offer.finalPrice, 'won'); add('희망가 하단', r.offer.priceBandLow, 'won'); add('희망가 상단', r.offer.priceBandHigh, 'won'); add('공모금액', r.offer.amountKrw, 'won');
  add('기관경쟁률', r.results.institutionalCompetition, 'ratio'); add('일반경쟁률', r.results.retailCompetition, 'ratio');
  if (s) { add(`${s.year}년 매출액`, s.revenue, 'million'); add(`${s.year}년 영업이익`, s.operatingIncome, 'million'); add(`${s.year}년 순이익`, s.netIncome, 'million'); add(`${s.year}년 자기자본`, s.equity, 'million'); }
  return out;
}

export function missing(items: Item[], text: string): Item[] {
  const nums = [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(m => Number(m[0].replace(/,/g, ''))).filter(Number.isFinite), won = new Set(nums), mil = new Set(nums.flatMap(n => [n, Math.round(n / 1e3), Math.round(n / 1e6)]));
  return items.filter(i => (i.kind === 'won' ? !won.has(i.v) : i.kind === 'million' ? !mil.has(i.v) : !nums.some(n => Math.abs(n - i.v) < .051)));
}
