import type { KindMerger, Merger } from '../../src/lib/spac-merger';
import * as cheerio from 'cheerio';
import { addDays, daysBetween } from '../../src/lib/dates';

type Row = Record<string, string>;
export type MgRs = { status: string; group?: { title: string; list: Row[] }[] };
const clean = (s = '') => s.replace(/㈜|\(주\)|주식회사|\((?:[A-Za-z][^)]*)\)|주\d\)|농업회사법인/g, '').replace(/\s+/g, '').replace('기업인주목적', '기업인수목적').trim();
/** 원문의 오타(기업인주목적)를 바로잡는다 */
const isSpac = (s: string) => /기업인[수주]목적|스팩/.test(s.replace(/\s/g, ''));
const num = (s = '') => { const n = Number(s.replace(/[,\s원주]/g, '')); return Number.isFinite(n) && n > 0 ? n : undefined; };
const day = (s = '') => { const m = s.match(/(\d{4})\s*[년.-]\s*(\d{1,2})\s*[월.-]\s*(\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : undefined; };
const near = (a: number, b: number) => Math.abs(a / b - 1) < 0.005;

/** DART 합병 증권신고서 주요정보(mgRs)에서 스팩합병만 추린다. 신고서가 여럿이면 접수 순 */
export function parseMergers(corpCode: string, j: MgRs): Merger[] {
  const g = (t: string) => j.group?.find(x => x.title.startsWith(t))?.list ?? [];
  const out: Merger[] = [];
  for (const m of g('일반사항')) {
    const mine = (x: Row) => x.rcept_no === m.rcept_no, sides = g('당사회사').filter(mine), issues = g('발행증권').filter(mine);
    const spac = sides.find(x => isSpac(x.cmpnm)), co = sides.find(x => !isSpac(x.cmpnm));
    if (!spac || !co) continue;
    const keep = /소멸|피합병/.test(co.sen) || (/존속|합병회사|합병법인/.test(spac.sen) && !/소멸|피합병/.test(spac.sen)) ? 'spac' : 'co';
    // 발행가액은 존속회사 1주의 값이다. 다른 쪽 값은 '가액' 문구에서, 없으면 비율로 셈한다
    const text = (m.rt_vl ?? '').replace(/(\d)\s*[\r\n]+\s*(?=[\d,.])/g, '$1'), own = num(issues.map(x => x.slprc).find(x => num(x)));
    const wons = [...text.matchAll(/([\d,]{3,})\s*원/g)].map(x => num(x[1])!).filter(Boolean), rates = [...text.matchAll(/\d+\.\d{3,}/g)].map(x => Number(x[0]));
    const other = own && wons.find(w => w !== own && (!rates.length || rates.some(r => near(w / own, r) || near(own / w, r))));
    const rate = own && other ? rates.find(r => near(other / own, r)) : rates[0];
    const lost = other ?? (own && rate ? Math.round(own * rate) : undefined);
    const coPrice = keep === 'spac' ? lost : own, spacPrice = keep === 'spac' ? own : lost;
    const coShares = sides.filter(x => x.cmpnm === co.cmpnm).reduce((a, x) => a + (num(x.isstk_cnt) ?? 0), 0), newShares = issues.reduce((a, x) => a + (num(x.cnt) ?? 0), 0);
    const set: Merger = { co: clean(co.cmpnm), spac: clean(spac.cmpnm), keep, corpCode, rcept: m.rcept_no, coPrice, spacPrice, ratio: rate ?? (own && lost ? Math.round(lost / own * 1e4) / 1e4 : undefined),
      value: coPrice && coShares ? coPrice * coShares : undefined, newShares: newShares || undefined,
      board: day(m.bddd), meeting: day(m.ap_gmtsck), merged: day(m.mgdt_etc), auditor: m.exevl_int && m.exevl_int !== '-' ? m.exevl_int.replace(/\s+/g, ' ').trim() : undefined };
    out.push(Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined)) as unknown as Merger);
  }
  return out.sort((a, b) => a.rcept.localeCompare(b.rcept));
}

/** 회사합병 결정(cmpMgDecsn)에서 그 회사와의 합병 신주 상장(예정)일. 정정본이 최신 */
export function listingDay(co: string, decisions: Row[]): string | undefined {
  return decisions.filter(x => clean(x.mgptncmp_cmpnm) === co).sort((a, b) => b.rcept_no.localeCompare(a.rcept_no)).map(x => day(x.mgsc_nstklstprd)).find(Boolean);
}

/** KRX 일별 표에서 상장주식수가 atLeast 이상이 된 첫 거래일 (from 에는 아직 아니어야 한다). 날짜를 반씩 좁혀 몇 번만 부른다 */
export async function firstDayWith(code: string, from: string, to: string, atLeast: number, table: (d: string) => Promise<Map<string, { shares: number }> | undefined>): Promise<string | undefined> {
  // 휴장일이면 그 앞 거래일의 표를 본다
  const has = async (d: string): Promise<{ d: string; yes: boolean } | undefined> => {
    for (let i = 0; i < 12; i++) { const x = addDays(d, -i), t = await table(x); if (t?.size) return { d: x, yes: (t.get(code)?.shares ?? 0) >= atLeast }; }
    return undefined;
  };
  const a = await has(from), b = await has(to);
  if (!a || !b || a.yes || !b.yes) return undefined;
  let lo = a.d, hi = b.d;
  while (daysBetween(lo, hi) > 1) {
    const mid = addDays(lo, Math.floor(daysBetween(lo, hi) / 2)), m = await has(mid);
    if (!m) return undefined;
    if (m.yes) hi = m.d; else lo = mid;   // mid 까지는 아직 아니다
  }
  return hi;
}

/** KIND 예비심사 상세(스팩합병): 합병 신주 상장일과 합병 대상 회사 개요. 화면 앞쪽은 스팩, 뒤쪽이 회사라 뒤의 값을 쓴다 */
export function parseKindMerger(html: string): KindMerger {
  const $ = cheerio.load(html), f = new Map<string, string>();
  $('dt').each((_, x) => { f.set($(x).text().replace(/\s/g, ''), $(x).next('dd').text().trim()); });
  $('th').each((_, x) => { f.set($(x).text().replace(/\s/g, ''), $(x).next('td').text().replace(/\s+/g, ' ').trim()); });
  if (!f.has('스팩합병대상법인')) throw new Error('KIND: SPAC merger page has no 스팩합병대상법인');
  const t = (k: string) => f.get(k) || undefined, n = (k: string) => { const v = Number(f.get(k)?.replace(/[^\d.]/g, '')); return f.get(k) && Number.isFinite(v) && v > 0 ? v : undefined; };
  const drop = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  return drop({ listing: day(f.get('합병신주상장') || f.get('신규상장')), industry: t('업종'), profile: drop({ ceo: t('대표이사'), phone: t('대표전화'), homepage: t('홈페이지'), address: t('본점소재지'), companyType: t('기업구분'),
    founded: day(f.get('설립일')), employees: n('종업원수'), largestHolder: t('최대주주'), largestHolderPct: n('최대주주지분율'), faceValue: n('주당액면가'), auditor: t('감사인') }) }) as KindMerger;
}
