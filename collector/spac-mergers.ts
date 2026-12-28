/** 스팩합병 회사의 합병 증권신고서(상대 스팩, 합병가액, 비율, 일정)와 최근 종가를 data/spac-mergers.json 에 쌓는다. DART·KRX 무료 API, AI 없음.
 *  처음에는 2015년 7월부터 훑고, 그 뒤에는 마지막으로 본 날의 넉 달 전부터 다시 본다 (정정 신고서와 일정 변경 반영) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { KindMerger, Merger } from '../src/lib/spac-merger';
import type { IpoRecord } from '../src/lib/types';
import { addDays, todayKst } from '../src/lib/dates';
import { fetchText } from './http';
import { fetchDartCorpCodes } from './sources/dart';
import { listingDay, parseDecision, partnerDecision, parseKindMerger, parseMergers, READ_BY_HAND, type MgRs } from './sources/spac-mergers';
import { parseStockRows } from './sources/krx';
import { expectedYear, parseAccounts } from './sources/now-fin';
import type { NowFin } from '../src/lib/now-multiples';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 스팩합병 건너뜀'); process.exit(0); }
const V = 3, file = 'data/spac-mergers.json', today = todayKst(), d8 = (d: string) => d.replace(/-/g, '');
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
    list.set(k, { ...m, ...(old?.info ? { info: old.info } : {}), ...(old?.fin ? { fin: old.fin } : {}), ...(old?.last ? { last: old.last } : {}), ...(old?.listing ? { listing: old.listing } : {}), ...(listing ? { listing } : {}), ...(f ? { filed: f } : {}) });
  }
}
// 증권신고서 주요정보가 비어 있는 곳: 회사합병 결정에서 읽는다 [결정을 낸 회사, 지금 상장사, 합병 전 회사의 주식 수(신고서 20240902000436)]
const DECIDED: [string, string, number?][] = [['01166109', '01166109'], ['01620713', '01286476', 10623655]];
for (const m of READ_BY_HAND) if (!list.has(`${m.corpCode} ${m.co}`)) list.set(`${m.corpCode} ${m.co}`, m);
for (const [filer, corp, shares] of DECIDED) {
  if ([...list.values()].some(m => m.corpCode === corp)) continue;
  const x = ((await api('cmpMgDecsn', `corp_code=${filer}&bgn_de=20150701&end_de=${d8(today)}`)).list ?? []).sort((a: Record<string, string>, b: Record<string, string>) => b.rcept_no.localeCompare(a.rcept_no))[0], m = x && parseDecision(corp, x);
  const first = (await api('list', `corp_code=${corp}&bgn_de=20150701&end_de=${d8(today)}&pblntf_detail_ty=C004&page_count=100`)).list?.filter((y: Record<string, string>) => /증권신고서/.test(y.report_nm)).map((y: Record<string, string>) => y.rcept_dt).sort()[0] as string | undefined;
  if (m) list.set(`${corp} ${m.co}`, { ...m, ...(shares && m.coPrice ? { value: shares * m.coPrice } : {}), ...(first ? { filed: `${first.slice(0, 4)}-${first.slice(4, 6)}-${first.slice(6, 8)}` } : {}) });
}
// 아직 상장 전인 합병: 회사합병 결정의 상대 회사 실적과 신주 상장예정일. 결정은 스팩이 내므로, 이사회 무렵 결정을 낸 스팩들 가운데 상대가 이 회사인 것을 찾는다 (스팩 이름은 표기가 제각각이라 쓰지 않는다)
let decided = 0;
for (const [k, m] of list) {
  if (!m.board || m.board < addDays(today, -500) || (m.last && m.listing && m.listing < today)) continue;
  try {
    const near: Record<string, string>[] = [];
    for (let page = 1, last = 1; page <= last; page++) { const j = await api('list', `bgn_de=${d8(m.board)}&end_de=${d8(addDays(m.board, 5))}&pblntf_detail_ty=B001&page_no=${page}&page_count=100`); near.push(...(j.list ?? [])); last = Number(j.total_page ?? 1); }
    const spacs = [...new Set(near.filter(x => /합병/.test(x.report_nm) && /스팩|기업인수목적/.test(x.corp_name)).map(x => x.corp_code))];
    for (const c of spacs) {
      const d = partnerDecision(m.co, (await api('cmpMgDecsn', `corp_code=${c}&bgn_de=${d8(m.board)}&end_de=${d8(today)}`)).list ?? []);
      if (d) { list.set(k, { ...m, ...d }); decided++; break; }
    }
  } catch (e) { console.log(`합병 결정 ${m.co}: ${String(e).slice(0, 80)}`); }
}
console.log(`합병 결정에서 채움 ${decided}곳`);
// 최근 거래일 종가와 상장주식수
let rows = new Map<string, { close: number; shares: number }>(), day = today;
if (process.env.KRX_API_KEY) for (let i = 0; i < 10 && !rows.size; i++) {
  day = addDays(today, -i);
  for (const ep of ['ksq_bydd_trd', 'stk_bydd_trd']) {
    try { rows = new Map([...rows, ...parseStockRows(JSON.parse(await fetchText(`https://data-dbg.krx.co.kr/svc/apis/sto/${ep}?basDd=${d8(day)}`, { minIntervalMs: 200, init: { headers: { AUTH_KEY: process.env.KRX_API_KEY } } })))]); } catch (e) { console.log(`KRX ${day}: ${String(e).slice(0, 80)}`); }
  }
}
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
