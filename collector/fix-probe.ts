/** KIND의 기간별 주가를 거래소 종가와 맞댄다. 종가는 메모리에서만 쓰고, 어긋난 회사의 비교 결과만 남긴다 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types'; import { addDays, addMonths } from '../src/lib/dates'; import { normalizeName } from './normalize'; import { parseStockRows } from './sources/krx';
mkdirSync('out', { recursive: true }); const KEY = process.env.KRX_API_KEY!, t0 = Date.now(), log: string[] = [];
const R = (JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[]).filter(r => r.dates.listing && r.dates.listing >= '2016-01-01' && r.prices.firstDayClose), raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')).prices as { name: string; stockCode?: string; listing?: string }[];
const code = new Map(raw.filter(p => p.stockCode).map(p => [normalizeName(p.name), p.stockCode!]));
const want = new Set([...code.values()]); const days: string[] = []; for (let d = '2016-01-04'; d <= '2026-12-30'; d = addDays(d, 1)) { const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w && w < 6) days.push(d); }
const px = new Map<string, Map<string, number>>(), nm = new Map<string, string>(), sh = new Map<string, Map<string, number>>(); const bad: string[] = []; let rows = 0, sample = '';
const jobs = days.flatMap(d => ['stk', 'ksq'].map(m => [d, m] as const)); let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (i < jobs.length) { const [d, m] = jobs[i++]; for (let k = 0; ; k++) try {
  const res = await fetch(`https://data-dbg.krx.co.kr/svc/apis/sto/${m}_bydd_trd?basDd=${d.replace(/-/g, '')}`, { headers: { AUTH_KEY: KEY }, signal: AbortSignal.timeout(30000) }); if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json(); const list = (j.OutBlock_1 ?? []) as Record<string, string>[]; rows += list.length; if (!sample && list[0]) sample = Object.keys(list[0]).join();
  for (const x of list) { const c = x.ISU_CD.length === 12 ? x.ISU_CD.slice(3, 9) : x.ISU_CD; const v = Number(x.TDD_CLSPRC.replace(/,/g, '')); if (v) { if (!px.has(c)) px.set(c, new Map()); px.get(c)!.set(d, v); nm.set(c, x.ISU_NM); if (!sh.has(c)) sh.set(c, new Map()); sh.get(c)!.set(d, Number(x.LIST_SHRS.replace(/,/g, ''))); } } break;
} catch (e) { if (k > 3) { bad.push(`${d}${m} ${String(e).slice(0, 60)}`); break; } await new Promise(r => setTimeout(r, 1500 * (k + 1))); } } }));

const first = new Map<string, string[]>(); for (const [c, p] of px) { const d = [...p.keys()].sort()[0]; if (d > '2016-01-04') first.set(d, [...(first.get(d) ?? []), c]); }
const corp = new Map((JSON.parse(readFileSync('data/corp-list.json', 'utf-8')) as { name: string; code: string }[]).map(c => [normalizeName(c.name), c.code]));
const F = { month1: 1, month3: 3, month6: 6, year1: 12 } as const, off: Record<string, Record<string, number>> = {}, out: unknown[] = [], missing: unknown[] = [], absent: unknown[] = [], fd: unknown[] = [], now: unknown[] = []; let same = 0;
const bump = (a: string, b: string | number) => { (off[a] ??= {})[b] = (off[a][b] ?? 0) + 1; };
for (const r of R) { const L = r.dates.listing!, v0 = r.prices.firstDayClose!, f = (r.prices.adjOfferPrice ?? r.offer.finalPrice ?? 1) / (r.offer.finalPrice ?? 1);
  const at = first.get(L) ?? [], n = normalizeName(r.name); let c = [code.get(n), corp.get(n)].find(x => x && px.get(x)?.has(L));
  if (!c) { const m = at.filter(x => Math.abs(px.get(x)!.get(L)! * f / v0 - 1) < .003); if (m.length === 1) c = m[0]; }
  if (!c) { missing.push([r.name, L, v0, f, at.map(x => [nm.get(x), px.get(x)!.get(L)])]); continue; }
  const p = px.get(c)!, ds = [...p.keys()].sort(), i0 = ds.indexOf(L), q0 = p.get(L)!, g = v0 / q0; if (Math.abs(g / f - 1) < .004) same++; else fd.push([r.id, r.name, nm.get(c), L, v0, r.offer.finalPrice, r.prices.adjOfferPrice, q0]);
  const S0 = sh.get(c)!, ratios = [f, g, 1]; const all = Object.keys(F).map(k => [k, r.prices[k as keyof typeof F]] as const);
  for (const [k, v] of all) { const N = { month1: 20, month3: 60, month6: 120, year1: 240 }[k as 'month1']; if (v == null) { if (ds.length - i0 > N + 15) absent.push([r.id, r.name, L, k, p.get(ds[i0 + N - 1]), p.get(ds[i0 + N]), f]); continue; }
    const win: [number, number][] = []; for (let j = N - 14; j <= N + 14; j++) { const d = ds[i0 + j]; if (d) win.push([j, p.get(d)!]); }
    // 상장 뒤 분할·무상증자로 그날까지 일부가 반영된 비율도 본다
    const hit = win.filter(([, q]) => ratios.some(x => Math.abs(q * x / v - 1) < .003)).sort((a, b) => Math.abs(a[0] - N) - Math.abs(b[0] - N))[0];
    bump(k, hit ? hit[0] - N : '없음'); const e = win.find(x => x[0] === N), e1 = win.find(x => x[0] === N - 1);
    if (!hit || Math.abs(hit[0] - N) > 1) out.push([r.id, r.name, L, k, v, 'f', +f.toFixed(4), e?.[1], e1?.[1], '비', e && +(v / e[1]).toFixed(4), e1 && +(v / e1[1]).toFixed(4), '주식수', S0.get(L), S0.get(ds[i0 + N] ?? ''), S0.get(ds.at(-1)!)]); }
  const l = r.prices.latest, ld = r.prices.latestDate, q = ld && p.get(ld); if (l && q) { if (q !== l) now.push([r.id, r.name, nm.get(c), l, ld, q, ds.slice(-3).map(d => [d, p.get(d)])]); else bump('latest', '같음'); } else bump('latest', l ? '시세 없음' : '값 없음'); }
writeFileSync('out/px.json', JSON.stringify({ same, off, fd, now, out, missing, absent }));
writeFileSync('out/log.txt', `줄 ${rows} ${Math.round((Date.now() - t0) / 1000)}초 실패 ${bad.length} ${bad.slice(0, 5).join(' | ')}\n첫날 같음 ${same} 어긋남 ${out.length} 없음 ${missing.length}\n`); console.log(readFileSync('out/log.txt', 'utf-8'));
