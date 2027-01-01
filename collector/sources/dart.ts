import type { Syndicate } from '../../src/lib/types';
import { normalizeName } from '../normalize';
import * as cheerio from 'cheerio';
import { parseNumber } from '../parse';

export interface DartListRow { corpCode: string; name: string; rceptNo: string; reportName: string; filed: string; corpCls: string }
import type { BidMix } from '../../src/lib/types';
export interface DemandResult { institutionalCompetition?: number; lockupRatio?: number; bids?: BidMix; finalPrice?: number }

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

export interface DartEstk {
  shares?: number; underwriters: string[]; priceAtFiling?: number;
  faceValue?: number; paymentDate?: string; allotmentNoticeDate?: string;
  subscriptionStart?: string; subscriptionEnd?: string;
  syndicate?: Syndicate[];
  /** 구주매출 주식수 (매출인 합계) */
  secondaryShares?: number;
}

const koDate = (s?: string) => {
  const m = /(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/.exec(s ?? '');
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : undefined;
};

const koDates = (s?: string) =>
  [...(s ?? '').matchAll(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/g)].map(m => `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`);

/** DART estkRs(증권신고서 주요정보). 구간에 신고서가 여럿이면 가장 최근 접수분만 쓴다. until 뒤에 접수된 것(상장 뒤 유상증자)은 버린다 */
export function parseDartEstk(json: unknown, until?: string): DartEstk {
  const d = json as { status: string; group?: { title: string; list: Record<string, string>[] }[] };
  if (d.status === '013') return { underwriters: [] };
  if (d.status !== '000') throw new Error(`DART ${d.status}`);
  const all = (d.group?.flatMap(x => x.list.map(r => r.rcept_no)) ?? []).filter(n => !until || n.slice(0, 8) <= until.replace(/-/g, ''));
  if (!all.length) return { underwriters: [] };
  const latest = all.sort().at(-1);
  const g = (t: string) => (d.group?.find(x => x.title === t)?.list ?? []).filter(r => r.rcept_no === latest);
  const stock = g('증권의종류').find(x => x.stksen?.includes('보통'));
  const general = g('일반사항')[0];
  const sellers = g('매출인에관한사항').map(x => parseNumber(x.slstk)).filter((x): x is number => x !== undefined);
  const syndicate = g('인수인정보').filter(x => !x.stksen || x.stksen.includes('보통'))
    .map(x => ({ name: x.actnmn?.trim(), role: x.actsen?.trim() || undefined, shares: parseNumber(x.udtcnt),
      amount: parseNumber(x.udtamt), fee: parseNumber(x.udtprc) }))
    .filter(x => !!x.name)
    .map(x => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as unknown as Syndicate);
  const out: DartEstk = {
    shares: parseNumber(stock?.stkcnt), priceAtFiling: parseNumber(stock?.slprc),
    underwriters: [...new Set(syndicate.map(x => x.name))],
    faceValue: parseNumber(stock?.fv), paymentDate: koDate(general?.pymd), allotmentNoticeDate: koDate(general?.asand),
    ...(() => { const [a, b] = koDates(general?.sbd); return { subscriptionStart: a, subscriptionEnd: b ?? a }; })(),
    syndicate: syndicate.length ? syndicate : undefined,
    secondaryShares: sellers.length ? sellers.reduce((a, b) => a + b, 0) : undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as unknown as DartEstk;
}

/** 정정 문서는 앞에 정정 전·후 표가 있어 정정 전 값이 먼저 나온다.
 *  정정표가 있으면 '대표이사 등의 확인' 다음(정정이 반영된 본문)부터 읽는다 */
export function correctedBody(doc: string): string {
  const i = doc.search(/대표이사\s*등의\s*확인/);
  if (i < 0) return doc;
  const head = doc.slice(0, i);
  return /정\s*정\s*전/.test(head) && /정\s*정\s*후/.test(head) ? doc.slice(i) : doc;
}

/** 본문의 '수요예측 일시 A ~ B' */
export function parseDemandDates(text: string): { start?: string; end?: string } {
  const D = '\\d{1,2}\\s*월\\s*\\d{1,2}\\s*일', tight = (x: string) => x.replace(/\s+(?=[년월일])/g, '');
  const m = new RegExp(`수요예측\\s*(?:일시|기간|일정)\\s*(\\d{4}\\s*년\\s*${D})[^~]{0,8}~\\s*((?:\\d{4}\\s*년\\s*)?${D})`).exec(text);
  if (!m) return {};
  const [a] = koDates(tight(m[1])), year = Number(m[1].slice(0, 4)), full = /\d{4}\s*년/.test(m[2]);
  let [b] = koDates(tight(full ? m[2] : `${year}년 ${m[2]}`));
  if (!full && a && b && b < a) [b] = koDates(tight(`${year + 1}년 ${m[2]}`));   // 해를 넘긴 일정
  return { start: a, end: b };
}

const subscriptionStartOf = (text: string) => {
  const m = /청약기일[^0-9]{0,80}?(\d{4}년\s*\d{1,2}월\s*\d{1,2}일|\d{4}\.\d{1,2}\.\d{1,2})/.exec(text);
  if (!m) return undefined;
  const d = /(\d{4})\D+(\d{1,2})\D+(\d{1,2})/.exec(m[1])!;
  return `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}`;
};

/** 정정 문서의 정정표에서 바뀌기 전 일정이 지금 본문보다 이르면 일정 연기로 보고, 바뀌기 전 수요예측·청약 시작일과 밴드를 돌려준다 */
export function parsePostponement(doc: string): import('../../src/lib/types').Postponed | undefined {
  const body = correctedBody(doc);
  if (body === doc) return undefined;
  const text = (x: string) => x.replace(/<[^>]+>/g, ' ');
  const head = text(doc.slice(0, doc.length - body.length)), now = text(body);
  const before = parseDemandDates(head).start, after = parseDemandDates(now).start;
  if (!before || !after || before >= after) return undefined;
  const oldBand = parsePriceBand(head), newBand = parsePriceBand(now);
  const out = { demandForecastStart: before, subscriptionStart: subscriptionStartOf(head),
    ...(oldBand.low && (oldBand.low !== newBand.low || oldBand.high !== newBand.high) ? { priceBandLow: oldBand.low, priceBandHigh: oldBand.high } : {}) };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as import('../../src/lib/types').Postponed;
}

export function parsePriceBand(text: string): { low?: number; high?: number } {
  const m = /(?:희망\s*공모\s*(?:가액|가격|가)|공모\s*희망\s*(?:가액|가격|가))\s*(?:밴드)?\s*(?:인|은|:|：|\()?\s*([\d,]{3,})\s*원?\s*[~∼～〜]\s*([\d,]{3,})\s*원/.exec(text.replace(/&nbsp;|&#160;|&cr;/g, ' '));
  return m ? { low: parseNumber(m[1]), high: parseNumber(m[2]) } : {};
}

const cellText = ($: cheerio.CheerioAPI, el: unknown) => $(el as never).text().replace(/\s+/g, ' ').trim();

/** 공시 원문(XML)의 '수요예측 결과' 부분에서 기관 경쟁률과 의무보유 확약 비율. 표가 없거나 읽을 수 없으면 빈 값 */
export function parseDartDemandResult(xml: string): DemandResult {
  const $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } });
  const tables = $('table').toArray();
  const out: DemandResult = {};
  // 확정공모가액: 정정 전 표('-')를 건너뛰고 숫자가 적힌 마지막 것
  const fp = [...$.root().text().replace(/\s+/g, ' ').matchAll(/(?:공모\s*확정가액|확정\s*공모가액)\s*(?:을|은|:)?\s*(?:1주당\s*)?([\d,]+)\s*원/g)].at(-1);
  if (fp) out.finalPrice = Number(fp[1].replace(/,/g, ''));
  // 정정 문서에는 같은 표가 정정 전/후로 반복되므로 마지막 것을 쓴다
  const precedingText = (t: unknown) => {
    const prev = $(t as never).prevAll('p').slice(0, 3).text();
    return prev.replace(/\s+/g, '');
  };
  // 줄 이름: 빈칸, 앞 번호('1. 미확약'), 각주('경쟁률(주2)', '경쟁률주2)', '경쟁률*2')를 떼고, '계'는 '합계'로
  const label = (r: string[]) => {
    const l = (r[0] ?? '').replace(/\s/g, '').replace(/^\d\.(?=\D|\d+(?:일|개월|주))/, '').replace(/(?:\(?주?\d\)|\*\d?)$/, '');
    return l === '계' ? '합계' : l;
  };
  const isLock = (l: string) => /^\d+(?:개월|일|주일?)(?:확약)?$/.test(l);
  const lockTables: string[][][] = [];
  let lastLock = -1;   // 바로 앞 표가 확약 표였는지
  const isLockLabel = (l: string) => isLock(l) || l === '미확약' || l === '합계';
  for (const [ti, t] of tables.entries()) {
    const before = precedingText(t);
    let rows = $(t).find('tr').toArray().map(tr => $(tr).find('td,th,te,tu').toArray().map(td => cellText($, td)));
    // 확약 표 바로 뒤에 붙는 '외국 기관 + 합계' 표는 줄 이름 칸이 없다: 앞 표의 줄 이름을 차례대로 붙인다
    if (lastLock >= 0 && lastLock === ti - 1 && !rows.some(r => isLockLabel(label(r)))) {
      const names = lockTables.at(-1)!.map(label).filter(isLockLabel);
      const data = rows.filter(r => r.length > 1 && r.every(c => /^[-\d,.\s]*$/.test(c)) && (r.some(c => /\d/.test(c) || c.trim() === '-') || r.length > 5));
      const head = rows.slice(0, rows.indexOf(data[0]));
      if (data.length && data.length === names.length && head.some(r => r.some(c => c.replace(/\s/g, '') === '합계'))) {
        rows = [...head.map(r => ['', ...r]), ...data.map((r, i) => [names[i], ...r])];
        lockTables.push(rows); lastLock = ti;
        continue;
      }
    }
    if (before.includes('수요예측참여내역')) {
      const comp = rows.find(r => /^경쟁률\d?$/.test(label(r)));
      const nums = comp?.slice(1).map(c => parseNumber(c.replace(/^\s*1\s*:\s*(?=[\d,.]{3,})/, ''))).filter((n): n is number => n !== undefined);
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
    if (/의무보유확약(?:기간별|신청|기관수|내역)/.test(before) && rows.some(r => isLock(label(r)))) {
      if (rows.some(r => label(r) === '미확약')) { lockTables.push(rows); lastLock = ti; }
      else if (rows.some(r => label(r) === '합계') && rows.some(r => /대비비율/.test(label(r)))) {
        // 확약한 물량만 적은 표: '총 수량 대비 비율' 줄의 마지막 숫자(수량 기준)가 확약 비율
        const p = rows.find(r => /대비비율/.test(label(r)))!.slice(1).map(c => parseNumber(c.replace('%', ''))).filter((n): n is number => n !== undefined).at(-1);
        if (p !== undefined) out.lockupRatio = p / 100;
      } else if (rows.some(r => r.some(c => /외국|해외|기관투자자/.test(c))) && rows.some(r => label(r) === '합계')) { lockTables.push(rows); lastLock = ti; }
    }
    // 신청가격 분포: 각 줄의 마지막 두 칸이 합계 건수·수량. 정정 문서면 마지막 표가 남는다
    if (before.includes('신청가격분포')) {
      const bids: BidMix = { above: 0, top: 0, within: 0, bottom: 0, below: 0 };
      let seen = false;
      for (const r of rows) {
        const l = label(r);
        if (!l.startsWith('밴드')) continue;
        const k: keyof BidMix = l.includes('상단초과') ? 'above' : l === '밴드상단' ? 'top' : l.includes('하단미만') ? 'below' : l === '밴드하단' ? 'bottom' : 'within';
        // 합계 건수 칸이 비어 있는('-') 문서도 있다: 그때는 투자자 구분별 건수(1, 3, 5…번째 칸)를 더한다
        const total = parseNumber(r[r.length - 2]);
        bids[k] += total ?? r.slice(1, -2).filter((_, i) => i % 2 === 0).reduce((n, c) => n + (parseNumber(c) ?? 0), 0);
        seen = true;
      }
      if (seen) out.bids = bids;
    }
  }
  // 확약 표는 '국내 기관'과 '외국 기관 + 합계'로 나뉘어 실리기도 한다.
  // 머리줄에 '합계' 열이 있는 표가 있으면 그 열(행의 마지막 건수·수량·가격 묶음)만 쓰고, 없으면 모든 열의 수량을 더한다
  if (lockTables.length) {
    const grand = lockTables.findLast(rows => rows.slice(0, 2).some(r => r.slice(1).some(c => c.replace(/\s/g, '') === '합계')));
    const use = grand ? [grand] : lockTables;
    // 한 묶음이 (건수, 수량, 가격) 셋인 표와 (건수, 수량) 둘인 표가 있다: 합계 줄의 칸 수로 가린다
    const width = (use[0].find(r => label(r) === '합계')?.length ?? 1) - 1;
    const step = use.flat().some(r => r.some(c => c.replace(/\s/g, '').startsWith('신청가격'))) || (width % 3 === 0 && width % 2 !== 0) ? 3 : 2;
    const qtyOf = grand
      ? (r: string[]) => parseNumber(r[r.length - (step - 1)]) ?? 0
      : (r: string[]) => r.slice(1).filter((_, i) => i % step === 1).reduce((a, v) => a + (parseNumber(v) ?? 0), 0);
    const sum = (pred: (l: string) => boolean) =>
      use.flat().filter(r => pred(label(r))).reduce((a, r) => a + qtyOf(r), 0);
    // '합계'가 확약한 것만이고 '총합계'가 따로 있는 표도 있다
    const total = sum(l => l === (use.flat().some(r => label(r) === '총합계') ? '총합계' : '합계'));
    // 기간별 칸이 비거나 틀린 문서가 있어 합계에서 미확약을 뺀다. 미확약이 비었거나 합계보다 크면 기간별 합
    const open = sum(l => l === '미확약');
    if (total > 0 && use.flat().some(r => label(r) === '미확약')) out.lockupRatio = (open > 0 && open <= total ? total - open : sum(isLock)) / total;
  }
  return out;
}

/** DART 원문 바이트 → 문자열. 2016년 무렵 문서는 utf-8로 선언돼 있어도 실제로는 EUC-KR이다 */
export function decodeDartXml(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('euc-kr').decode(bytes); }
}

/** 증권발행실적보고서 '청약 및 배정현황'에서 일반청약 경쟁률 = 일반투자자 청약수량 / 최초 배정수량. 정정 보고서는 정정 후(마지막) 표를 쓴다.
 *  기관과 일반을 한 줄에 합친 보고서, 청약수량 칸에 배정된 수량을 적은 보고서는 일반청약 경쟁률을 알 수 없으므로 비워 둔다 */
export function parseDartIssuanceResult(xml: string): { retailCompetition?: number } {
  const $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } });
  const sections = $('title').toArray().filter(t => $(t).text().replace(/\s/g, '').includes('청약및배정현황')).map(t => $(t).parent());
  const name = (c: string[]) => (c[0] ?? '').replace(/&cr;|\s/g, '');
  const tables = sections.flatMap(sec => sec.find('table').toArray()).map(t => $(t).find('tr').toArray().map(tr => $(tr).find('td,th,te,tu').toArray().map(td => cellText($, td))));
  for (const rows of tables.reverse()) {
    const c = rows.find(r => /^(일반|개인)(투자자|청약자|청약|공모|합계)?$/.test(name(r)) && parseNumber(r[1]) && parseNumber(r[4]) !== undefined);
    if (!c) continue;
    const [initial, orders, bids, money, given, paid] = [1, 3, 4, 5, 8, 9].map(i => parseNumber(c[i]) ?? 0);
    if (!rows.some(r => name(r).startsWith('기관')) && !((parseNumber(c[2]) ?? 100) <= 50)) return {};   // 기관과 합친 줄
    if (given && initial === given * 1000) return { retailCompetition: bids / given };   // 최초 배정에만 0을 세 개 더 적음
    if (!given || bids !== given || bids < initial) return { retailCompetition: bids / initial };
    // 여기부터 청약수량이 배정수량과 같음: 배정된 수량을 적은 것. 금액으로 뒷받침될 때만 센다
    const shares = paid ? money / (paid / given) : 0, is = (x: number, y: number, tol: number) => !!y && Math.abs(x / y - 1) < tol;
    if (orders > initial && is(shares, orders, .001)) return { retailCompetition: orders / initial };   // 건수와 수량을 바꿔 적음
    const said = [...$.root().text().matchAll(/비례[^.]{0,20}경쟁률\s*([\d,]+\.\d+)/g)].map(m => parseNumber(m[1]) ?? 0);
    return said.some(x => is(shares / (initial / 2), x, .001)) ? { retailCompetition: shares / initial } : {};
  }
  return {};
}

export interface DartCompanyFilings {
  corpCode: string; name: string; corpCls: string;
  initial?: DartListRow; final?: DartListRow; issuance?: DartListRow; withdrawn: boolean;
  /** 같은 공모의 마지막 투자설명서. 2016~2020년 초 발행조건확정 문서는 DART에서 받을 수 없어(014) 대신 읽는다 */
  prospectus?: DartListRow;
  /** 같은 공모의 마지막 정정 신고서 제출일 (KIND는 정정일을 신고서 제출일로 적기도 한다) */
  lastFiled?: string;
  /** 같은 공모의 마지막 [기재정정] 신고서 (밴드 인하·일정 연기가 여기 실린다) */
  amended?: DartListRow;
}

const CYCLE_DAYS = 365;   // 최초 신고서 후 이 기간 안의 정정·확정·실적보고서만 같은 공모로 본다
const KIND_MATCH_DAYS = 45; // KIND 공모기업의 신고서 제출일과 이만큼 가까우면 같은 공모

/** 예비심사를 승인받은 회사와 청구일 */
export interface Reviewed { name: string; filed: string }

/**
 * 공시 목록을 공모 한 건씩 묶는다.
 * DART의 corp_cls는 "지금" 기준이라 이미 상장한 회사의 IPO도 상장사로 나온다.
 * 그래서 KIND 공모기업 목록이 주어지면 이름과 신고서 제출일이 맞는 공모만 남긴다.
 * 목록이 없으면 비상장(E)·코넥스(N) 발행사만 남긴다.
 * KIND 목록에는 신고서를 낸 회사가 빠지기도 한다 (2026년 11~12월 7곳). 그래서 심사 승인 명단(reviews)에 있는 비상장사는
 * 청구일 뒤에 낸, 철회하지 않은 첫 신고서를 함께 남긴다. known은 이미 받아 둔 신고서 번호 (상장 뒤 회사 구분이 바뀌어도 지킨다).
 */
export function groupDartFilings(rows: DartListRow[],
  kindOfferings?: { name: string; registrationFiled: string; corpCode?: string }[],
  reviews: Reviewed[] = [], known: Set<string> = new Set()): DartCompanyFilings[] {
  const cycles: DartCompanyFilings[] = [];
  const current = new Map<string, DartCompanyFilings>();
  for (const r of [...rows].sort((a, b) => a.rceptNo.localeCompare(b.rceptNo))) {
    const n = r.reportName.replace(/\s/g, '');
    let g = current.get(r.corpCode);
    const inCycle = !!g?.initial && r.filed <= addDays(g.initial.filed, CYCLE_DAYS);
    if (/^(\[첨부(추가|정정)\])?증권신고서\((지분증권|증권예탁증권)\)$/.test(n)) {
      if (g && inCycle && !g.withdrawn && !g.issuance) continue;   // 실적보고서까지 낸 뒤의 새 신고서는 다른 공모(유상증자)다
      g = { corpCode: r.corpCode, name: r.name, corpCls: r.corpCls, initial: r, withdrawn: false };
      current.set(r.corpCode, g); cycles.push(g);
    } else if (!g || !inCycle) continue;
    else if (n.startsWith('[발행조건확정]')) g.final = r;
    else if (/^\[(기재|첨부)정정\]증권신고서/.test(n)) { g.lastFiled = r.filed; if (n.startsWith('[기재정정]')) g.amended = r; }
    else if (n.endsWith('증권발행실적보고서')) g.issuance = r;
    else if (n.endsWith('투자설명서')) g.prospectus = r;
    else if (n.startsWith('철회신고서')) g.withdrawn = true;
  }
  if (!kindOfferings) return cycles.filter(g => g.corpCls === 'E' || g.corpCls === 'N');
  // DART 공시 목록의 회사명은 "지금" 이름이다. 상장 뒤 이름을 바꾼 회사는 회사번호로 맞추고, 이름은 KIND(상장 당시) 것을 쓴다
  // KIND 제출일은 최초 신고서 ±45일, 또는 최초 신고서와 마지막 정정(확정 전) 사이
  const near = (g: DartCompanyFilings, d: string) => {
    const end = [addDays(g.initial!.filed, KIND_MATCH_DAYS), g.lastFiled ?? ''].sort().pop()!;
    return d >= addDays(g.initial!.filed, -KIND_MATCH_DAYS) && d <= end;
  };
  const out: DartCompanyFilings[] = [];
  for (const g of cycles) {
    const byCode = kindOfferings.find(k => k.corpCode === g.corpCode && near(g, k.registrationFiled));
    const byName = kindOfferings.find(k => normalizeName(k.name) === normalizeName(g.name) && near(g, k.registrationFiled));
    const k = byCode ?? byName;
    if (k) out.push(byCode && normalizeName(byCode.name) !== normalizeName(g.name) ? { ...g, name: byCode.name } : g);
  }
  for (const v of reviews) {
    const mine = (g: DartCompanyFilings) => normalizeName(g.name) === normalizeName(v.name) && g.initial!.filed >= v.filed;
    if (out.some(mine)) continue;
    const g = cycles.find(x => mine(x) && !x.withdrawn && (x.corpCls === 'E' || x.corpCls === 'N' || known.has(x.initial!.rceptNo)));
    if (g) out.push(g);
  }
  return out;
}

/** 이 공모의 증권신고서 주요정보를 물을 마지막 날: 실적보고서를 낸 날, 없으면 최초 신고서 1년 뒤 (오늘을 넘지 않게) */
export function estkUntil(g: DartCompanyFilings, today: string): string {
  const end = g.issuance?.filed ?? addDays(g.initial!.filed, CYCLE_DAYS);
  return end < today ? end : today;
}

const ESTK_KEYS = ['shares', 'underwriters', 'faceValue', 'paymentDate', 'allotmentNoticeDate', 'subscriptionStart', 'subscriptionEnd', 'syndicate', 'secondaryShares'] as const;
/** 주요정보에서 온 값을 새로 받은 것으로 모두 바꾼다 (본문에서 읽은 값은 그대로) */
export function refreshEstk(o: DartOffering, estk: DartEstk): DartOffering {
  const rest = Object.fromEntries(Object.entries(o).filter(([k]) => !(ESTK_KEYS as readonly string[]).includes(k)));
  const { priceAtFiling, ...e } = estk;
  const out = { ...rest, ...e } as DartOffering;
  if (o.priceBandHigh == null) { if (priceAtFiling === undefined) delete out.priceBandLow; else out.priceBandLow = priceAtFiling; }
  return out;
}

const DOC_KEYS = ['track', 'valuation', 'allotment', 'depositRate', 'refundDate', 'statements', 'demandForecastStart', 'demandForecastEnd'] as const;
/** 다시 읽었는데 전에 읽은 값이 안 나오면 전 값을 지킨다 (문서가 DART에서 사라졌거나 정정 본문에 그 표가 없을 때) */
export function keepRead(prev: DartOffering | undefined, next: DartOffering): DartOffering {
  if (!prev) return next;
  const out = { ...next };
  if (next.priceBandHigh == null && prev.priceBandHigh != null) { out.priceBandLow = prev.priceBandLow; out.priceBandHigh = prev.priceBandHigh; }
  for (const k of DOC_KEYS) if (out[k] === undefined && prev[k] !== undefined) (out as Record<string, unknown>)[k] = prev[k];
  return out;
}

/** DART 회사 고유번호 목록(corpCode.xml): 종목코드 → 회사번호. 비상장사(종목코드 없음)는 뺀다 */
export function parseDartCorpCodes(xml: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of xml.matchAll(/<list>([\s\S]*?)<\/list>/g)) {
    const corp = m[1].match(/<corp_code>\s*(\d{8})\s*<\/corp_code>/)?.[1];
    const stock = m[1].match(/<stock_code>\s*([0-9A-Z]{6})\s*<\/stock_code>/)?.[1];
    if (corp && stock) out[stock] = corp;
  }
  return out;
}

// ---- 네트워크 (얇게). 키는 쿼리에 들어가므로 오류 메시지는 http.ts가 가린다 ----
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { fetchText, fetchBytes } from '../http';
import { addDays } from '../../src/lib/dates';
import type { DartOffering, DartDemandResult } from './types';
import { parseOfferingTerms, parseSummaryFinancials, fillValuation } from './dart-terms';

/** 밸류에이션 빈칸(배수·주당 평가가액) 보충 버전과, 한 번 수집에서 다시 읽을 최대 건수 */
const VAL_FIX = 2;   // 2026-12: 평 균·거래배수·문장 속 배수 규칙 추가, 빈칸 260곳 다시 읽기
const VAL_FIX_BUDGET = 300;
/** 수요예측 결과 읽기 규칙 판. 신청가격 분포는 있는데 경쟁률이나 확약 비율이 빈 회사(또는 확약 100%)만 한 번 다시 읽는다 */
const RES_FIX = 1;   // 2026-12: 각주 붙은 경쟁률, '계' 줄, 신청내역 표, 확약분만 적은 표
const RES_FIX_BUDGET = 700;
const resGap = (r: DartDemandResult) => !!r.bids && r.resFix !== RES_FIX && (r.institutionalCompetition === undefined || r.lockupRatio === undefined || r.lockupRatio === 1);
const valGap = (v?: import('../../src/lib/types').Valuation) => !v || v.multiple == null || v.perShare == null;

const DART = 'https://opendart.fss.or.kr/api';
/** 저장된 행의 상세 항목 버전. 올리면 다음 수집 때 한 번 다시 받는다 */
const ESTK_V = 2;   // 2: 주요정보를 이 공모 기간 안에서만 받음 (상장 뒤 유상증자 신고서를 집던 것 고침)
const DETAIL_V = 15;   // 15: 확약 표 뒤 줄 이름 없는 외국 기관 표, 14: 일정 연기(정정 전 일정·밴드), 13: 정정 문서는 정정표 다음 본문을 읽음 (정정 후 밴드·수요예측 일정), 12: 요약표 전 신고서(2021~2023)와 단위 없는 배수, 11: 배수·할인율 두 표 모양, 10: 공모가 산정 요약표, 6: 트랙 문구 보강 (기술성장기업에 해당), 7: 수요예측 신청가격 분포, 8: 2025년 트랙 문구 (비교표 무시), 9: 신청가격 분포 합계 칸 빈 문서
const compact = (d: string) => d.replace(/-/g, '');

/** 발행공시(C) 목록. 회사 지정 없이는 3개월 단위로만 조회되므로 90일씩 나눈다 */
/** 확정 공모조건이 실린 문서: [발행조건확정] 정정. 없으면 최초 신고서 뒤에 낸 투자설명서 (예비투자설명서 제외) */
export function finalTerms(g: DartCompanyFilings): DartListRow | undefined {
  if (g.final) return g.final;
  const p = g.prospectus;
  return p && g.initial && p.filed > g.initial.filed && !p.reportName.includes('예비') ? p : undefined;
}

/** 희망공모가·밸류에이션을 읽을 문서: 확정 문서 → 마지막 기재정정 신고서 → 최초 신고서 */
export function termsDocument(g: DartCompanyFilings): DartListRow | undefined {
  return finalTerms(g) ?? g.amended ?? g.initial;
}

const LIST_TYPES = ['C001', 'C005'];   // 지분증권, 기타(외국 회사의 증권예탁증권). 발행공시 전체는 2년에 549쪽인데 이 둘은 40쪽이고, 묶은 결과는 170곳이 똑같았다 (2026-12-24 대조)
export async function fetchDartList(from: string, to: string, key: string): Promise<DartListRow[]> {
  const out: DartListRow[] = [];
  for (const type of LIST_TYPES) for (let s = from; s <= to; s = addDays(s, 90)) {
    const e = addDays(s, 89) < to ? addDays(s, 89) : to;
    for (let page = 1; ; page++) {
      const json = JSON.parse(await fetchText(
        `${DART}/list.json?crtfc_key=${key}&bgn_de=${compact(s)}&end_de=${compact(e)}&pblntf_detail_ty=${type}&page_no=${page}&page_count=100`,
        { minIntervalMs: 300 }));
      out.push(...parseDartList(json));
      if (json.status !== '000' || page >= Number(json.total_page ?? 1)) break;
    }
  }
  return out;
}

/** 회사번호 파일은 3.6MB라 느린 서버에서는 받는 데 4분이 걸린다. 한 번 수집에서 처음 받은 것을 뒤 단계들이 나눠 쓴다 */
export async function cachedCorpCodes(file: string, get: () => Promise<Record<string, string>>): Promise<Record<string, string>> {
  try { if (Date.now() - statSync(file).mtimeMs < 12 * 3600e3) return JSON.parse(readFileSync(file, 'utf-8')); } catch { /* 없거나 깨졌으면 새로 받는다 */ }
  const got = await get();
  try { writeFileSync(file, JSON.stringify(got)); } catch { /* 저장 못 해도 수집은 계속 */ }
  return got;
}

/** DART 회사 고유번호 목록 (zip 안의 CORPCODE.xml) */
export const fetchDartCorpCodes = (key: string) => cachedCorpCodes(join(tmpdir(), 'dart-corp-codes.json'), () => downloadCorpCodes(key));
async function downloadCorpCodes(key: string): Promise<Record<string, string>> {
  const files = unzipSync(await fetchBytes(`${DART}/corpCode.xml?crtfc_key=${key}`, { minIntervalMs: 300 }));
  const name = Object.keys(files).find(f => /\.xml$/i.test(f));
  if (!name) throw new Error('DART corpCode: no xml in zip');
  return parseDartCorpCodes(new TextDecoder('utf-8').decode(files[name]));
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
  kindOfferings?: { name: string; registrationFiled: string }[], reviews: Reviewed[] = [],
): Promise<{ offerings: DartOffering[]; results: DartDemandResult[] }> {
  const groups = groupDartFilings(await fetchDartList(from, to, key), kindOfferings, reviews, new Set(prev.dart.map(o => o.rceptNo)));
  const offerings: DartOffering[] = [];
  const results: DartDemandResult[] = [];
  let fixBudget = VAL_FIX_BUDGET, resBudget = RES_FIX_BUDGET;
  const prevResult = (rceptNo: string) => prev.results.find(r => r.rceptNo === rceptNo);
  const fetchEstk = async (g: DartCompanyFilings) => {
    const until = estkUntil(g, to);
    return parseDartEstk(JSON.parse(await fetchText(
      `${DART}/estkRs.json?crtfc_key=${key}&corp_code=${g.corpCode}&bgn_de=${compact(g.initial!.filed)}&end_de=${compact(until)}`, { minIntervalMs: 300 })), until);
  };
  for (const g of groups) {
    if (!g.initial) continue;
    const fin = finalTerms(g);
    const bandRceptNo = termsDocument(g)!.rceptNo;
    // 이미 받은 문서는 다시 받지 않는다 (같은 최초 신고서 + 같은 밴드 문서)
    const cached = prev.dart.find(o => o.rceptNo === g.initial!.rceptNo && o.bandRceptNo === bandRceptNo && !o.docMissing && o.v === DETAIL_V);
    if (cached) {
      let o = cached.estkV === ESTK_V ? cached : { ...refreshEstk(cached, await fetchEstk(g)), estkV: ESTK_V };
      // 예전에 빈칸으로 받은 밸류에이션: 밴드 문서를 지금 규칙으로 다시 읽고, 그래도 비면 처음 신고서로 채운다 (한 번만)
      if (o.valFix !== VAL_FIX && valGap(o.valuation) && fixBudget > 0) {
        fixBudget--;
        const doc = await fetchDocument(bandRceptNo, key);
        let val = doc ? parseOfferingTerms(correctedBody(doc)).valuation : undefined;
        val = fillValuation(val, o.valuation);
        if (valGap(val) && g.initial.rceptNo !== bandRceptNo) {
          const firstDoc = await fetchDocument(g.initial.rceptNo, key);
          if (firstDoc) val = fillValuation(val, parseOfferingTerms(firstDoc).valuation);
        }
        o = { ...o, ...(val ? { valuation: val } : {}), valFix: VAL_FIX };
      }
      offerings.push(g.withdrawn ? { ...o, withdrawn: true } : o);
      let r = fin && prevResult(fin.rceptNo);
      if (r && resGap(r) && resBudget > 0) {
        resBudget--;
        const doc = await fetchDocument(bandRceptNo, key)
          ?? (g.prospectus && g.prospectus.filed >= termsDocument(g)!.filed ? await fetchDocument(g.prospectus.rceptNo, key) : undefined);
        if (doc) {
          const { institutionalCompetition: ic, lockupRatio: lr } = parseDartDemandResult(correctedBody(doc));
          const { lockupRatio: was, ...rest } = r;
          const lock = was === undefined || was === 1 ? lr : was;
          r = { ...rest, ...(rest.institutionalCompetition === undefined && ic !== undefined ? { institutionalCompetition: ic } : {}), ...(lock !== undefined ? { lockupRatio: lock } : {}), resFix: RES_FIX };
        }
      }
      if (r) results.push(r);
    } else {
      const estk = await fetchEstk(g);
      // 희망 공모가 밴드는 발행조건확정 문서(없으면 최초 신고서) 본문에서 읽는다
      // 2016~2020년 초 발행조건확정 문서는 DART에 파일이 없다(014). 그때는 같은 날 이후 낸 투자설명서를 읽는다
      const bandFiled = termsDocument(g)!.filed;
      const rawDoc = await fetchDocument(bandRceptNo, key)
        ?? (g.prospectus && g.prospectus.filed >= bandFiled ? await fetchDocument(g.prospectus.rceptNo, key) : undefined);
      const bandDoc = rawDoc && correctedBody(rawDoc);
      const bandText = bandDoc ? bandDoc.replace(/<[^>]+>/g, ' ') : '';
      let band = bandDoc ? parsePriceBand(bandText) : {};
      // 확정 문서에 범위가 안 적힌 곳(정정표에만 있는 양식)은 마지막 투자설명서, 없으면 최초 신고서에서
      const fullNo = (g.prospectus ?? g.initial).rceptNo;
      const fullDoc = bandDoc && band.high === undefined && fullNo !== bandRceptNo ? { d: await fetchDocument(fullNo, key) } : undefined;
      if (fullDoc?.d) { const d = fullDoc.d; band = parsePriceBand(correctedBody(d).replace(/<[^>]+>/g, ' ')); }
      const demand = parseDemandDates(bandText);
      // 일정 연기는 그 뒤 정정 문서에서는 안 보일 수 있어, 앞서 읽은 값을 이어 쓴다
      const postponed = (rawDoc && parsePostponement(rawDoc)) || prev.dart.find(o => o.rceptNo === g.initial!.rceptNo)?.postponed;
      const terms: ReturnType<typeof parseOfferingTerms> = bandDoc ? parseOfferingTerms(bandDoc) : {};
      // 발행조건확정 문서에 공모가 산정 요약표가 없으면 배수·주당 평가가액을 처음 신고서에서 채운다
      if (bandDoc && valGap(terms.valuation) && g.initial.rceptNo !== bandRceptNo) {
        const firstDoc = await fetchDocument(g.initial.rceptNo, key);
        const v = fillValuation(terms.valuation, firstDoc ? parseOfferingTerms(firstDoc).valuation : undefined);
        if (v) terms.valuation = v;
      }
      // 요약재무정보는 제2부(회사에 관한 사항)에 있다. 발행조건확정 문서에는 없으므로 최근 투자설명서(없으면 최초 신고서)를 읽는다
      let statements = bandDoc ? parseSummaryFinancials(bandDoc, { interim: true }) : undefined;
      if (!statements && fullNo !== bandRceptNo) {
        const full = fullDoc ? fullDoc.d : await fetchDocument(fullNo, key);
        statements = full ? parseSummaryFinancials(full, { interim: true }) : undefined;
      }
      const { shares, underwriters, priceAtFiling, ...estkMore } = estk;
      offerings.push(keepRead(prev.dart.find(o => o.rceptNo === g.initial!.rceptNo), { corpCode: g.corpCode, name: g.name, rceptNo: g.initial.rceptNo, registrationFiled: g.initial.filed, estkV: ESTK_V,
        priceBandLow: band.low ?? priceAtFiling, priceBandHigh: band.high, shares, underwriters, bandRceptNo, v: DETAIL_V,
        ...(demand.start ? { demandForecastStart: demand.start, demandForecastEnd: demand.end } : {}),
        ...(postponed ? { postponed } : {}), valFix: VAL_FIX,
        ...estkMore, ...terms, ...(statements?.length ? { statements } : {}), ...(bandDoc ? {} : { docMissing: true }), ...(g.withdrawn ? { withdrawn: true } : {}) }));
      if (fin && bandDoc) results.push({ corpCode: g.corpCode, name: g.name, rceptNo: fin.rceptNo, filed: fin.filed, ...parseDartDemandResult(bandDoc), resFix: RES_FIX });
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

/** 회사의 최근 1년 DART 공시 (전체 종류, 최신 30건) */
export async function fetchDartDisclosures(corpCode: string, key: string, today: string): Promise<import('../../src/lib/types').Disclosure[]> {
  const from = addDays(today, -365);
  const json = JSON.parse(await fetchText(
    `${DART}/list.json?crtfc_key=${key}&corp_code=${corpCode}&bgn_de=${compact(from)}&end_de=${compact(today)}&page_count=30`, { minIntervalMs: 300 }));
  const raw = (json as { list?: Record<string, string>[] }).list ?? [];
  return parseDartList(json).map((x, i) => ({ rceptNo: x.rceptNo, date: x.filed, title: x.reportName,
    ...(raw[i]?.flr_nm ? { filer: raw[i].flr_nm.trim() } : {}), ...(raw[i]?.rm?.trim() ? { rm: raw[i].rm.trim() } : {}) }));
}
