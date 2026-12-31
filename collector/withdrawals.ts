/** 공모를 철회한 회사의 철회신고서에서 제출사유를 읽어 쌓는다 (DART 무료 API, AI 없음) */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { WithdrawalFile } from '../src/lib/withdrawal';
import { addDays, todayKst } from '../src/lib/dates';
import { fetchDocument } from './sources/dart';
import { missingWithdrawals, parseWithdrawal, withdrawalsIn } from './sources/withdrawal';
import { fetchText } from './http';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 철회 이유 건너뜀'); process.exit(0); }
const file = 'data/withdrawals.json', have: WithdrawalFile = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')).byId : {};
const todo = missingWithdrawals(JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[], have), day = (d: string) => d.replace(/-/g, '');
for (const r of todo) {
  const from = r.dates.preReviewFiled ?? addDays(r.dates.registrationFiled!, -120), end = addDays(from, 1100), today = todayKst();
  const q = new URLSearchParams({ crtfc_key: KEY, corp_code: r.corpCode!, bgn_de: day(from), end_de: day(end < today ? end : today), pblntf_ty: 'C', page_count: '100' });
  const list = (JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/list.json?${q}`, { minIntervalMs: 200 })) as { list?: { report_nm: string; rcept_no: string; rcept_dt: string }[] }).list ?? [];
  const out = [];
  for (const w of withdrawalsIn(list)) { const text = parseWithdrawal((await fetchDocument(w.no, KEY)) ?? ''); if (text) out.push({ ...w, text }); }
  console.log(`${r.name}: 철회신고서 ${out.length}건`); if (out.length) have[r.id] = out;
}
if (todo.length) writeFileSync(file, JSON.stringify({ v: 1, byId: Object.fromEntries(Object.entries(have).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
console.log(`철회 이유: ${Object.keys(have).length}곳, 이번에 찾은 곳 ${todo.length}곳`);
