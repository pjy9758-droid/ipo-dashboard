import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import { fetchDocument } from './sources/dart';
const K = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true }); const list = JSON.parse(readFileSync('collector/fixlist.json', 'utf-8')) as { fs: string[]; ai: string[] }, ai = new Set(list.ai), fs = new Set(list.fs), nos = [...new Set([...list.fs, ...list.ai])], out: Record<string, unknown> = {}, num: Record<string, string[]> = {}, fail: string[] = [];
const slim = (t: string) => t.replace(/<(\/?)(\w[\w-]*)([^>]*)>/g, (_, c, n, a) => (/^(TABLE|TR|T[DHUE])$/i.test(n) ? `<${c}${n.toUpperCase()}${(a.match(/\b(?:ROWSPAN|COLSPAN)\s*=\s*"?\d+"?/gi) ?? []).filter((x: string) => !/=\s*"?1"?$/.test(x)).map((x: string) => ' ' + x).join('')}>` : /^(P|BR)$/i.test(n) ? '<BR>' : '')).replace(/\s+/g, ' ');
const go = async (no: string) => {
  const xml = (await fetchDocument(no, K)) ?? ''; if (!xml) throw new Error('empty');
  if (ai.has(no)) num[no] = [...new Set(xml.replace(/<[^>]+>/g, ' ').match(/\d[\d,]*(?:\.\d+)?/g) ?? [])];
  if (!fs.has(no)) { out[no] = null; return; }
  const heads = [...xml.matchAll(/<TITLE\b[^>]*>([\s\S]*?)<\/TITLE>/gi)].map(m => ({ at: m.index!, t: m[1].replace(/<[^>]+>|&nbsp;|\s/g, '') })), t: [string, string, string][] = [];
  heads.forEach((h, i) => { if (!/요약.{0,4}재무(정보|제표|사항|현황)|^1\.?재무(정보|제표)/.test(h.t)) return; const sec = xml.slice(h.at, heads[i + 1]?.at ?? h.at + 400000).slice(0, 400000);
    for (const m of sec.matchAll(/<TABLE\b[\s\S]*?<\/TABLE>/gi)) { if (t.length >= 8) break; const p = m[0].replace(/<[^>]+>|&cr;|&nbsp;|\s/g, ''); if (/자산|매출|영업수익|순이익|순손실|단위/.test(p)) t.push([h.t.slice(0, 40), sec.slice(Math.max(0, m.index! - 1500), m.index!).replace(/<[^>]+>|&cr;|&nbsp;/g, ' ').replace(/\s+/g, ' ').slice(-220), slim(m[0]).slice(0, 20000)]); } });
  out[no] = { t, heads: t.length ? undefined : heads.map(h => h.t.slice(0, 30)).filter(x => /재무/.test(x)).slice(0, 8) };
};
const t0 = Date.now(), total = nos.length; const tick = setInterval(() => console.log(`${Math.round((Date.now() - t0) / 1000)}초 ${Object.keys(out).length}/${total} 실패 ${fail.length}`), 20000);
await Promise.race([new Promise(r => setTimeout(r, 1500000)), Promise.all(Array.from({ length: 3 }, async () => { for (let n = nos.shift(); n; n = nos.shift()) { for (let k = 0; ; k++) { try { await go(n); break; } catch { if (k >= 4) { fail.push(n); break; } await new Promise(r => setTimeout(r, 4000)); } } } }))]); clearInterval(tick);
const e = Object.entries(out); for (let i = 0; i * 250 < e.length; i++) writeFileSync(`out/p${i}.json.gz`, gzipSync(JSON.stringify(Object.fromEntries(e.slice(i * 250, i * 250 + 250))))); writeFileSync('out/num.json.gz', gzipSync(JSON.stringify(num))); writeFileSync('out/log.txt', `${e.length}건 ${Math.round((Date.now() - t0) / 1000)}초 실패 ${fail.join(',')}`);

process.exit(0);
