import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { fetchDocument } from './sources/dart';
const K = process.env.DART_API_KEY!, L = JSON.parse(readFileSync('collector/syn-ids.json', 'utf8')) as any[]; mkdirSync('out', { recursive: true });
const ALT: Record<string, RegExp> = { 골든센츄리: /골든|금세기|golden/i, SNK: /SNK|에스앤케이|에스엔케이|에스엔 ?케이/i, 오렌지라이프: /아이엔지생명|오렌지라이프/, LB루셈: /루셈/, NPX: /바이옵트로|옵트로|엔피엑스|NPX/i };
const add = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10).replace(/-/g, ''); };
const txt = (d: string) => d.replace(/<\/T[DHEU]>/gi, ' | ').replace(/<\/TR>/gi, ' // ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&cr;/g, ' ').replace(/\s+/g, ' ');
const list = async (q: string) => { const out: any[] = []; for (let p = 1; p < 150; p++) { const j = await (await fetch(`https://opendart.fss.or.kr/api/list.json?crtfc_key=${K}&${q}&pblntf_ty=C&page_no=${p}&page_count=100`)).json() as any; out.push(...(j.list ?? [])); if (p === 1) console.log(q, j.status, j.message, j.total_page); if (!j.total_page || p >= j.total_page) break; } return out; };
const one = async (x: any) => { const names = new Set<string>(); try {
  const span = `bgn_de=${add(x.listing, x.corp ? -200 : -45)}&end_de=${add(x.listing, x.corp ? 40 : 20)}`, fs = x.corp ? await list(`corp_code=${x.corp}&${span}`) : (await list(span)).filter(f => { if (/실적보고서|지분증권|예탁증권/.test(f.report_nm)) names.add(f.corp_name); return ALT[x.name]?.test(f.corp_name); }); if (!x.corp) console.log('이름들', x.name, [...names].join(','));
  const pick = fs.filter(f => /발행실적|투자설명서|증권신고서/.test(f.report_nm)).sort((a, b) => b.rcept_no.localeCompare(a.rcept_no)), docs: any[] = [];
  for (const f of [...pick.filter(f => /발행실적/.test(f.report_nm)).slice(0, 2), ...pick.filter(f => !/발행실적/.test(f.report_nm)).slice(0, 3)]) { const d = await fetchDocument(f.rcept_no, K); if (!d) { docs.push({ no: f.rcept_no, nm: f.report_nm, none: true }); continue; } const t = txt(d), cut: string[] = []; let last = -9999;
    for (const m of t.matchAll(/인수기관별|인수기관명|인수\s?인\s?\|?\s?(?:\/\/)?[^가-힣]{0,20}(?:증권의|인수|명)|인수\s?수량|인수\s?금액/g)) { if (m.index! - last < 2200) continue; last = m.index!; cut.push(t.slice(Math.max(0, last - 200), last + 2600)); if (cut.length > 5) break; }
    docs.push({ no: f.rcept_no, nm: f.report_nm, corp: f.corp_name, len: t.length, cut }); }
  writeFileSync(`out/${x.id}.json`, JSON.stringify({ ...x, found: fs.map(f => [f.rcept_no, f.report_nm, f.corp_name]), docs })); console.log(x.name, fs.length, docs.length);
} catch (e) { console.log(x.name, String(e).slice(0, 120)); } };
const q = [...L]; await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await one(q.shift()); }));
