import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import { fetchDocument } from './sources/dart';
const K = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true }); const nos: string[] = JSON.parse(readFileSync('collector/fixlist.json', 'utf-8')), out: Record<string, unknown> = {}, fail: string[] = [];
const slim = (t: string) => t.replace(/<(\/?)(\w[\w-]*)([^>]*)>/g, (_, c, n, a) => (/^(TABLE|TR|T[DHUE])$/i.test(n) ? `<${c}${n.toUpperCase()}${(a.match(/\b(?:ROWSPAN|COLSPAN)\s*=\s*"?\d+"?/gi) ?? []).filter((x: string) => !/=\s*"?1"?$/.test(x)).map((x: string) => ' ' + x).join('')}>` : ' ')).replace(/&nbsp;|&#160;|&cr;/g, ' ').replace(/\s+/g, ' ');
const go = async (no: string) => {
  const xml = (await fetchDocument(no, K)) ?? ''; if (!xml) throw new Error('empty'); const fee: string[] = [], flo: string[] = [];
  for (const m of xml.matchAll(/<TABLE\b[\s\S]*?<\/TABLE>/gi)) { const t = m[0]; if (t.length > 400000) continue; const p = t.replace(/<[^>]+>|&cr;|\s/g, '');
    if (/인수수수료|인수대가|발행제비용|인수금액/.test(p) && p.length < 6000) fee.push(slim(t)); else if (/유통|매각제한|보호예수|의무보유|매도금지/.test(p) && /\d,\d{3}/.test(p) && p.length < 20000) flo.push(slim(t)); }
  const all = xml.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&cr;/g, ' ').replace(/\s+/g, ' '), pick = (re: RegExp, k: number) => [...new Set([...all.matchAll(re)].map(m => m[0].trim()))].slice(0, k);
  out[no] = { fee: [...new Set(fee)].slice(0, 30), flo: [...new Set(flo)].slice(0, 30), fs: pick(/.{0,140}(?:인수\s?수수료|인수\s?대가).{0,160}/g, 14), ls: pick(/.{0,200}유통\s?가능.{0,200}/g, 24), ps: pick(/.{0,60}상장\s?예정\s?주식\s?(?:총)?수.{0,90}/g, 6) };
};
const t0 = Date.now(); await Promise.all(Array.from({ length: 5 }, async () => { for (let n = nos.shift(); n; n = nos.shift()) { for (let k = 0; ; k++) { try { await go(n); break; } catch { if (k >= 2) { fail.push(n); break; } await new Promise(r => setTimeout(r, 4000 * (k + 1))); } } } }));
const e = Object.entries(out); for (let i = 0; i * 250 < e.length; i++) writeFileSync(`out/p${i}.json.gz`, gzipSync(JSON.stringify(Object.fromEntries(e.slice(i * 250, i * 250 + 250))))); writeFileSync('out/log.txt', `${e.length}건 ${Math.round((Date.now() - t0) / 1000)}초 fail ${fail.join()}`);
