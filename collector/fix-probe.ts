import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import { fetchDocument } from './sources/dart';
const K = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true }); const nos = (JSON.parse(readFileSync('collector/fixlist.json', 'utf-8')) as { nos: string[] }).nos, out: Record<string, unknown> = {}, fail: string[] = [];
const slim = (t: string) => t.replace(/<(\/?)(\w[\w-]*)([^>]*)>/g, (_, c, n, a) => (/^(TABLE|TR|T[DHUE])$/i.test(n) ? `<${c}${n.toUpperCase()}${(a.match(/\b(?:ROWSPAN|COLSPAN)\s*=\s*"?\d+"?/gi) ?? []).filter((x: string) => !/=\s*"?1"?$/.test(x)).map((x: string) => ' ' + x).join('')}>` : /^(P|BR)$/i.test(n) ? '<BR>' : '')).replace(/\s+/g, ' ');
const go = async (no: string) => {
  const xml = (await fetchDocument(no, K)) ?? ''; if (!xml) throw new Error('empty'); const t: [string, string][] = [];
  for (const m of xml.matchAll(/<TABLE\b[\s\S]*?<\/TABLE>/gi)) { if (m[0].length > 200000) continue; const p = m[0].replace(/<[^>]+>|&cr;|&nbsp;|\s/g, ''); if (/경쟁률|미확약|확약|신청수량/.test(p) && /\d,\d{3}|\d:1/.test(p)) t.push([xml.slice(Math.max(0, m.index! - 900), m.index!).replace(/<[^>]+>|&cr;|&nbsp;/g, ' ').replace(/\s+/g, ' ').slice(-160), slim(m[0]).slice(0, 12000)]); }
  const all = xml.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&cr;/g, ' ').replace(/\s+/g, ' ');
  out[no] = { t: t.slice(-30), s: [...new Set([...all.matchAll(/.{0,100}(?:경쟁률|확약\s?비율|확약한).{0,120}/g)].map(m => m[0]))].slice(-25) };
};
const t0 = Date.now(), total = nos.length; const tick = setInterval(() => console.log(`${Math.round((Date.now() - t0) / 1000)}초 ${Object.keys(out).length}/${total} 실패 ${fail.length}`), 20000);
await Promise.race([new Promise(r => setTimeout(r, 1500000)), Promise.all(Array.from({ length: 3 }, async () => { for (let n = nos.shift(); n; n = nos.shift()) { for (let k = 0; ; k++) { try { await go(n); break; } catch { if (k >= 4) { fail.push(n); break; } await new Promise(r => setTimeout(r, 4000)); } } } }))]); clearInterval(tick);
const e = Object.entries(out); for (let i = 0; i * 250 < e.length; i++) writeFileSync(`out/p${i}.json.gz`, gzipSync(JSON.stringify(Object.fromEntries(e.slice(i * 250, i * 250 + 250))))); writeFileSync('out/log.txt', `${e.length}건 ${Math.round((Date.now() - t0) / 1000)}초 실패 ${fail.join(',')}`);

process.exit(0);
