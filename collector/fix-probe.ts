import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import * as cheerio from 'cheerio'; import { fetchDocument } from './sources/dart';
const K = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true }); const nos: string[] = JSON.parse(readFileSync('collector/fixlist.json', 'utf-8')), out: Record<string, unknown> = {}, fail: string[] = [];
const go = async (n: string) => {
  const xml = (await fetchDocument(n, K)) ?? '', $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } }), txt = (e: unknown) => $(e as never).text().replace(/\s+/g, ' ').trim(), ts: unknown[] = [];
  for (const t of $('table').toArray()) { const body = txt(t); if (!/청약|배정/.test(body) || !/투자자|청약자|일반|공모/.test(body) || body.length > 20000) continue; let b = ''; for (let p = $(t).prev(), i = 0; p.length && i < 3; p = p.prev(), i++) if (!p.is('table')) b = txt(p).slice(0, 200) + ' | ' + b;
    ts.push({ b, s: txt($(t).closest('section-1,section-2,section-3').children('title').first()), r: $(t).find('tr').toArray().slice(0, 60).map(tr => $(tr).find('td,th,te,tu').toArray().map(td => [txt(td).slice(0, 60), Number($(td).attr('colspan') ?? 1), Number($(td).attr('rowspan') ?? 1)])) }); }
  const all = $.root().text().replace(/\s+/g, ' '); out[n] = { h: all.slice(0, 120), t: ts, p: [...all.matchAll(/.{0,100}경쟁률.{0,80}/g)].map(m => m[0]).slice(0, 8) };
};
await Promise.all(Array.from({ length: 6 }, async () => { for (let n = nos.shift(); n; n = nos.shift()) { try { await go(n); } catch { try { await new Promise(r => setTimeout(r, 1500)); await go(n); } catch { fail.push(n); } } } }));
writeFileSync('out/tables.json.gz', gzipSync(JSON.stringify(out))); writeFileSync('out/log.txt', `${Object.keys(out).length} fail ${fail.join()}`);
