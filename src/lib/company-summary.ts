import type { IpoRecord, ListingTrack } from './types';
import { bandPosition, fmtComp, fmtKrwBig, fmtMil, holderName, josa, MARKET_LABEL, returnOf } from './format';

const kday = (d: string) => `${+d.slice(0, 4)}년 ${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;
const kspan = (a: string, b?: string) => (!b || a === b ? `${kday(a)}` : a.slice(0, 7) === b.slice(0, 7) ? `${kday(a)}부터 ${+b.slice(8, 10)}일까지` : `${kday(a)}부터 ${kday(b).slice(a.slice(0, 4) === b.slice(0, 4) ? 6 : 0)}까지`);
const won = (x: number) => (x === 0 ? '0원' : `${fmtMil(x)}원`);
const n = (x: number) => x.toLocaleString('ko-KR');
const HOW: Record<string, string> = { spac: '스팩으로 상장한', reit: '리츠로 상장한', transfer: '이전상장한', relisting: '재상장한', spac_merger: '스팩합병으로 상장한' };
const TRACK: Partial<Record<ListingTrack, string>> = { tech: '기술특례로 상장한', growth: '성장성 추천으로 상장한', unprofitable: '이익미실현 특례로 상장한', bizmodel: '사업모델 특례로 상장한' };

/** 날짜 두어 개 말고는 아는 것이 없는 회사 페이지: 검색 결과에 내보내지 않는다 (사이트에서는 그대로 보인다) */
export function isThin(r: IpoRecord): boolean {
  const p = r.profile, o = r.offer, f = r.financials;
  return [r.dates.listing, r.dates.registrationFiled, o.finalPrice, o.priceBandLow, p?.ceo, p?.mainProducts, p?.largestHolder, f?.revenue, f?.industry, r.merger, r.results.institutionalCompetition].filter(x => x != null).length < 2;
}

/** 회사의 상장 경과를 아는 숫자만으로 풀어 쓴 문장. 모르는 값은 말하지 않는다 */
export function companySummary(r: IpoRecord, today: string): string {
  const d = r.dates, o = r.offer, m = MARKET_LABEL[r.market], out: string[] = [], listed = !!d.listing && d.listing <= today, merger = r.listingType === 'spac_merger';
  const how = HOW[r.listingType] ?? (r.track && TRACK[r.track]) ?? '상장한', who = josa(r.name, '은/는'), ind = r.financials?.industry?.replace(/ · /g, '·'), result = r.preReview?.result ?? '';
  if (listed) out.push(`${who} ${kday(d.listing!)} ${m}에 ${how} ${ind && r.listingType === 'general' ? `${ind} ` : ''}회사입니다.`);
  else {
    const asked = d.preReviewFiled ? `${kday(d.preReviewFiled)} ${m} 상장예비심사를 청구` : '', at = d.reviewResult ? `${kday(d.reviewResult)} ` : '', via = merger ? '스팩합병으로 상장하려고 ' : '';
    if (r.reviewOutcome === 'rejected') out.push(`${who} ${via}${asked ? `${asked}했으나 ` : ''}${at}미승인 결정을 받았습니다.`);
    else if (r.reviewOutcome === 'withdrawn' || r.offerWithdrawn) out.push(`${who} ${via}${asked ? `${asked}했으나 ` : ''}${/만료/.test(result) ? '승인 효력 기간 안에 상장하지 않았습니다' : /공모|상장/.test(result) || r.offerWithdrawn ? '승인 뒤 상장을 철회했습니다' : `${at}심사를 철회했습니다`}.`);
    else if (r.reviewOutcome === 'approved') out.push(`${who} ${via}${asked ? `${asked}해 ` : ''}${at}심사 승인을 받았습니다.`);
    else if (asked) out.push(`${who} ${via}${asked}해 심사를 받고 있습니다.`);
    else out.push(`${who} ${m} 상장을 준비하는 회사입니다.`);
    if (ind && !merger && r.listingType !== 'spac') out.push(`업종은 ${ind}입니다.`);
  }
  const prod = r.profile?.mainProducts?.trim(), lead = o.underwriters.map(holderName).filter(Boolean).slice(0, 3).join(', ');
  if (prod && prod.length <= 60 && r.listingType !== 'spac') out.push(`주요 제품은 ${prod}입니다.`);
  if (lead) out.push(`${merger ? '상장 주선은' : '대표주관은'} ${josa(lead, '이/가')} 맡았습니다.`);
  const band = o.priceBandLow && o.priceBandHigh ? `${n(o.priceBandLow)}~${n(o.priceBandHigh)}원` : '';
  if (!merger && o.finalPrice) {
    const pos = band ? bandPosition(r)?.replace('밴드 ', '') : undefined;
    out.push(`공모가는 ${band ? `희망 범위 ${band}에서 ` : ''}${n(o.finalPrice)}원${pos ? `(${pos})` : ''}으로 정해졌${o.amountKrw ? `고 공모금액은 ${fmtKrwBig(o.amountKrw)}입` : '습'}니다.`);
  } else if (!merger && band) out.push(`희망공모가는 ${band}입니다.`);
  if (d.subscriptionStart && (d.subscriptionEnd ?? d.subscriptionStart) >= today && r.reviewOutcome !== 'withdrawn' && !r.offerWithdrawn) out.push(`일반 청약은 ${kspan(d.subscriptionStart, d.subscriptionEnd)}입니다.`);
  const a = r.results.institutionalCompetition, b = r.results.retailCompetition;
  if (a != null || b != null) out.push(`${[a != null && `기관경쟁률은 ${fmtComp(a)}`, b != null && `일반경쟁률은 ${fmtComp(b)}`].filter(Boolean).join(', ')}이었습니다.`);
  const ret = returnOf(r, r.prices.firstDayClose);
  if (listed && r.prices.firstDayClose && ret != null && o.finalPrice && !merger) out.push(`상장 첫날 종가는 ${r.prices.adjOfferPrice != null && r.prices.adjOfferPrice !== o.finalPrice ? '' : `${n(r.prices.firstDayClose)}원으로 `}공모가${Math.abs(ret) < 0.0005 ? '와 같았습니다' : `보다 ${Math.abs(ret * 100).toFixed(1)}% ${ret > 0 ? '높았습니다' : '낮았습니다'}`}.`);
  const f = r.financials;
  if (f?.revenue != null && r.listingType !== 'spac') out.push(`심사 청구 때 낸 최근 실적은 매출 ${won(f.revenue)}${f.netIncome != null ? `, ${f.netIncome < 0 ? '순손실' : '순이익'} ${won(Math.abs(f.netIncome))}` : ''}입니다.`);
  return out.join(' ');
}
