import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fetchDocument } from './sources/dart';
import { fetchText } from './http';
const KEY = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true });
const all: Record<string, unknown> = {};
for (const [c, a, b] of [['01728167', '20241101', '20250228'], ['01013612', '20261101', '20261231']]) {
  const list = (JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/list.json?${new URLSearchParams({ crtfc_key: KEY, corp_code: c, bgn_de: a, end_de: b, pblntf_ty: 'C', page_count: '100' })}`, { minIntervalMs: 200 })) as { list?: { report_nm: string; rcept_no: string; rcept_dt: string }[] }).list ?? [];
  const docs: Record<string, string> = {};
  for (const x of list) docs[x.rcept_no] = (await fetchDocument(x.rcept_no, KEY)) ?? '';
  all[c] = { list: list.map(x => [x.rcept_dt, x.rcept_no, x.report_nm]), docs };
}
writeFileSync('out/two.json.gz', gzipSync(JSON.stringify(all)));
