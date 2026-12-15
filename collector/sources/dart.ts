import { normalizeName } from '../normalize';
import * as cheerio from 'cheerio';
import { parseNumber } from '../parse';

export interface DartListRow { corpCode: string; name: string; rceptNo: string; reportName: string; filed: string; corpCls: string }
export interface DemandResult { institutionalCompetition?: number; lockupRatio?: number }

/** DART list.json 응답. 013(자료 없음)은 빈 배열, 그 밖의 오류는 상태코드만 담아 throw (키는 넣지 않는다) */
export function parseDartList(json: unknown): DartListRow[] {
  const d = json as { status: string; list?: Record<string, string>[] };
  if (d.status === '013') return [];
  if (d.status !== '000') throw new Error(`DART ${d.status}`);
  return (d.list ?? []).map(x => ({
    corpCode: x.corp_code, name: x.corp_name.trim(), rceptNo: x.rcept_no, reportName: x.report_nm.trim(),
    filed: `${x.rcept_dt.slice(0, 4)}-${x.rcept_dt.slice(4, 6)}-${x.rcept_dt.slice(6, 8)}`, corpCls: x.corp_cls,
  }));
}

/** DART estkRs(증권신고서 주요정보) 응답에서 보통주 주식수, 인수인, 신고 당시 모집가액 */
export function parseDartEstk(json: unknown): { shares?: number; underwriters: string[]; priceAtFiling?: number } {
  const d = json as { status: string; group?: { title: string; list: Record<string, string>[] }[] };
  if (d.status === '013') return { underwriters: [] };
  if (d.status !== '000') throw new Error(`DART ${d.status}`);
  const g = (t: string) => d.group?.find(x => x.title === t)?.list ?? [];
  const stock = g('증권의종류').find(x => x.stksen?.includes('보통'));
  return {
    shares: parseNumber(stock?.stkcnt), priceAtFiling: parseNumber(stock?.slprc),
    underwriters: [...new Set(g('인수인정보').map(x => x.actnmn?.trim()).filter(Boolean))],
  };
}

export function parsePriceBand(text: string): { low?: number; high?: number } {
  const m = /(?:희망공모가액|공모희망가액)\s*(?:인|은|:)?\s*([\d,]+)\s*원\s*~\s*([\d,]+)\s*원/.exec(text);
  return m ? { low: parseNumber(m[1]), high: parseNumber(m[2]) } : {};
}

const cellText = ($: cheerio.CheerioAPI, el: unknown) => $(el as never).text().replace(/\s+/g, ' ').trim();

/** 공시 원문(XML)의 '수요예측 결과' 부분에서 기관 경쟁률과 의무보유 확약 비율. 표가 없거나 읽을 수 없으면 빈 값 */
export function parseDartDemandResult(xml: string): DemandResult {
  const $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } });
  const tables = $('table').toArray();
  const out: DemandResult = {};
  // 정정 문서에는 같은 표가 정정 전/후로 반복되므로 마지막 것을 쓴다
  const precedingText = (t: unknown) => {
    const prev = $(t as never).prevAll('p').slice(0, 3).text();
    return prev.replace(/\s+/g, '');
  };
  const label = (r: string[]) => (r[0] ?? '').replace(/\s/g, '');
  const lockTables: string[][][] = [];
  for (const t of tables) {
    const before = precedingText(t);
    const rows = $(t).find('tr').toArray().map(tr => $(tr).find('td,th,te,tu').toArray().map(td => cellText($, td)));
    if (before.includes('수요예측참여내역')) {
      const comp = rows.find(r => r[0]?.replace(/\s/g, '') === '경쟁률');
      const nums = comp?.slice(1).map(parseNumber).filter((n): n is number => n !== undefined);
      if (nums?.length) out.institutionalCompetition = nums[nums.length - 1];
      // 2016년 무렵: 머리줄의 '단순경쟁률'(또는 '경쟁률') 열 아래에 "531.1 : 1"
      const col = rows[0]?.findIndex(c => c.replace(/\s/g, '').endsWith('경쟁률')) ?? -1;
      const v = col >= 0 ? parseNumber(rows[1]?.[col]?.replace(/\s/g, '')) : undefined;
      if (!comp && v !== undefined) out.institutionalCompetition = v;
    }
    // 2016년 무렵 확약 표: '총 건수 대비율' 줄의 '신청수량' 열이 확약 비율(%)
    // 2017년 무렵 확약 표: '미확약'과 '총합계' 줄 (수량 한 열)
    const unc = rows.find(r => label(r) === '미확약'), all = rows.find(r => label(r) === '총합계');
    const qtyCol = rows[0]?.[1]?.replace(/\s/g, '').startsWith('신청수량'); // 건수 열을 수량으로 잘못 읽지 않도록
    const u = qtyCol ? parseNumber(unc?.[1]) : undefined, a = qtyCol ? parseNumber(all?.[1]) : undefined;
    if (u !== undefined && a) out.lockupRatio = 1 - u / a;
    if (before.includes('의무보유확약기관수')) {
      const col = rows[0]?.findIndex(c => c.replace(/\s/g, '').startsWith('신청수량')) ?? -1;
      const pct = col >= 0 ? parseNumber(rows.find(r => label(r) === '총건수대비율')?.[col]) : undefined;
      if (pct !== undefined) out.lockupRatio = pct / 100;
    }
    if (before.includes('의무보유확약기간별') && rows.some(r => label(r) === '합계')) lockTables.push(rows);
  }
  // 확약 표는 '국내 기관'과 '외국 기관 + 합계'로 나뉘어 실리기도 한다.
  // 머리줄에 '합계' 열이 있는 표가 있으면 그 열(행의 마지막 건수·수량·가격 묶음)만 쓰고, 없으면 모든 열의 수량을 더한다
  if (lockTables.length) {
    const grand = lockTables.findLast(rows => rows.slice(0, 2).some(r => r.slice(1).some(c => c.replace(/\s/g, '') === '합계')));
    const qtyOf = grand
      ? (r: string[]) => parseNumber(r[r.length - 2]) ?? 0
      : (r: string[]) => r.slice(1).filter((_, i) => i % 3 === 1).reduce((a, v) => a + (parseNumber(v) ?? 0), 0);
    const use = grand ? [grand] : lockTables;
    const sum = (pred: (l: string) => boolean) =>
      use.flat().filter(r => pred(label(r))).reduce((a, r) => a + qtyOf(r), 0);
    const total = sum(l => l === '합계');
    if (total > 0) out.lockupRatio = sum(l => l.endsWith('확약') && l !== '미확약') / total;
  }
  return out;
}

/** DART 원문 바이트 → 문자열. 2016년 무렵 문서는 utf-8로 선언돼 있어도 실제로는 EUC-KR이다 */
export function decodeDartXml(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('euc-kr').decode(bytes); }
}

/** 증권발행실적보고서 '청약 및 배정현황'에서 일반청약 경쟁률 = 일반투자자 청약수량 / 최초 배정수량.
 *  기관과 일반을 합친 '일반공모' 행만 있는 옛 서식은 일반청약 경쟁률을 알 수 없으므로 비워 둔다 */
export function parseDartIssuanceResult(xml: string): { retailCompetition?: number } {
  const $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } });
  const sections = $('title').toArray().filter(t => $(t).text().replace(/\s/g, '').includes('청약및배정현황')).map(t => $(t).parent());
  for (const t of sections.flatMap(sec => sec.find('table').toArray())) {
    for (const tr of $(t).find('tr').toArray()) {
      const c = $(tr).find('td,th,te,tu').toArray().map(td => cellText($, td));
      const label = (c[0] ?? '').replace(/\s/g, '');
      if (label !== '일반투자자' && label !== '일반청약자') continue;
      const initial = parseNumber(c[1]), subscribed = parseNumber(c[4]);
      if (initial && subscribed !== undefined) return { retailCompetition: subscribed / initial };
    }
  }
  return {};
}

export interface DartCompanyFilings {
  corpCode: string; name: string; corpCls: string;
  initial?: DartListRow; final?: DartListRow; issuance?: DartListRow; withdrawn: boolean;
  /** 같은 공모의 마지막 투자설명서. 2016~2020년 초 발행조건확정 문서는 DART에서 받을 수 없어(014) 대신 읽는다 */
  prospectus?: DartListRow;
}

const CYCLE_DAYS = 365;   // 최초 신고서 후 이 기간 안의 정정·확정·실적보고서만 같은 공모로 본다
const KIND_MATCH_DAYS = 45; // KIND 공모기업의 신고서 제출일과 이만큼 가까우면 같은 공모

/**
 * 공시 목록을 공모 한 건씩 묶는다.
 * DART의 corp_cls는 "지금" 기준이라 이미 상장한 회사의 IPO도 상장사로 나온다.
 * 그래서 KIND 공모기업 목록이 주어지면 이름과 신고서 제출일이 맞는 공모만 남긴다.
 * 목록이 없으면 비상장(E)·코넥스(N) 발행사만 남긴다.
 */
export function groupDartFilings(rows: DartListRow[],
  kindOfferings?: { name: string; registrationFiled: string }[]): DartCompanyFilings[] {
  const cycles: DartCompanyFilings[] = [];
  const current = new Map<string, DartCompanyFilings>();
  for (const r of [...rows].sort((a, b) => a.rceptNo.localeCompare(b.rceptNo))) {
    const n = r.reportName.replace(/\s/g, '');
    let g = current.get(r.corpCode);
    const inCycle = !!g?.initial && r.filed <= addDays(g.initial.filed, CYCLE_DAYS);
    if (/^(\[첨부(추가|정정)\])?증권신고서\(지분증권\)$/.test(n)) {
      if (g && inCycle && !g.withdrawn) continue;
      g = { corpCode: r.corpCode, name: r.name, corpCls: r.corpCls, initial: r, withdrawn: false };
      current.set(r.corpCode, g); cycles.push(g);
    } else if (!g || !inCycle) continue;
    else if (n.startsWith('[발행조건확정]')) g.final = r;
    else if (n.endsWith('증권발행실적보고서')) g.issuance = r;
    else if (n.endsWith('투자설명서')) g.prospectus = r;
    else if (n.startsWith('철회신고서')) g.withdrawn = true;
  }
  if (!kindOfferings) return cycles.filter(g => g.corpCls === 'E' || g.corpCls === 'N');
  const kind = new Map<string, string[]>();
  for (const k of kindOfferings) kind.set(normalizeName(k.name), [...(kind.get(normalizeName(k.name)) ?? []), k.registrationFiled]);
  return cycles.filter(g => (kind.get(normalizeName(g.name)) ?? []).some(d =>
    d >= addDays(g.initial!.filed, -KIND_MATCH_DAYS) && d <= addDays(g.initial!.filed, KIND_MATCH_DAYS)));
}

// ---- 네트워크 (얇게). 키는 쿼리에 들어가므로 오류 메시지는 http.ts가 가린다 ----
import { unzipSync } from 'fflate';
import { fetchText, fetchBytes } from '../http';
import { addDays } from '../../src/lib/dates';
import type { DartOffering, DartDemandResult } from './types';

const DART = 'https://opendart.fss.or.kr/api';
const compact = (d: string) => d.replace(/-/g, '');

/** 발행공시(C) 목록. 회사 지정 없이는 3개월 단위로만 조회되므로 90일씩 나눈다 */
export async function fetchDartList(from: string, to: string, key: string): Promise<DartListRow[]> {
  const out: DartListRow[] = [];
  for (let s = from; s <= to; s = addDays(s, 90)) {
    const e = addDays(s, 89) < to ? addDays(s, 89) : to;
    for (let page = 1; ; page++) {
      const json = JSON.parse(await fetchText(
        `${DART}/list.json?crtfc_key=${key}&bgn_de=${compact(s)}&end_de=${compact(e)}&pblntf_ty=C&page_no=${page}&page_count=100`,
        { minIntervalMs: 300 }));
      out.push(...parseDartList(json));
      if (json.status !== '000' || page >= Number(json.total_page ?? 1)) break;
    }
  }
  return out;
}

/** 공시 원문. DART가 zip 대신 오류 응답을 주거나 압축이 깨졌으면 undefined (그 문서의 항목만 비운다) */
export async function fetchDocument(rceptNo: string, key: string): Promise<string | undefined> {
  const bytes = await fetchBytes(`${DART}/document.xml?crtfc_key=${key}&rcept_no=${rceptNo}`, { minIntervalMs: 300 });
  try {
    const files = unzipSync(bytes);
    const main = Object.keys(files).find(f => f.startsWith(rceptNo)) ?? Object.keys(files)[0];
    if (main) return decodeDartXml(files[main]);
  } catch { /* not a zip */ }
  console.warn(`DART document ${rceptNo}: not available, fields left empty`);
  return undefined;
}

export async function fetchDartData(from: string, to: string, key: string,
  prev: { dart: DartOffering[]; results: DartDemandResult[] } = { dart: [], results: [] },
  kindOfferings?: { name: string; registrationFiled: string }[],
): Promise<{ offerings: DartOffering[]; results: DartDemandResult[] }> {
  const groups = groupDartFilings(await fetchDartList(from, to, key), kindOfferings);
  const offerings: DartOffering[] = [];
  const results: DartDemandResult[] = [];
  const prevResult = (rceptNo: string) => prev.results.find(r => r.rceptNo === rceptNo);
  for (const g of groups) {
    if (!g.initial) continue;
    const bandRceptNo = (g.final ?? g.initial).rceptNo;
    // 이미 받은 문서는 다시 받지 않는다 (같은 최초 신고서 + 같은 밴드 문서)
    const cached = prev.dart.find(o => o.rceptNo === g.initial!.rceptNo && o.bandRceptNo === bandRceptNo && !o.docMissing);
    if (cached) {
      offerings.push(cached);
      const r = g.final && prevResult(g.final.rceptNo);
      if (r) results.push(r);
    } else {
      const estk = parseDartEstk(JSON.parse(await fetchText(
        `${DART}/estkRs.json?crtfc_key=${key}&corp_code=${g.corpCode}&bgn_de=${compact(g.initial.filed)}&end_de=${compact(to)}`, { minIntervalMs: 300 })));
      // 희망 공모가 밴드는 발행조건확정 문서(없으면 최초 신고서) 본문에서 읽는다
      // 2016~2020년 초 발행조건확정 문서는 DART에 파일이 없다(014). 그때는 같은 날 이후 낸 투자설명서를 읽는다
      const bandFiled = (g.final ?? g.initial).filed;
      const bandDoc = await fetchDocument(bandRceptNo, key)
        ?? (g.prospectus && g.prospectus.filed >= bandFiled ? await fetchDocument(g.prospectus.rceptNo, key) : undefined);
      const band = bandDoc ? parsePriceBand(bandDoc.replace(/<[^>]+>/g, ' ')) : {};
      offerings.push({ corpCode: g.corpCode, name: g.name, rceptNo: g.initial.rceptNo, registrationFiled: g.initial.filed,
        priceBandLow: band.low ?? estk.priceAtFiling, priceBandHigh: band.high, shares: estk.shares,
        underwriters: estk.underwriters, bandRceptNo, ...(bandDoc ? {} : { docMissing: true }) });
      if (g.final && bandDoc) results.push({ corpCode: g.corpCode, name: g.name, rceptNo: g.final.rceptNo, filed: g.final.filed, ...parseDartDemandResult(bandDoc) });
    }
    if (g.issuance) {
      const cachedIssuance = prevResult(g.issuance.rceptNo);
      const doc = cachedIssuance ? undefined : await fetchDocument(g.issuance.rceptNo, key);
      const r = cachedIssuance ?? (doc && { corpCode: g.corpCode, name: g.name, rceptNo: g.issuance.rceptNo,
        filed: g.issuance.filed, ...parseDartIssuanceResult(doc) });
      if (r) results.push(r);
    }
  }
  return { offerings, results };
}
