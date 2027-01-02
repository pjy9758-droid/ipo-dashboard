import type { IpoRecord } from '../../src/lib/types';
import { feeTotal, type FeeFile } from '../../src/lib/offer-fee';
import type { LongPrices } from '../../src/lib/yearly';
import type { FloatFile } from './float';
import type { SplitFile } from '../../src/lib/offer-split';
import type { GuardField } from '../../src/lib/guard';
import type { RetailAudit } from './retail-audit';
import type { FinalFile } from '../../src/lib/final-terms';
import type { DartListRow } from './dart';
import type { DemandAudit } from './demand-audit';
import { offeredShares } from '../../src/lib/clean';
import { addDays, daysBetween } from '../../src/lib/dates';
import { normalizeName } from '../normalize';

/** hide: 확인될 때까지 화면에서 비울 칸. 없으면 알리기만 한다 (날짜는 비우면 단계가 어긋나므로 알리기만) */
export interface Problem { name: string; what: string; id?: string; hide?: GuardField }
export interface Unknown { name: string; filed: string; rceptNo: string }

/** 화면의 기록을 다른 두 자료와 맞댄다. 수집 규칙과 따로 만든 검사라, 수집이 놓친 것을 여기서 잡는다 */
export function crossCheck(records: IpoRecord[], rows: DartListRow[], corps: { name: string; code?: string; listed: string }[], from: string): { filings: number; listings: number; problems: Problem[]; unknown: Unknown[] } {
  const problems: Problem[] = [], same = (a: string, b: string) => normalizeName(a) === normalizeName(b);
  // 1. DART: 심사를 승인받은 회사가 청구 뒤에 낸, 철회하지 않은 신고서가 사이트에도 있는지
  const byCorp = new Map<string, DartListRow[]>();
  for (const r of [...rows].sort((a, b) => a.rceptNo.localeCompare(b.rceptNo))) byCorp.set(r.corpCode, [...(byCorp.get(r.corpCode) ?? []), r]);
  const unknown: Unknown[] = [];
  let filings = 0;
  for (const list of byCorp.values()) {
    const first = list.filter((r, i) => /^(\[첨부(추가|정정)\])?증권신고서\((지분증권|증권예탁증권)\)$/.test(r.reportName.replace(/\s/g, '')) && !list.slice(i + 1).some(x => x.reportName.includes('철회신고서')));
    if (!first.length) continue;
    // 사이트에 없는 비상장 회사의 진행 중인 신고서: 상장하려는 공모인지는 본문을 봐야 안다 (이미 상장한 회사는 아래 2번에서 본다)
    if (first[0].corpCls === 'E' && !list.some(x => /철회신고서|발행실적보고서/.test(x.reportName)) && !records.some(r => r.corpCode === list[0].corpCode || same(r.name, list[0].name))) {
      const last = list.filter(x => x.reportName.includes('증권신고서')).at(-1)!;
      unknown.push({ name: last.name, filed: first[0].filed, rceptNo: last.rceptNo });
    }
    const mine = records.filter(r => r.dates.preReviewFiled && r.listingType !== 'spac_merger' && (r.corpCode === list[0].corpCode || same(r.name, list[0].name)));
    if (!mine.length) continue;
    filings++;
    for (const r of mine) {
      const f = first.find(x => x.filed >= r.dates.preReviewFiled!);
      if (f && r.reviewOutcome === 'approved' && !r.dates.registrationFiled && !r.dates.listing) problems.push({ name: r.name, what: `신고서 ${f.filed} 제출(DART), 사이트에는 없음` });
    }
  }
  // 2. 거래소 상장법인 목록: 상장한 회사가 사이트에도 있는지, 상장일이 맞는지 (합병 상장은 며칠 다르게 적히기도 한다)
  const fresh = corps.filter(c => c.listed >= from), listed = records.filter(r => r.dates.listing);
  for (const c of fresh) {
    const mine = listed.filter(r => (c.code && r.stockCode === c.code) || same(r.name, c.name));
    if (!mine.length) problems.push({ name: c.name, what: `${c.listed} 상장(거래소), 사이트에는 없음` });
    else if (!mine.some(r => Math.abs(daysBetween(r.dates.listing!, c.listed)) <= 7)) problems.push({ name: c.name, what: `상장일 거래소 ${c.listed}, 사이트 ${mine.map(r => r.dates.listing).join(', ')}` });
  }
  return { filings, listings: fresh.length, problems, unknown };
}

/** 상장하려는 공모의 신고서인지: 유상증자 신고서에는 상장예비심사와 수요예측이 함께 나오지 않는다 */
export const isIpoFiling = (xml: string): boolean => { const t = xml.replace(/<[^>]+>/g, '').replace(/\s/g, ''); return t.includes('상장예비심사') && t.includes('수요예측'); };

/** 보고서 쪽이 틀린 것을 원문에서 확인한 곳 (사이트 값이 맞다): 회사 번호별 항목 */
const REPORT_TYPO: Record<string, string> = {
  '00148364-20170327': '공모가,공모금액',   // 하림지주: 인수금액 표만 21,700원, 조달금액 표는 20,700원
  '01110076-20160120': '공모가',   // 비유테크놀러지: 인수수량을 1,700,000주로 적음, 배정 합계는 1,750,000주
  '01311055-20200915': '공모가,공모금액',   // 쿠콘: 인수금액에 10억원이 더해짐, 조달금액 표는 45,000원
  '01506617-20240426': '공모가,공모금액',   // 쓰리빌리언: 인수금액 140억원, 배정금액은 주당 4,500원
  '01418543-20191122': '청약일',   // 케이비제20호스팩: 2019년으로 적음
  '01652970-20220502': '청약일',   // 하나금융23호스팩: 2002년으로 적음
  '01259418-20180713': '납입일',   // 대보마그네틱: 상장일(11.6) 뒤인 11월 30일로 적음
};
const won = (n: number) => `${n.toLocaleString('en-US')}원`, eok = (n: number) => `${Math.round(n / 1e7) / 10}억원`;
/** 화면에 나가는 값을 증권발행실적보고서와 맞댄다. 보고서로 채우는 값도, 채우지 못하고 버린 값이 있으면 여기서 드러난다 */
export function checkReports(records: IpoRecord[], file: FinalFile): Problem[] {
  const problems: Problem[] = [];
  for (const r of records) {
    const f = file[r.id], { dates: d, offer: o } = r;
    if (!f?.i) continue;
    const add = (kind: string, what: string) => { if (!REPORT_TYPO[r.id]?.split(',').includes(kind)) { const hide = ({ 공모가: 'finalPrice', 공모금액: 'amount', 배정: 'allotment' } as Record<string, GuardField>)[kind]; problems.push({ name: r.name, what, ...(hide ? { id: r.id, hide } : {}) }); } };
    const pair = (kind: string, a: string, b: string) => add(kind, `${kind} 사이트 ${a}, 발행실적보고서 ${b}`);
    // 천원 단위로 적거나 0을 하나 더 적은 보고서는 10의 거듭제곱만큼 다르다
    const unit = (x: number) => { const e = Math.log10(x); return Math.abs(e) > .5 && Math.abs(e - Math.round(e)) < .01; };
    if (f.u?.length) {
      const n = f.u.reduce((t, x) => t + x[1], 0), a = f.u.reduce((t, x) => t + x[2], 0), p = a / n;
      if (o.finalPrice && !unit(p / o.finalPrice) && Math.abs(p / o.finalPrice - 1) > .005) pair('공모가', won(o.finalPrice), won(Math.round(p)));
      if (o.amountKrw && !unit(a / o.amountKrw) && Math.abs(a / o.amountKrw - 1) > .005) pair('공모금액', eok(o.amountKrw), eok(a));
    }
    if (f.s && (f.s[0] !== d.subscriptionStart || f.s[1] !== d.subscriptionEnd)) pair('청약일', `${d.subscriptionStart}~${d.subscriptionEnd}`, f.s.join('~'));
    if (f.p && f.p !== d.payment) pair('납입일', d.payment ?? '없음', f.p);
    const totals = [offeredShares(r), o.shares].filter((x): x is number => !!x);
    if (f.a && totals.length) for (const [k, label] of [['employee', '우리사주'], ['institution', '기관'], ['retail', '일반']] as const) {
      const g = o.allotment?.[k];
      if (g && totals.every(t => Math.abs(g.shares[1] / t * 100 - g.pct[1]) > 1)) add('배정', `배정 주식수가 비율과 다름 (${label} ${g.shares[1].toLocaleString('en-US')}주, ${g.pct[1]}%)`);
    }
  }
  return problems;
}

/** 화면에 나가는 값끼리 앞뒤가 맞는지. 출처 원문의 오타나 잘못 읽은 값은 다른 목록과 맞대도 안 보여서 따로 본다 */
export function checkValues(records: IpoRecord[], from: string): Problem[] {
  const problems: Problem[] = [], seen = new Map<string, string>();
  for (const r of records) {
    const { dates: d, offer: o } = r, add = (what: string, hide?: GuardField) => problems.push({ name: r.name, what, ...(hide ? { id: r.id, hide } : {}) });
    if ((d.listing ?? d.registrationFiled ?? '') < from || r.listingType === 'spac_merger' || r.offerWithdrawn) continue;
    if (d.listing) { const k = `${normalizeName(r.name)}|${d.listing}`; if (seen.has(k)) add(`${d.listing} 상장이 두 번 실림`); seen.set(k, r.id); }
    const line = [d.registrationFiled, d.demandForecastStart, d.demandForecastEnd, d.subscriptionStart, d.subscriptionEnd, d.payment, d.listing].filter((x): x is string => !!x);
    const at = line.findIndex((x, i) => i > 0 && x < line[i - 1]);
    if (at > 0) add(`날짜 순서가 어긋남 (${line[at - 1]} 다음에 ${line[at]})`);
    if (d.demandForecastStart && d.subscriptionStart && daysBetween(d.demandForecastStart, d.subscriptionStart) > 45) add(`수요예측 날짜가 청약과 ${daysBetween(d.demandForecastStart, d.subscriptionStart)}일 떨어짐`);
    const { finalPrice: p, amountKrw: a, shares: n, priceBandLow: lo, priceBandHigh: hi } = o;
    if (p && a && n && (a / p / n > 1.5 || a / p / n < 0.5)) add(`공모금액 ${a}원이 주식수 ${n} × 공모가 ${p}와 다름`, 'amount');
    if (lo && hi && (lo > hi || hi > lo * 2)) add(`희망가 ${lo}~${hi}원`, 'band');
    const al = o.allotment, sum = (i: 0 | 1) => [al?.employee, al?.institution, al?.retail].reduce((t, g) => t + (g?.pct[i] ?? 0), 0);
    if (al && (sum(0) > 101 || sum(1) < 95)) add(`배정 비율 합 ${sum(0) === sum(1) ? sum(0).toFixed(1) : `${sum(0).toFixed(1)}~${sum(1).toFixed(1)}`}%`, 'allotment');
  }
  return problems;
}

/** 청약수량이 청약금액과도 합계와도 안 맞지만, 원문에서 수량을 확인한 보고서 */
const RETAIL_SEEN = new Set(['20190426000090' /* 한화에스비아이스팩: 합계 칸이 기관을 빠뜨리고 일반 수량만 적음 */, '20230217001632' /* 미래에셋비전스팩2호: 합계에서 기관 물량만 다르고 일반 수량은 합계와 이어짐 */]);
/** 일반경쟁률을 증권발행실적보고서에서 다시 센 값과 맞댄다. unread는 아직 다시 세지 않은 보고서 */
export function checkRetail(records: IpoRecord[], rows: { corpCode?: string; name: string; rceptNo: string; filed: string; retailCompetition?: number }[], file: FinalFile, audits: Record<string, RetailAudit>): { problems: Problem[]; unread: string[] } {
  const problems: Problem[] = [], unread: string[] = [], n = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 2 });
  for (const r of records) {
    const v = r.results.retailCompetition, filed = r.dates.registrationFiled;
    if (r.listingType === 'spac_merger' || (!filed && v == null)) continue;   // 일반 청약이 없음
    // 정정 보고서는 상장 뒤에도 나온다. 같은 회사의 다른 공모와 섞이지 않게 여덟 달 안의 것만 본다
    const own = rows.filter(x => x.retailCompetition !== undefined && (x.corpCode ? x.corpCode === r.corpCode : normalizeName(x.name) === normalizeName(r.name)) && x.filed >= (filed ?? '') && x.filed <= addDays(r.dates.listing ?? filed ?? x.filed, 240));
    const no = own.map(x => x.rceptNo).sort().at(-1) ?? file[r.id]?.i;
    if (!no) { if (v != null) problems.push({ name: r.name, what: `일반경쟁률 ${n(v)}대 1의 발행실적보고서를 찾을 수 없음` }); continue; }
    const a = audits[no], add = (what: string, hide?: GuardField) => problems.push({ name: r.name, what, ...(hide ? { id: r.id, hide } : {}) });
    if (!a) { unread.push(no); continue; }
    // 거둔 첫 신고서의 기록이면, 이 보고서는 같은 회사가 다시 낸 신고서의 것이다
    if (v == null) { if (a.comp !== undefined && !(r.corpCode && records.some(x => x !== r && x.corpCode === r.corpCode && x.results.retailCompetition != null && (x.dates.registrationFiled ?? '') > (filed ?? '')))) add(`일반경쟁률이 발행실적보고서에는 있는데(${n(a.comp)}대 1) 사이트에는 없음`); continue; }
    if (a.comp === undefined) add(`일반경쟁률 ${n(v)}대 1이 사이트에 있는데 발행실적보고서로는 알 수 없음(${a.why})`, 'retail');
    else if (Math.abs(a.comp - v) > Math.max(.006, v * .001)) add(`일반경쟁률 사이트 ${n(v)}대 1, 발행실적보고서로 다시 세면 ${n(a.comp)}대 1`, 'retail');
    else if (a.weak && !RETAIL_SEEN.has(no)) add(`일반경쟁률 ${n(v)}대 1: 발행실적보고서의 청약수량이 청약금액, 합계와 모두 안 맞음`, 'retail');
  }
  return { problems, unread };
}

/** 신고서 안에서 숫자끼리 안 맞는 것을 원문에서 확인한 곳. 신고서가 스스로 적은 값을 그대로 쓴다 */
const DEMAND_TYPO: Record<string, string> = {
  '20171120000162': '배정,확약',   // 체리부로: 신청수량에서 0 하나가 빠짐
  '20200609000046': '확약',   // 엘이티: 적힌 비율 24.5%, 확약 물량 합으로는 18.7%
  '20210504000459': '확약',   // 씨앤씨인터내셔널: 신청수량 합계가 표마다 다름 (10.2억 주와 8.8억 주)
};
type ResultRow = { corpCode?: string; name: string; rceptNo: string; filed: string; institutionalCompetition?: number; lockupRatio?: number };
/** 기관경쟁률과 확약 비율을, 같은 신고서의 다른 칸들로 다시 센 값과 맞댄다. unread는 아직 다시 세지 않은 신고서 */
export function checkDemand(records: IpoRecord[], rows: ResultRow[], file: FinalFile, audits: Record<string, DemandAudit>): { problems: Problem[]; unread: string[] } {
  const problems: Problem[] = [], unread: string[] = [], pct = (n: number) => `${(n * 100).toFixed(2)}%`, n = (x: number) => x.toLocaleString('en-US');
  const byCorp = new Map<string, ResultRow[]>();
  for (const x of rows) if (x.institutionalCompetition !== undefined || x.lockupRatio !== undefined) for (const k of [x.corpCode, normalizeName(x.name)]) if (k) byCorp.set(k, [...(byCorp.get(k) ?? []), x]);
  for (const r of records) {
    const { institutionalCompetition: ic, lockupRatio: lock } = r.results;
    if (ic == null && lock == null) continue;
    const mine = (byCorp.get(r.corpCode ?? '') ?? byCorp.get(normalizeName(r.name)) ?? []).filter(x => x.filed >= (r.dates.registrationFiled ?? '') && x.filed <= (r.dates.listing ?? '9')).sort((a, b) => a.rceptNo.localeCompare(b.rceptNo));
    const f = file[r.id], no = f?.l && (f.ic || f.lock !== undefined) ? f.l : mine.at(-1)?.rceptNo;
    if (!no) continue;
    const a = audits[no], skip = (k: string) => DEMAND_TYPO[no]?.split(',').includes(k);
    if (!a) { unread.push(no); continue; }
    const add = (what: string, hide?: GuardField) => problems.push({ name: r.name, what, ...(hide ? { id: r.id, hide } : {}) });
    if (ic == null && a.comp && a.comp <= 5000) add(`기관경쟁률이 신고서 표에는 있는데(${n(a.comp)}대 1) 사이트에는 없음`);   // 5,000대 1이 넘는 값은 표의 오타로 보고 화면에서 뺀다
    if (ic != null && a.comp && Math.abs(a.comp / ic - 1) > .01) add(`기관경쟁률 사이트 ${n(ic)}대 1, 신고서 표 ${n(a.comp)}대 1`, 'ic');
    if (ic != null && a.qty && !skip('배정')) {
      const base = a.qty / ic, inst = r.offer.allotment?.institution?.shares ?? [], all = Math.max(offeredShares(r) ?? 0, r.offer.shares ?? 0);
      if (all && !inst.some(x => Math.abs(base / x - 1) < .03) && !(base > all * .5 && base < all * 1.03)) add(`기관 신청수량 ${n(a.qty)}주 ÷ 경쟁률 ${n(ic)}이 기관 배정 주식수와 다름`, 'ic');
    }
    if (a.lock === undefined || skip('확약')) continue;
    if (lock == null) add(`확약 비율이 신고서 표에는 있는데(${pct(a.lock)}) 사이트에는 없음`);
    else if (Math.abs(a.lock - lock) >= .002) add(`확약 비율 사이트 ${pct(lock)}, 신고서 표로 다시 세면 ${pct(a.lock)}`, 'lock');
  }
  return { problems, unread };
}

/** 인수수수료: 확정 신고서의 표에서만 가져온다. 요율이 있을 수 없는 값이면 비우고, 못 읽었거나 한 자리에서만 본 곳은 알린다 (최근 상장만, 지난 것은 2027-01-01에 모두 대조했다) */
export function checkFees(records: IpoRecord[], fees: FeeFile, since = ''): Problem[] {
  return records.flatMap((r): Problem[] => {
    const f = fees[r.id], A = r.offer.amountKrw, v = feeTotal(r);
    if (!f || !A || (r.listingType !== 'general' && r.listingType !== 'transfer')) return [];
    if (v && (v / A < .003 || v / A > .105)) return [{ name: r.name, id: r.id, hide: 'fee', what: `인수수수료 ${eok(v)}이 공모금액의 ${(v / A * 100).toFixed(1)}%` }];
    if ((r.dates.listing ?? '9') < since) return [];
    return !v ? [{ name: r.name, what: '인수수수료를 확정 신고서에서 읽지 못함' }] : 'once' in f && f.once ? [{ name: r.name, what: `인수수수료 ${eok(v)}을 신고서의 한 자리에서만 확인` }] : [];
  });
}

/** 유통물량: 신고서 표의 총 주식 수를 거래소의 상장 첫날 주식 수와 맞댄다. 전환우선주나 스톡옵션까지 더한 표는 조금 클 수 있지만, 작으면 일부 주주만 적은 표다 */
export function checkFloat(records: IpoRecord[], float: FloatFile, split: SplitFile): Problem[] {
  return records.flatMap((r): Problem[] => {
    const e = float[r.id], s = split[r.id], t = s && 't' in s ? s.t : undefined;
    if (!e || 'none' in e) return [];
    const bad = (why: string): Problem[] => [{ name: r.name, id: r.id, hide: 'float', what: `유통물량 표${why}` }], n = e.steps.map(x => x.n), num = (x: number) => x.toLocaleString('en-US');
    if (n.some((x, i) => i > 0 && x < n[i - 1]) || n.at(-1)! > e.total) return bad('의 누적 주식 수가 앞뒤가 안 맞음');
    if (t && (e.total < t * .97 || e.total > t * 1.7 || n[0] > t)) return bad(`의 총 ${num(e.total)}주, 거래소 상장주식 ${num(t)}주`);
    return [];
  });
}

/** 주가: KIND의 현재가와 첫날 수익률을 거래소 공식 종가와 맞댄다. 거래가 멈춘 회사의 기준가격은 거래된 값이 아니라 보지 않는다 */
export function checkPrices(records: IpoRecord[], long: LongPrices): Problem[] {
  const won = (x: number) => `${x.toLocaleString('en-US')}원`, pct = (x: number) => `${x >= 1 ? '+' : ''}${Math.round((x - 1) * 100)}%`;
  const found = records.flatMap((r): Problem[] => {
    const p = r.prices, c = long.close?.[r.id], first = long.first?.[r.id], offer = r.offer.finalPrice, out: Problem[] = [];
    if (p.latest && c && p.latestDate === long.latest && long.traded?.[r.id] === long.latest && p.latest !== c)
      out.push({ name: r.name, id: r.id, hide: 'latest', what: `현재가 ${won(p.latest)}, 거래소 종가 ${won(c)} (${long.latest!.slice(2).replace(/-/g, '.')})` });
    if (p.firstDayClose && first && offer) { const a = p.firstDayClose / (p.adjOfferPrice ?? offer), b = first / offer; if (Math.abs(a / b - 1) > .005) out.push({ name: r.name, id: r.id, hide: 'first', what: `첫날 수익률 ${pct(a)}, 거래소 종가로는 ${pct(b)}` }); }
    return out;
  });
  // 수십 곳이 한꺼번에 다르면 값이 아니라 종가표가 잘못 온 것이다. 그것으로 멀쩡한 현재가를 비우지 않는다
  const late = found.filter(p => p.hide === 'latest');
  return late.length < 30 ? found : [...found.filter(p => p.hide !== 'latest'), { name: '현재가', what: `${late.length}곳이 한꺼번에 거래소 종가표와 다름: 종가표 확인 필요 (값은 그대로 둠)` }];
}

/** 평가가액과 희망가로 할인율을 다시 셈해 맞댄다. 신고서가 스스로 반올림하거나 조금 틀리게 적기도 해 4%p까지는 둔다 */
export function checkValuation(records: IpoRecord[], since: string): Problem[] {
  return records.flatMap((r): Problem[] => {
    const { priceBandLow: lo, priceBandHigh: hi, valuation: v } = r.offer, at = r.dates.listing ?? r.dates.registrationFiled, d = v?.discount && [v.discount].flat().slice().sort((a, b) => a - b), p = v?.perShare;
    if ((r.listingType !== 'general' && r.listingType !== 'transfer') || !at || at < since || (!lo && !hi)) return [];
    if (!lo || !hi) return [{ name: r.name, what: lo ? `희망공모가 상단이 없음 (하단 ${lo.toLocaleString('en-US')}원)` : `희망공모가 하단이 없음 (상단 ${hi!.toLocaleString('en-US')}원)` }];
    if (!p || !d?.length) return [];
    const a = (1 - hi / p) * 100, b = (1 - lo / p) * 100;
    return Math.abs(d[0] - a) > 4 || Math.abs(d.at(-1)! - b) > 4 ? [{ name: r.name, id: r.id, hide: 'valuation', what: `할인율 ${d[0]}~${d.at(-1)}%, 평가가액 ${p.toLocaleString('en-US')}원과 희망가로는 ${a.toFixed(1)}~${b.toFixed(1)}%` }] : [];
  });
}

/** 신청가격 분포: 참여 기관은 많아야 2천여 곳이다. 만 건을 넘으면 수량을 건수로 읽은 것이다 */
export function checkBids(records: IpoRecord[], since: string): Problem[] {
  return records.flatMap((r): Problem[] => {
    const b = r.results.bids, n = b ? Object.values(b).reduce((x, y) => x + y, 0) : 1;
    return b && (r.dates.listing ?? r.dates.registrationFiled ?? '') >= since && (!n || n > 10_000) ? [{ name: r.name, id: r.id, hide: 'bids', what: n ? `신청가격 분포 합이 ${n.toLocaleString('en-US')}건` : '신청가격 분포가 모두 0건' }] : [];
  });
}
