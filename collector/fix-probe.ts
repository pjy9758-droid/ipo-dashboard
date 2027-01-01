/** 현재가가 어긋난 일곱 곳과 큐리오시스의 종가와 상장주식 수가 언제 바뀌었는지 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { addDays } from '../src/lib/dates';
mkdirSync('out', { recursive: true }); const KEY = process.env.KRX_API_KEY!, W = ['241820', '217480', '245620', '080720', '352770', '203400', '376930', '494120', '344050'], out: unknown[] = [], info: Record<string, unknown> = {};
const names = ['피씨엘', '에스디생명공학', 'EDGC', '한국유니온제약', '부광유니파마', '셀레스트라', '에이비온', '큐에이드', '큐리오시스'];
const days: string[] = []; for (let d = '2023-06-01'; d <= '2026-12-30'; d = addDays(d, 1)) { const w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w && w < 6) days.push(d); }
const H = new Map<string, [string, number, number, string, string][]>(), jobs = days.flatMap(d => ['stk', 'ksq'].map(m => [d, m] as const)); let i = 0, bad = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (i < jobs.length) { const [d, m] = jobs[i++]; for (let k = 0; ; k++) try {
  const res = await fetch(`https://data-dbg.krx.co.kr/svc/apis/sto/${m}_bydd_trd?basDd=${d.replace(/-/g, '')}`, { headers: { AUTH_KEY: KEY }, signal: AbortSignal.timeout(30000) }); if (!res.ok) throw new Error('HTTP ' + res.status);
  for (const x of ((await res.json()).OutBlock_1 ?? []) as Record<string, string>[]) { if (!W.includes(x.ISU_CD) && !names.includes(x.ISU_NM)) continue; const n = (v: string) => Number(v.replace(/,/g, '')); if (!H.has(x.ISU_NM)) H.set(x.ISU_NM, []); H.get(x.ISU_NM)!.push([d, n(x.TDD_CLSPRC), n(x.LIST_SHRS), x.CMPPREVDD_PRC, x.ACC_TRDVOL]); } break;
} catch { if (k > 3) { bad++; break; } await new Promise(r => setTimeout(r, 1500 * (k + 1))); } } }));
for (const [n, h] of H) { h.sort((a, b) => a[0].localeCompare(b[0])); const ev = h.filter((x, j) => !j || j === h.length - 1 || x[2] !== h[j - 1][2] || (h[j - 1][4] === '0') !== (x[4] === '0') || (x[4] === '0' && x[1] !== h[j - 1][1])); info[n] = ev.slice(-16); }
writeFileSync('out/px.json', JSON.stringify(info)); writeFileSync('out/log.txt', `실패 ${bad} 종목 ${[...H.keys()].join(', ')}\n`); console.log(out.length);
