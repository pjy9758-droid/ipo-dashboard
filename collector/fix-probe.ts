/** KIND의 기간별 주가를 거래소 종가와 맞댄다. 종가는 메모리에서만 쓰고, 어긋난 회사의 비교 결과만 남긴다 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types'; import { addDays, addMonths } from '../src/lib/dates'; import { normalizeName } from './normalize'; import { parseStockRows } from './sources/krx';
mkdirSync('out', { recursive: true }); const KEY = process.env.KRX_API_KEY!, t0 = Date.now(), log: string[] = [];
const R = (JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[]).filter(r => r.dates.listing && r.dates.listing >= '2016-01-01' && r.prices.firstDayClose), raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')).prices as { name: string; stockCode?: string; listing?: string }[];
const code = new Map(raw.filter(p => p.stockCode).map(p => [normalizeName(p.name), p.stockCode!]));
const want = new Set([...code.values()]); const days: string[] = []; for (let d = '2016-01-04'; d <= '2026-12-30'; d = addDays(d, 1)) { const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w && w < 6) days.push(d); }
const px = new Map<string, Map<string, number>>(); const bad: string[] = []; let rows = 0, sample = '';
const jobs = days.flatMap(d => ['stk', 'ksq'].map(m => [d, m] as const)); let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (i < jobs.length) { const [d, m] = jobs[i++]; for (let k = 0; ; k++) try {
  const res = await fetch(`https://data-dbg.krx.co.kr/svc/apis/sto/${m}_bydd_trd?basDd=${d.replace(/-/g, '')}`, { headers: { AUTH_KEY: KEY }, signal: AbortSignal.timeout(30000) }); if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json(); const list = (j.OutBlock_1 ?? []) as Record<string, string>[]; rows += list.length; if (!sample && list[0]) sample = Object.keys(list[0]).join();
  for (const x of list) { const c = x.ISU_CD.length === 12 ? x.ISU_CD.slice(3, 9) : x.ISU_CD; if (!want.has(c)) continue; const v = Number(x.TDD_CLSPRC.replace(/,/g, '')); if (v) { if (!px.has(c)) px.set(c, new Map()); px.get(c)!.set(d, v); } } break;
} catch (e) { if (k > 3) { bad.push(`${d}${m} ${String(e).slice(0, 60)}`); break; } await new Promise(r => setTimeout(r, 1500 * (k + 1))); } } }));
const F = { firstDayClose: 0, month1: 1, month3: 3, month6: 6, year1: 12 } as const, off: Record<string, Record<string, number>> = {}, out: unknown[] = [], missing: unknown[] = [], absent: unknown[] = [];
for (const r of R) { const c = code.get(normalizeName(r.name)), p = c ? px.get(c) : undefined, L = r.dates.listing!; if (!p) { missing.push([r.name, L, c]); continue; }
  const first = [...p.keys()].sort()[0], f = (r.prices.adjOfferPrice ?? r.offer.finalPrice ?? 1) / (r.offer.finalPrice ?? 1);
  for (const [k, m] of Object.entries(F)) { const v = r.prices[k as keyof typeof F], T = m ? addMonths(L, m) : L, near: [number, number][] = []; for (let o = -12; o <= 12; o++) { const q = p.get(addDays(T, o)); if (q) near.push([o, q]); }
    if (v == null) { if (T <= '2026-12-20' && near.length) absent.push([r.name, L, k, near.filter(x => Math.abs(x[0]) < 4)]); continue; }
    const hit = near.filter(([, q]) => Math.abs(q * f / v - 1) < .003).sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]))[0]; (off[k] ??= {})[hit ? hit[0] : '없음'] = ((off[k] ??= {})[hit ? hit[0] : '없음'] ?? 0) + 1;
    if (!hit || Math.abs(hit[0]) > 5) out.push([r.id, r.name, L, c, k, 'KIND', v, '조정', +f.toFixed(4), '첫 시세일', first, 'KRX', near.filter(x => x[0] >= -4 && x[0] <= 4)]); }
  const l = r.prices.latest, ld = r.prices.latestDate, q = ld && p.get(ld); if (l && q && q !== l) out.push([r.id, r.name, L, c, 'latest', l, ld, q]); else (off.latest ??= {})[l && q ? '같음' : '시세 없음'] = (off.latest[l && q ? '같음' : '시세 없음'] ?? 0) + 1; }
writeFileSync('out/px.json', JSON.stringify({ off, out, missing, absent }));
writeFileSync('out/log.txt', `거래일 ${days.length} 줄 ${rows} ${Math.round((Date.now() - t0) / 1000)}초 실패 ${bad.length} ${bad.slice(0, 5).join(' | ')}\n${sample}\n어긋남 ${out.length} 없음 ${missing.length}\n`); console.log(readFileSync('out/log.txt', 'utf-8'));
