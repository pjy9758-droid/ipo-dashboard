/** 스팩합병 회사의 합병 증권신고서(상대 스팩, 합병가액, 비율, 일정)와 최근 종가를 data/spac-mergers.json 에 쌓는다. DART·KRX 무료 API, AI 없음.
 *  처음에는 2015년 7월부터 훑고, 그 뒤에는 마지막으로 본 날의 넉 달 전부터 다시 본다 (정정 신고서와 일정 변경 반영) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { KindMerger, Merger } from '../src/lib/spac-merger';
import type { IpoRecord } from '../src/lib/types';
import { addDays, todayKst } from '../src/lib/dates';
import { fetchText } from './http';
import { fetchDartCorpCodes } from './sources/dart';
import { firstDayWith, listingDay, parseKindMerger, parseMergers, type MgRs } from './sources/spac-mergers';
import { parseStockRows } from './sources/krx';
import { expectedYear, parseAccounts } from './sources/now-fin';
import type { NowFin } from '../src/lib/now-multiples';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 스팩합병 건너뜀'); process.exit(0); }
const V = 2, file = 'data/spac-mergers.json', today = todayKst(), d8 = (d: string) => d.replace(/-/g, '');
const prev: { v: number; until: string; list: Merger[]; kind?: Record<string, KindMerger> } = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { v: 0, until: '', list: [] };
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
    list.set(k, { ...m, ...(old?.info ? { info: old.info } : {}), ...(old?.fin ? { fin: old.fin } : {}), ...(old?.real ? { listing: old.listing, real: true } : listing ? { listing } : {}), ...(f ? { filed: f } : {}) });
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
// 합병 신주가 실제로 상장된 날: 상장주식수가 신주만큼 늘어난 첫 거래일. 한 번 찾으면 다시 묻지 않는다
const memo = new Map<string, ReturnType<typeof parseStockRows> | undefined>();
const table = async (d: string) => {
  if (d > today) return undefined;
  if (!memo.has(d)) memo.set(d, await (async () => { for (let i = 0; i < 2; i++) try { return parseStockRows(JSON.parse(await fetchText(`https://data-dbg.krx.co.kr/svc/apis/sto/ksq_bydd_trd?basDd=${d8(d)}`, { minIntervalMs: 200, init: { headers: { AUTH_KEY: process.env.KRX_API_KEY! } } }))); } catch { /* 다시 */ } return undefined; })());
  return memo.get(d);
};
const moved: string[] = [];
if (process.env.KRX_API_KEY) for (const [k, m] of list) {
  const code = stock.get(m.corpCode);
  if (!code || !m.merged || !m.newShares || m.real || m.merged > today) continue;
  const to = addDays(m.merged, 90) < today ? addDays(m.merged, 90) : today;
  const d = m.keep === 'co' ? await firstDayWith(code, addDays(m.merged, -30), to, 1, table)
    : await firstDayWith(code, addDays(m.merged, -10), to, m.newShares, table);
  if (!d) continue;
  if (m.listing && m.listing !== d) moved.push(`${m.co} ${m.listing}→${d}`);
  list.set(k, { ...m, listing: d, real: true });
}
console.log(`실제 상장일 ${[...list.values()].filter(m => m.real).length}건 확인, 예정일과 다름 ${moved.length}: ${moved.join(', ')}`);
// 회사 개요와 최근 사업보고서 실적. 상장사만, 회사 개요는 한 번, 실적은 새 사업보고서가 나올 때
const corps = JSON.parse(readFileSync('data/corp-list.json', 'utf-8')) as { code?: string; industry?: string; products?: string }[], want = expectedYear(today);
for (const [k, m] of list) {
  if (!stock.has(m.corpCode)) continue;
  try {
    let info = m.info, fin: NowFin | undefined = m.fin;
    if (!info) {
      const c = await api('company', `corp_code=${m.corpCode}`), listed = corps.find(x => x.code === stock.get(m.corpCode)), t = (s?: string) => s?.replace(/\s+/g, ' ').trim() || undefined;
      if (c.status === '000') info = Object.fromEntries(Object.entries({ ceo: t(c.ceo_nm), address: t(c.adres), homepage: t(c.hm_url)?.replace(/^https?:\/\//, ''), phone: t(c.phn_no), industry: listed?.industry, products: listed?.products }).filter(([, v]) => v));
    }
    if (!fin || (fin.year < want && today.slice(8) === '01')) years: for (const y of [want, want - 1]) for (const fs of ['CFS', 'OFS']) {
      const j = await api('fnlttSinglAcntAll', `corp_code=${m.corpCode}&bsns_year=${y}&reprt_code=11011&fs_div=${fs}`);
      if (j.status === '000' && j.list?.length) { fin = { year: y, ...parseAccounts(j.list as never) }; break years; }
    }
    list.set(k, { ...m, ...(info ? { info } : {}), ...(fin ? { fin } : {}) });
  } catch (e) { console.log(`개요 ${m.co}: ${String(e).slice(0, 80)}`); }
}
const out = [...list.values()].map(m => {
  const code = stock.get(m.corpCode), p = code ? rows.get(code) : undefined;
  return { ...m, ...(code ? { stockCode: code } : {}), ...(p ? { close: p.close, closeDate: day, shares: p.shares } : {}) };
}).sort((a, b) => a.rcept.localeCompare(b.rcept) || a.co.localeCompare(b.co));
// KIND 예비심사 상세: 합병 신주 상장일과 회사 개요. 한 번 읽으면 끝, 승인 뒤 아직 상장 전인 곳만 다시 본다
const kind: Record<string, KindMerger> = { ...prev.kind };
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
let bad = 0;
for (const r of JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[]) {
  const u = r.links.kind;
  if (r.listingType !== 'spac_merger' || !u || bad > 5) continue;
  if (kind[u] && (kind[u].listing || r.reviewOutcome === 'withdrawn' || r.reviewOutcome === 'rejected' || (r.dates.reviewResult && r.dates.reviewResult < addDays(today, -400)))) continue;
  try { kind[u] = parseKindMerger(await fetchText(u, { minIntervalMs: 1500, init: { headers: { 'User-Agent': UA, Referer: u } } })); } catch (e) { bad++; console.log(`KIND ${r.name}: ${String(e).slice(0, 90)}`); }
}
console.log(`KIND 상세 ${Object.keys(kind).length}곳, 상장일 ${Object.values(kind).filter(x => x.listing).length}`);
writeFileSync(file, JSON.stringify({ v: V, until: today, list: out, kind: Object.fromEntries(Object.entries(kind).sort(([a], [b]) => a.localeCompare(b))) }, null, 1) + '\n');
console.log(`스팩합병: ${out.length}건 (신고서 낸 회사 ${filed.size}곳 확인), 상장일 ${out.filter(m => m.listing).length}, 종목코드 ${out.filter(m => m.stockCode).length}, 종가 ${out.filter(m => m.close).length}, 개요 ${out.filter(m => m.info).length}, 실적 ${out.filter(m => m.fin).length}`);
