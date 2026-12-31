import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import * as cheerio from 'cheerio'; import { fetchDocument } from './sources/dart';
const K = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true }); const nos: string[] = JSON.parse(readFileSync('collector/fixlist.json', 'utf-8')), out: Record<string, unknown> = {}, fail: string[] = [];
await Promise.all(Array.from({ length: 6 }, async () => { for (let n = nos.shift(); n; n = nos.shift()) { try {
  const xml = (await fetchDocument(n, K)) ?? '', $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } }), txt = (e: unknown) => $(e as never).text().replace(/\s+/g, ' ').trim(), ts: unknown[] = [];
  for (const t of $('table').toArray()) { const before = $(t).prevAll('p').slice(0, 3).toArray().map(txt).join(' | ').slice(0, 400), body = txt(t); if (!/수요예측|확약|경쟁률/.test(before + body) || body.length > 6000) continue; ts.push([before, $(t).find('tr').toArray().map(tr => $(tr).find('td,th,te,tu').toArray().map(txt))]); }
  const all = $.root().text().replace(/\s+/g, ' '); out[n] = { t: ts, p: [...all.matchAll(/[^.]{0,80}경쟁률[^.]{0,40}[\d,]+(?:\.\d+)?\s*(?::|대)\s*1/g)].map(m => m[0]).slice(-6) };
} catch (e) { fail.push(n); } } }));
writeFileSync('out/tables.json.gz', gzipSync(JSON.stringify(out))); writeFileSync('out/log.txt', `${Object.keys(out).length} fail ${fail.join()}`);
