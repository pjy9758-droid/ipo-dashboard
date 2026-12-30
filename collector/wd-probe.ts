import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { decodeDartXml, fetchDocument } from './sources/dart';
const key = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true });
const ids = JSON.parse(readFileSync('collector/wd-ids.json', 'utf8')) as [string, string, string][]; void decodeDartXml;
const all: Record<string, unknown> = {}; const today = new Date().toISOString().slice(0, 10).replaceAll('-', '');
const q = [...ids]; let err = 0;
await Promise.all(Array.from({ length: 5 }, async () => { while (q.length) { const [id, corp, from] = q.shift()!; const end = String(Number(from.slice(0, 4)) + 3) + from.slice(4);
  const u = new URLSearchParams({ crtfc_key: key, corp_code: corp, bgn_de: from, end_de: end < today ? end : today, page_count: '100', pblntf_ty: 'C' });
  const j = await fetch('https://opendart.fss.or.kr/api/list.json?' + u).then(r => r.json()).catch(() => ({ status: 'x' })) as { status: string; list?: { report_nm: string; rcept_no: string; rcept_dt: string }[] };
  if (j.status !== '000') { if (j.status !== '013') err++; continue; }
  const w = j.list!.filter(x => x.report_nm.includes('철회')), a = j.list!.filter(x => /정정.*증권신고서/.test(x.report_nm)); const docs = w.length ? w : id.startsWith('01013612') ? a : [];
  if (docs.length) all[id] = { list: j.list!.map(x => [x.rcept_dt, x.rcept_no, x.report_nm.trim()]), docs: Object.fromEntries(await Promise.all(docs.slice(0, 4).map(async x => [x.rcept_no, ((await fetchDocument(x.rcept_no, key)) ?? '').slice(0, 60000)]))) }; } }));
writeFileSync('out/wd.json', JSON.stringify(all)); console.log('회사', ids.length, '철회·정정 문서 있는 곳', Object.keys(all).length, '오류', err);
