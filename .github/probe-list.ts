// 공시 목록: 전체(C)와 지분증권 신고(C001)가 같은 IPO 묶음을 만드는지. 키는 출력하지 않는다
import { readFileSync } from 'node:fs';
import { groupDartFilings, parseDartList, type DartListRow } from '../collector/sources/dart';
import { addDays } from '../src/lib/dates';
const K = process.env.DART_API_KEY!, raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')), to = '2026-12-24', from = '2024-12-24';
const get = async (u: string) => { for (let i = 0; ; i++) { try { return JSON.parse(await (await fetch(u)).text()); } catch (e) { if (i > 3) throw new Error('fail'); } } };
const list = async (ty: string) => { const t = Date.now(); let n = 0; const wins: [string, string][] = []; for (let s = from; s <= to; s = addDays(s, 90)) wins.push([s, addDays(s, 89) < to ? addDays(s, 89) : to]);
  const parts = await Promise.all(wins.map(async ([a, b]) => { const o: DartListRow[] = []; for (let p = 1; ; p++) { const j = await get(`https://opendart.fss.or.kr/api/list.json?crtfc_key=${K}&bgn_de=${a.replace(/-/g, '')}&end_de=${b.replace(/-/g, '')}&${ty}&page_no=${p}&page_count=100`); n++; o.push(...parseDartList(j)); if (j.status !== '000' || p >= Number(j.total_page ?? 1)) break; } return o; }));
  console.log(`결과 ${ty}: ${n}쪽 ${parts.flat().length}줄 ${((Date.now() - t) / 1000).toFixed(0)}초`); return parts.flat(); };
const all = await list('pblntf_ty=C'), eq = await list('pblntf_detail_ty=C001'), etc = await list('pblntf_detail_ty=C005');
console.log('결과 예탁증권 줄: C005에', etc.filter(r => r.reportName.includes('예탁')).length, '전체에', all.filter(r => r.reportName.includes('예탁')).length);
const one = [...eq, ...etc];
const cands = [...raw.offerings, ...raw.prices.map((p: any) => ({ name: p.name, registrationFiled: addDays(p.listing, -45) }))];
for (const [name, c] of [['KIND 후보', cands], ['후보 없음', undefined]] as const) { const f = (x: DartListRow[]) => new Map(groupDartFilings(x, c as never).map(g => [g.initial?.rceptNo, JSON.stringify([g.initial, g.final, g.amended, g.issuance, g.prospectus, g.withdrawn, g.lastFiled])]));
  const a = f(all), b = f(one); const diff = [...a].filter(([k, v]) => b.get(k) !== v); console.log(`결과 ${name}: 전체 ${a.size}묶음, C001 ${b.size}묶음, 다름 ${diff.length}`);
  for (const [k, v] of diff.slice(0, 6)) { const x = JSON.parse(v), y = JSON.parse(b.get(k) ?? '[]'); console.log('결과   ', x.map((z: any, i: number) => JSON.stringify(z) === JSON.stringify(y[i]) ? '' : `${i}:${z?.reportName ?? z}→${y[i]?.reportName ?? y[i]}`).filter(Boolean).join(' | ')); } }
