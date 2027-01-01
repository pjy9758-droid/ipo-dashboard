// 재무가 빈 상장사: 기수와 날짜가 함께 적힌 사업보고서 주요계정과, 상장 무렵의 공시 목록, 투자설명서 요약재무정보를 받는다
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync, inflateRawSync } from 'node:zlib'; import { fetchDocument } from './sources/dart';
const K = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true }); const list = JSON.parse(readFileSync('collector/fixlist.json', 'utf-8')) as { id: string; name: string; cc?: string; code?: string; listing: string; docs: string[] }[], out: Record<string, any> = {}, fail: string[] = [];
const wait = (ms: number) => new Promise(r => setTimeout(r, ms)); const api = async (p: string, q: string) => { for (let k = 0; ; k++) { try { const r = await fetch(`https://opendart.fss.or.kr/api/${p}.json?crtfc_key=${K}&${q}`, { signal: AbortSignal.timeout(20000) }); return await r.json() as any; } catch { if (k > 3) throw new Error(p); await wait(3000); } } };
// 고유번호 목록 (종목코드로 찾기)
const zip = Buffer.from(await (await fetch(`https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key=${K}`)).arrayBuffer()); const eo = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2])), cs = zip.readUInt32LE(eo + 20), lo = zip.readUInt32LE(eo + 42), st = lo + 30 + zip.readUInt16LE(lo + 26) + zip.readUInt16LE(lo + 28); const xml = inflateRawSync(zip.subarray(st, st + cs)).toString('utf-8');
const byCode = new Map(xml.split('</list>').flatMap(b => { const c = /<corp_code>(\d+)</.exec(b)?.[1], k = /<stock_code>\s*([0-9A-Z]{6})\s*</.exec(b)?.[1]; return c && k ? [[k, c] as [string, string]] : []; }));
const slim = (t: string) => t.replace(/<(\/?)(\w[\w-]*)([^>]*)>/g, (_, c, n) => (/^(TABLE|TR|T[DHUE])$/i.test(n) ? `<${c}${n.toUpperCase()}>` : /^(P|BR)$/i.test(n) ? '<BR>' : '')).replace(/\s+/g, ' ');
const go = async (u: typeof list[number]) => {
  const cc = u.cc ?? byCode.get(u.code ?? ''); const o: any = out[u.id] = { name: u.name, cc, acc: {}, list: [], doc: {} }; if (!cc) return; const y = +u.listing.slice(0, 4);
  for (const b of [y - 2, y - 1, y, y + 1]) { if (b < 2015) continue; const j = await api('fnlttSinglAcnt', `corp_code=${cc}&bsns_year=${b}&reprt_code=11011`); o.acc[b] = j.status === '000' ? j.list.map((x: any) => [x.fs_div, x.sj_div, x.account_nm, x.thstrm_nm, x.thstrm_dt, x.thstrm_amount, x.frmtrm_nm, x.frmtrm_dt, x.frmtrm_amount, x.bfefrmtrm_nm, x.bfefrmtrm_dt, x.bfefrmtrm_amount, x.currency, x.rcept_no]) : j.status; }
  const a = new Date(Date.parse(u.listing) - 400 * 864e5).toISOString().slice(0, 10).replace(/-/g, ''), e = u.listing.replace(/-/g, '');
  const l = await api('list', `corp_code=${cc}&bgn_de=${a}&end_de=${e}&page_count=100`); o.list = (l.list ?? []).map((x: any) => [x.rcept_dt, x.rcept_no, x.report_nm.trim()]);
  const nos = [...new Set([...u.docs, ...o.list.filter((x: any) => /증권신고서|투자설명서/.test(x[2])).map((x: any) => x[1]).reverse()])].slice(0, 3);
  for (const no of [] as string[]) { const d = await fetchDocument(no, K).catch(() => undefined); if (!d) { o.doc[no] = null; continue; }
    const T = [...d.matchAll(/<TITLE\b[^>]*>([\s\S]*?)<\/TITLE>/gi)], i = T.findIndex(m => /요약(?:연결|별도)?재무(?:정보|제표|사항)/.test(m[1].replace(/<[^>]+>|&nbsp;|\s/g, ''))); const sec = i < 0 ? '' : d.slice(T[i].index!, T[i + 1]?.index ?? T[i].index! + 400000);
    const all = d.replace(/<[^>]+>|&nbsp;|&#160;|&cr;/g, ' ').replace(/\s+/g, ' ');
    o.doc[no] = { sec: slim(sec).slice(0, 120000), titles: i < 0 ? T.map(m => m[1].replace(/<[^>]+>|\s+/g, ' ')).filter(x => /재무/.test(x)).slice(0, 15) : undefined, ki: [...new Set([...all.matchAll(/제\s?\d{1,2}\s?(?:\([^)]{1,4}\)\s?)?기[^제]{0,45}20\d\d[^제]{0,30}/g)].map(m => m[0].trim()))].slice(0, 40) }; if (sec) break; }
};
const q = [...list], t0 = Date.now(); const tick = setInterval(() => console.log(`${Math.round((Date.now() - t0) / 1000)}초 ${Object.keys(out).length}/${list.length} 실패 ${fail.length}`), 20000);
await Promise.race([wait(1200000), Promise.all(Array.from({ length: 3 }, async () => { for (let u = q.shift(); u; u = q.shift()) { try { await go(u); } catch (e) { fail.push(u.name); } } }))]); clearInterval(tick);
writeFileSync('out/fin.json.gz', gzipSync(JSON.stringify(out))); writeFileSync('out/log.txt', `${Object.keys(out).length}건 ${Math.round((Date.now() - t0) / 1000)}초 실패 ${fail.join(',')}`); process.exit(0);
