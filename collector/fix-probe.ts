/** KIND의 기간별 주가를 거래소 종가와 맞댄다. 종가는 메모리에서만 쓰고, 어긋난 회사의 비교 결과만 남긴다 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types'; import { addDays, addMonths } from '../src/lib/dates'; import { normalizeName } from './normalize'; import { parseStockRows } from './sources/krx';
mkdirSync('out', { recursive: true }); const KEY = process.env.KRX_API_KEY!, t0 = Date.now(), log: string[] = [];
const R = (JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[]).filter(r => r.dates.listing && r.dates.listing >= '2016-01-01' && r.prices.firstDayClose), raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')).prices as { name: string; stockCode?: string; listing?: string }[];
const code = new Map(raw.filter(p => p.stockCode).map(p => [normalizeName(p.name), p.stockCode!]));
const want = new Set([...code.values()]); const days: string[] = []; for (let d = '2016-01-04'; d <= '2026-12-30'; d = addDays(d, 1)) { const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w && w < 6) days.push(d); }
const px = new Map<string, Map<string, number>>(), nm = new Map<string, string>(), tr = new Map<string, [string, number]>(), se = new Map<string, string>(); const bad: string[] = []; let rows = 0, sample = '';
const jobs = days.flatMap(d => ['stk', 'ksq'].map(m => [d, m] as const)); let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (i < jobs.length) { const [d, m] = jobs[i++]; for (let k = 0; ; k++) try {
  const res = await fetch(`https://data-dbg.krx.co.kr/svc/apis/sto/${m}_bydd_trd?basDd=${d.replace(/-/g, '')}`, { headers: { AUTH_KEY: KEY }, signal: AbortSignal.timeout(30000) }); if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json(); const list = (j.OutBlock_1 ?? []) as Record<string, string>[]; rows += list.length; if (!sample && list[0]) sample = Object.keys(list[0]).join();
  for (const x of list) { const c = x.ISU_CD.length === 12 ? x.ISU_CD.slice(3, 9) : x.ISU_CD; const v = Number(x.TDD_CLSPRC.replace(/,/g, '')); if (v) { if (!px.has(c)) px.set(c, new Map()); px.get(c)!.set(d, v); nm.set(c, x.ISU_NM); if (x.ACC_TRDVOL !== '0' && d > (tr.get(c)?.[0] ?? '')) tr.set(c, [d, v]); if (d > (se.get(c) ?? '')) se.set(c, d); } } break;
} catch (e) { if (k > 3) { bad.push(`${d}${m} ${String(e).slice(0, 60)}`); break; } await new Promise(r => setTimeout(r, 1500 * (k + 1))); } } }));

const first = new Map<string, string[]>(); for (const [c, p] of px) { const d = [...p.keys()].sort()[0]; if (d > '2016-01-04') first.set(d, [...(first.get(d) ?? []), c]); }
const corp = new Map((JSON.parse(readFileSync('data/corp-list.json', 'utf-8')) as { name: string; code: string }[]).map(c => [normalizeName(c.name), c.code]));
const out: Record<string, unknown> = {}, missing: unknown[] = [];
for (const r of R) { const L = r.dates.listing!, v0 = r.prices.firstDayClose!, f = (r.prices.adjOfferPrice ?? r.offer.finalPrice ?? 1) / (r.offer.finalPrice ?? 1), n = normalizeName(r.name);
  let how = 'name', c = [code.get(n), corp.get(n)].find(x => x && px.get(x)?.has(L));
  if (!c) { const m = (first.get(L) ?? []).filter(x => Math.abs(px.get(x)!.get(L)! * f / v0 - 1) < .003); if (m.length === 1) { c = m[0]; how = 'price'; } }
  if (!c) { missing.push([r.id, r.name, L]); continue; } out[r.id] = { c, how, n: r.name, k: nm.get(c), t: tr.get(c), s: se.get(c), l: r.prices.latest, first: [...px.get(c)!.keys()].sort()[0], L }; }
writeFileSync('out/px.json', JSON.stringify({ out, missing }));
writeFileSync('out/log.txt', `줄 ${rows} ${Math.round((Date.now() - t0) / 1000)}초 실패 ${bad.length}\n찾음 ${Object.keys(out).length} 못 찾음 ${missing.length}\n`);
