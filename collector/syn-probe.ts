import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { unzipSync } from 'fflate'; import { fetchDocument } from './sources/dart';
const K = process.env.DART_API_KEY!, L = JSON.parse(readFileSync('collector/syn-ids.json', 'utf8')) as any[]; mkdirSync('out', { recursive: true });
const xml = new TextDecoder().decode(Object.values(unzipSync(new Uint8Array(await (await fetch(`https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key=${K}`)).arrayBuffer())))[0]);
const corps = [...xml.matchAll(/<corp_code>(\d+)<\/corp_code>\s*<corp_name>([^<]*)<\/corp_name>[\s\S]*?<stock_code>([^<]*)<\/stock_code>/g)].map(m => ({ c: m[1], n: m[2].trim(), s: m[3].trim() })); console.log('회사', corps.length);
const norm = (s: string) => s.normalize('NFKC').replace(/\s|\(주\)|주식회사/g, '').replace(/(기업구조조정|위탁관리|자기관리)?부동산투자회사$/, '리츠').replace(/기업인수목적/, '').replace(/호?스팩(\d+)호?/, '$1호').replace(/스팩$/, '').replace(/제(?=\d)/, '').replace(/엔에이치/, 'NH').replace(/에스케이/, 'SK').replace(/아이비케이에스/, 'IBKS').replace(/아이비케이/, 'IBK').replace(/케이비/, 'KB').replace(/이에스알/, 'ESR').replace(/에프엔/, 'FN').toUpperCase();
const add = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10).replace(/-/g, ''); };
const txt = (d: string) => d.replace(/<\/T[DHEU]>/gi, ' | ').replace(/<\/TR>/gi, ' // ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&cr;/g, ' ').replace(/\s+/g, ' ');
const list = async (q: string) => { const out: any[] = []; for (let p = 1; p < 20; p++) { const j = await (await fetch(`https://opendart.fss.or.kr/api/list.json?crtfc_key=${K}&${q}&page_no=${p}&page_count=100`)).json() as any; out.push(...(j.list ?? [])); if (!j.total_page || p >= j.total_page) break; } return out; };
const one = async (x: any) => { try {
  const c = x.corp ? [x.corp] : [...new Set(corps.filter(k => (x.code && k.s === x.code) || norm(k.n) === norm(x.name) || (x.name === 'JK리버스톤리츠' && /모두투어(리츠|자기관리)|리버스톤/i.test(k.n))).map(k => k.c))];
  const fs: any[] = []; for (const k of c.slice(0, 4)) fs.push(...await list(`corp_code=${k}&bgn_de=${add(x.listing, -200)}&end_de=${add(x.listing, 40)}`));
  const pick = fs.filter(f => /발행실적|투자설명서|증권신고서/.test(f.report_nm) && !/효력발생|채무증권/.test(f.report_nm) && Math.abs(Number(f.rcept_no.slice(0, 8)) - Number(x.listing.replace(/-/g, ''))) < 300).sort((a, b) => b.rcept_no.localeCompare(a.rcept_no)), docs: any[] = [];
  for (const f of [...pick.filter(f => /발행실적/.test(f.report_nm)).slice(0, 2), ...pick.filter(f => !/발행실적/.test(f.report_nm)).slice(0, 4)]) { const d = await fetchDocument(f.rcept_no, K); if (!d) { docs.push({ no: f.rcept_no, nm: f.report_nm, none: true }); continue; } const t = txt(d), cut: string[] = []; let last = -9999;
    for (const m of t.matchAll(/인수기관별|인수기관명|인수기관|인수회사|비율로 인수|인수\s?비율|총액인수|잔액인수|인수\s?인\s?\|?\s?(?:\/\/)?[^가-힣]{0,20}(?:증권의|인수|명)|인수\s?수량|인수\s?금액/g)) { if (m.index! - last < 2200) continue; last = m.index!; cut.push(t.slice(Math.max(0, last - 200), last + 2600)); if (cut.length > 24) break; }
    docs.push({ no: f.rcept_no, nm: f.report_nm, corp: f.corp_name, len: t.length, cut }); }
  writeFileSync(`out/${x.id}.json`, JSON.stringify({ ...x, codes: c, found: fs.map(f => [f.rcept_no, f.report_nm, f.corp_name]), docs })); console.log('결과', x.name, c.join('/'), fs.length, docs.length);
} catch (e) { console.log('결과', x.name, String(e).replaceAll(K, '***').slice(0, 120)); } };
const q = [...L]; await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await one(q.shift()); }));
