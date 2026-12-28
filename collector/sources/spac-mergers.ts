import type { KindMerger, Merger } from '../../src/lib/spac-merger';
import * as cheerio from 'cheerio';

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

/** 증권신고서 주요정보가 없는 합병: 회사합병 결정(cmpMgDecsn) 한 건에서 상대, 가액, 비율, 일정을 읽는다 */
export function parseDecision(corpCode: string, x: Row): Merger | undefined {
  const how = (x.mg_mth ?? '').replace(/\s+/g, ''), spac = (x.mg_mth ?? '').match(/([가-힣A-Za-z0-9]+기업인[수주]목적(?:제?\d+호)?|[가-힣A-Za-z0-9]+스팩(?:제?\d+호)?)/)?.[1];
  if (!spac) return undefined;
  // "갑이 을을 흡수합병": 먼저 나온 쪽이 존속회사
  const co = clean(x.mgptncmp_cmpnm), keep = how.indexOf(spac) < how.indexOf(co) ? 'spac' : 'co', ratio = Number(x.mg_rt?.replace(/\s+/g, '').match(/1:([\d.]+)/)?.[1]) || undefined;
  const won = [...(x.exevl_op ?? '').matchAll(/([\d,]{3,})\s*원\s*\(액면/g)].map(m => num(m[1])!), ok = won.length === 2 && ratio && near(won[1] / won[0], ratio);
  const set = { co, spac: clean(spac), keep, corpCode, rcept: x.rcept_no, coPrice: ok ? won[keep === 'spac' ? 1 : 0] : undefined, spacPrice: ok ? won[keep === 'spac' ? 0 : 1] : undefined, ratio,
    newShares: (num(x.mgnstk_ostk_cnt) ?? 0) + (num(x.mgnstk_cstk_cnt) ?? 0) || undefined, board: day(x.bddd), meeting: day(x.mgsc_gmtsck_prd), merged: day(x.mgsc_mgdt), listing: day(x.mgsc_nstklstprd), auditor: x.exevl_intn && x.exevl_intn !== '-' ? x.exevl_intn : undefined };
  return Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined)) as unknown as Merger;
}

/** 회사합병 결정(cmpMgDecsn)에서 그 회사와의 합병 신주 상장(예정)일. 정정본이 최신 */
export function listingDay(co: string, decisions: Row[]): string | undefined {
  return decisions.filter(x => clean(x.mgptncmp_cmpnm) === co).sort((a, b) => b.rcept_no.localeCompare(a.rcept_no)).map(x => day(x.mgsc_nstklstprd)).find(Boolean);
}

/** 회사합병 결정에 적힌 상대 회사의 최근 사업연도 실적(백만원)과 합병 신주 상장예정일. 정정본이 있으면 최신 것 */
export function partnerDecision(co: string, decisions: Row[]): Pick<Merger, 'listing' | 'last'> | undefined {
  const x = decisions.filter(y => clean(y.mgptncmp_cmpnm) === co).sort((a, b) => b.rcept_no.localeCompare(a.rcept_no))[0];
  if (!x) return undefined;
  const mil = (t = '') => { const d = t.replace(/[^\d]/g, ''); return d ? Math.round(Number(d) / 1e6) * (/^\s*[(\-△▲]/.test(t) ? -1 : 1) : undefined; };
  const keep = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  const last = keep({ revenue: mil(x.rbsnfdtl_sl), netIncome: mil(x.rbsnfdtl_nic), equity: mil(x.rbsnfdtl_teqt) });
  return keep({ listing: day(x.mgsc_nstklstprd), last: Object.keys(last).length ? last : undefined });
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

/** DART 주요정보에 없어 원문을 읽고 옮긴 합병: 증권신고서 20171218000106 (피합병법인 184,500주), 일정과 신주 수는 발행실적보고서 20180309000103 과 같다 */
export const READ_BY_HAND: Merger[] = [{ co: '유니맥스정보시스템', spac: '유진에이씨피씨기업인수목적2호', keep: 'spac', corpCode: '01063884', rcept: '20171218000106', coPrice: 137150, spacPrice: 2000, ratio: 68.575, value: 184500 * 137150, newShares: 12652087,
  board: '2017-09-11', meeting: '2018-01-31', merged: '2018-03-06', listing: '2018-03-23', auditor: '지율회계법인', filed: '2017-12-18' }];
