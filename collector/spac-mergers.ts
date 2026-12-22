/** 스팩합병 회사의 합병 증권신고서(상대 스팩, 합병가액, 비율, 일정)와 최근 종가를 data/spac-mergers.json 에 쌓는다. DART·KRX 무료 API, AI 없음.
 *  처음에는 2015년 7월부터 훑고, 그 뒤에는 마지막으로 본 날의 넉 달 전부터 다시 본다 (정정 신고서와 일정 변경 반영) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { Merger } from '../src/lib/spac-merger';
import { addDays, todayKst } from '../src/lib/dates';
import { fetchText } from './http';
import { fetchDartCorpCodes } from './sources/dart';
import { listingDay, parseMergers, type MgRs } from './sources/spac-mergers';
import { parseStockRows } from './sources/krx';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 스팩합병 건너뜀'); process.exit(0); }
const V = 1, file = 'data/spac-mergers.json', today = todayKst(), d8 = (d: string) => d.replace(/-/g, '');
const prev: { v: number; until: string; list: Merger[] } = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { v: 0, until: '', list: [] };
const fresh = prev.v !== V;
const api = async (p: string, q: string) => JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/${p}.json?crtfc_key=${KEY}&${q}`, { minIntervalMs: 120 }));
const from = fresh ? '2015-07-01' : addDays(prev.until, -120);

// 합병 증권신고서(C004)를 낸 회사와 첫 접수일
const filed = new Map<string, string[]>();
for (let a = from; a <= today; a = addDays(a, 86)) {
  const b = addDays(a, 85) < today ? addDays(a, 85) : today;
  for (let page = 1, last = 1; page <= last; page++) {
    const j = await api('list', `bgn_de=${d8(a)}&end_de=${d8(b)}&pblntf_detail_ty=C004&page_no=${page}&page_count=100`);
    if (j.status !== '000' && j.status !== '013') throw new Error(`DART 목록 ${j.status}`);
    last = Number(j.total_page ?? 1);
    for (const x of j.list ?? []) if (/증권신고서/.test(x.report_nm)) filed.set(x.corp_code, [...(filed.get(x.corp_code) ?? []), x.rcept_dt]);
  }
}
const stock = new Map(Object.entries(await fetchDartCorpCodes(KEY)).map(([s, c]) => [c, s]));
const list = new Map((fresh ? [] : prev.list).map(m => [`${m.corpCode} ${m.co}`, m]));
for (const [corp, days] of filed) {
  for (const m of parseMergers(corp, await api('mgRs', `corp_code=${corp}&bgn_de=20150701&end_de=${d8(today)}`) as MgRs)) {
    const k = `${corp} ${m.co}`, old = list.get(k), first = days.filter(d => d <= m.rcept.slice(0, 8) && d >= d8(addDays(`${m.rcept.slice(0, 4)}-${m.rcept.slice(4, 6)}-${m.rcept.slice(6, 8)}`, -300))).sort()[0];
    const listing = m.keep === 'spac' ? listingDay(m.co, (await api('cmpMgDecsn', `corp_code=${corp}&bgn_de=20150701&end_de=${d8(today)}`)).list ?? []) : undefined;
    const f = [first && `${first.slice(0, 4)}-${first.slice(4, 6)}-${first.slice(6, 8)}`, old?.filed].filter((x): x is string => !!x).sort()[0];
    list.set(k, { ...m, ...(listing ? { listing } : {}), ...(f ? { filed: f } : {}) });
  }
}
// 최근 거래일 종가와 상장주식수
let rows = new Map<string, { close: number; shares: number }>(), day = today;
if (process.env.KRX_API_KEY) for (let i = 0; i < 10 && !rows.size; i++) {
  day = addDays(today, -i);
  for (const ep of ['ksq_bydd_trd', 'stk_bydd_trd']) {
    try { rows = new Map([...rows, ...parseStockRows(JSON.parse(await fetchText(`https://data-dbg.krx.co.kr/svc/apis/sto/${ep}?basDd=${d8(day)}`, { minIntervalMs: 200, init: { headers: { AUTH_KEY: process.env.KRX_API_KEY } } })))]); } catch (e) { console.log(`KRX ${day}: ${String(e).slice(0, 80)}`); }
  }
}
const out = [...list.values()].map(m => {
  const code = stock.get(m.corpCode), p = code ? rows.get(code) : undefined;
  return { ...m, ...(code ? { stockCode: code } : {}), ...(p ? { close: p.close, closeDate: day, shares: p.shares } : {}) };
}).sort((a, b) => a.rcept.localeCompare(b.rcept) || a.co.localeCompare(b.co));
writeFileSync(file, JSON.stringify({ v: V, until: today, list: out }, null, 1) + '\n');
console.log(`스팩합병: ${out.length}건 (신고서 낸 회사 ${filed.size}곳 확인), 상장일 ${out.filter(m => m.listing).length}, 종목코드 ${out.filter(m => m.stockCode).length}, 종가 ${out.filter(m => m.close).length}`);
