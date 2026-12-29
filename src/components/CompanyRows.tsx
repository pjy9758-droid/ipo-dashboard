'use client';
import { Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { BID_PARTS, bidsOf } from './BidMix';
import { StackBar, share } from './StackBar';
import { MarketTag, TypeTag, hasTypeTag } from './MarketTag';
import { latestFinancials } from '@/lib/financials';
import { reviewKey } from '@/lib/review-days';
import { leadBrokers } from '@/lib/brokers';
import type { IpoRecord, Stage } from '@/lib/types';
import { offerMarketCap } from '@/lib/market-cap';
import { floatNow, manShares, type DayOneFloat } from '@/lib/float';
import { priceText, mobileKey, offerSteps, sinceApproval, spanYMD } from '@/lib/mobile-key';
import { approvalOf, currentStage } from '@/lib/stage';
import { DASH, breakName, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtMD, fmtYMD, fmtKrwBig, fmtMil, bandPosition, returnOf, valuationText, postponedText } from '@/lib/format';
import { daysBetween, openYear } from '@/lib/dates';
import { changeText, type ScheduleChange } from '@/lib/schedule-changes';
import s from './dashboard.module.css';
import x from './homeextras.module.css';

/** 회사 목록의 줄과 칸. 메인의 단계 탭과 통계의 펼친 목록이 같이 쓴다: 양식이 갈라지지 않게 여기 한 곳에서만 그린다 */
/** 공모 대기 회사의 승인 효력: 남은 날, 6개월을 넘겼으면 연장 여부 */
const approvalText = (r: IpoRecord, today: string) => {
  const a = approvalOf(r, today);
  return !a ? ' ' : a.state === 'extended' ? '효력 연장' : a.state === 'checking' ? '6개월 지남, 확인 중' : `만료 ${fmtYMD(a.until)}, D-${daysBetween(today, a.until)}`;
};

/** 기관 신청가격 분포 (참여 건수): 통계 화면과 같은 누적 막대 + 건수 설명 */
function BidCell({ r }: { r: IpoRecord }) {
  const x = bidsOf(r);
  if (!x) return <div className={`${s.col} ${s.bidCol}`}>{merging(r) ? NO_OFFER : <b>{DASH}</b>}<span> </span></div>;
  const { b, n } = x;
  return (
    <div className={`${s.col} ${s.bidCol}`} data-testid="bid-bar" title={`기관 신청가격 (참여 건수), 상단 이상 ${Math.round(((b.above + b.top) / n) * 100)}%`}>
      <StackBar percent breakAt="하단" parts={BID_PARTS.map(([k, label, tone]) => ({ label, value: b[k], tone }))} />
    </div>
  );
}

/** 확정 전 예정 공모금액: 희망공모가 × 공모주식수 ('210~252억') */
function expectedAmount(r: IpoRecord): string | undefined {
  const { priceBandLow: lo, priceBandHigh: hi, shares } = r.offer;
  if (!lo || !hi || !shares) return undefined;
  const e = (x: number) => Math.round(x * shares / 1e8).toLocaleString('ko-KR');
  return `${e(lo)}~${e(hi)}억`;
}

const SPAC_PRICE = 2000;   // 2024년 이후 상장한 스팩의 공모가는 모두 2,000원
/** 예상 시총: 희망공모가(스팩은 2,000원) × 상장예정주식수. 공모주수가 심사 때와 달라졌으면 그만큼 더하고 뺀다 */
function expectedCap(r: IpoRecord): string | undefined {
  const { priceBandLow: lo, priceBandHigh: hi } = r.offer, at = (p: number) => offerMarketCap({ ...r, offer: { ...r.offer, finalPrice: p } });
  const eok = (v?: number) => v && Math.round(v / 1e8).toLocaleString('ko-KR');
  if (lo && hi) { const a = eok(at(lo)), b = eok(at(hi)); return a && b ? `${a}~${b}억` : undefined; }
  const v = r.listingType === 'spac' ? eok(at(SPAC_PRICE)) : undefined;
  return v ? `약 ${v}억` : undefined;
}

/** 스팩합병은 공모 절차가 없다 */
const NO_OFFER = <b className={s.noOffer}>공모 없음</b>, merging = (r: IpoRecord) => r.listingType === 'spac_merger';
/** 합병 신고서의 회사 가치 (합병가액 × 회사 발행주식수) */
const mergerValue = (r: IpoRecord) => (r.merger?.value ? fmtKrwBig(r.merger.value).replace(/원$/, '') : undefined);

/** 공모 예정: 공모금액, 예상 시총과 상장예정 주식 대비 비율 (공모주수는 적지 않는다). 희망공모가가 나오기 전이면 금액 대신 자기자본을 적는다 */
function PlanCell({ r }: { r: IpoRecord }) {
  const n = r.profile?.offerShares ?? r.offer.shares, all = r.profile?.listingShares;
  if (!n) return <div className={s.col} data-testid="offer-plan"><b>{merging(r) ? '공모 없음' : DASH}</b>{merging(r) && mergerValue(r) && <span title="합병가액 × 회사 발행주식수">회사 가치 {mergerValue(r)}</span>}</div>;
  const amount = expectedAmount(r) ?? (r.listingType === 'spac' ? `약 ${Math.round(n * SPAC_PRICE / 1e8).toLocaleString('ko-KR')}억` : undefined);
  if (!amount && all) return <div className={s.col} data-testid="offer-plan"><b><small className={s.planK}>상장예정의 </small>{fmtPct(n / all, 1)}</b><span>자기자본 {r.financials?.equity != null ? fmtMil(r.financials.equity) : '미확인'}</span></div>;
  const cap = expectedCap(r);
  return (
    <div className={s.col} data-testid="offer-plan">
      {amount ? <b><small className={s.planK}>공모금액 </small>{amount}</b> : <span>공모금액 미정</span>}
      {cap && <span title="희망공모가 × 상장예정주식수">예상 시총 {tilde(cap)}</span>}
      {all && <span>상장예정의 {fmtPct(n / all, 1)}</span>}
    </div>
  );
}

/** 범위 글('27.1.11~15', '1,610~1,932억'): 좁으면 ~ 뒤에서만 줄을 바꾼다 */
function tilde(text?: string): ReactNode {
  if (!text) return undefined;
  const [from, to] = text.split('~');
  return to ? <>{from}~<wbr />{to}</> : text;
}

/** 수요예측·청약 날짜. 스팩합병은 두 절차가 없어 합병기일을 대신 적는다 */
function WhenCell({ r, kind, refund }: { r: IpoRecord; kind: 'forecast' | 'sub'; refund?: boolean }) {
  const d = r.dates, merger = r.listingType === 'spac_merger';
  const text = kind === 'forecast' ? spanYMD(d.demandForecastStart, d.demandForecastEnd) : spanYMD(d.subscriptionStart, d.subscriptionEnd);
  // 신고서에 환불일이 따로 없으면 납입일을 그 이름 그대로 적는다
  const back = !refund ? '' : d.refund ? `환불 ${fmtYMD(d.refund)}` : d.payment ? `납입 ${fmtYMD(d.payment)}` : '환불 미정';
  return <div className={`${s.col} ${s.when}`} data-testid={`when-${kind}`}><b>{tilde(text) ?? (merger ? '없음' : '미정')}</b><span>{back || (!text && merger && kind === 'sub' && r.merger?.merged ? `합병 ${fmtYMD(r.merger.merged)}` : ' ')}</span></div>;
}

const capText = (r: IpoRecord, about?: boolean) => { const v = offerMarketCap(r); return v ? `${about ? '약 ' : ''}${fmtKrwBig(v).replace(/원$/, '')}` : '미확인'; };

const amountText = (r: IpoRecord): ReactNode => (r.offer.amountKrw ? fmtKrwBig(r.offer.amountKrw).replace(/원$/, '') : tilde(expectedAmount(r)));

/** 시가총액(공모가 기준)이 먼저, 공모금액은 아래. 상장 전에는 주식 수가 예정치라 '약'을 붙인다 */
function CapFirst({ r, listed }: { r: IpoRecord; listed: boolean }) {
  if (merging(r)) return mergerValue(r) ? <><b title="합병가액 × 회사 발행주식수">{mergerValue(r)}</b><span>회사 가치</span></> : <b className={s.noOffer}>미확인</b>;
  if (listed && r.offer.finalPrice == null) return <b>{amountText(r) ?? DASH}</b>;
  return <><b title="공모가 × 상장주식수">{r.offer.finalPrice == null ? '미정' : offerMarketCap(r) ? capText(r, !listed) : '시총 미확인'}</b><span>공모금액 {amountText(r) ?? '미확인'}</span></>;
}

/** 휴대폰 목록 맨 아래 한 줄: 기관 신청가격 분포 막대와 가장 많이 몰린 구간 */
function BidPhone({ r }: { r: IpoRecord }) {
  const x = bidsOf(r);
  if (!x) return null;
  const parts = BID_PARTS.map(([k, label, tone]) => ({ label, value: x.b[k], tone })), most = parts.reduce((a, p) => (p.value > a.value ? p : a));
  return <div className={s.bidPhone} data-testid="bid-phone"><span>기관 신청가격</span><StackBar caption={false} parts={parts} /><span>{most.label} {share(most.value / x.n)}</span></div>;
}

/** 이름, 막대, 값 한 줄. at(0~1)이 없으면 견줄 것이 없어 막대를 뺀다 */
function BarLine({ id, name, at, tone, end }: { id: string; name: string; at?: number; tone?: 'gray' | 'over' | 'ok'; end?: string }) {
  return <div className={s.bidPhone} data-testid={id}><span>{name}</span>{at != null && <><span className={s.prog} aria-hidden><i data-tone={tone} data-anim="w" style={{ width: `${Math.round(Math.min(1, at) * 100)}%` }} /></span><span>{end}</span></>}</div>;
}

/** 휴대폰 목록 맨 아래 막대: 심사 중은 보통 기간과 견준 날수, 승인 뒤는 승인 효력, 공모 중은 일정, 수요예측이 끝나면 기관 신청가격 */
function PhoneBar({ r, vt, today, usual }: { r: IpoRecord; vt: string; today: string; usual?: number }) {
  if (vt === 'review') {
    if (!r.dates.preReviewFiled) return null;
    const n = daysBetween(r.dates.preReviewFiled, today);
    return <BarLine id="review-bar" name={`심사 ${n}일째`} {...(usual ? { at: n / usual, tone: n > usual ? 'over' as const : 'gray' as const, end: `보통 ${usual}일` } : {})} />;
  }
  if (vt === 'result' || vt === 'waiting') {
    const a = approvalOf(r, today), d = r.dates.reviewResult;
    return a && d && currentStage(r, today) === 'approved' ? <BarLine id="approval-bar" name="승인 효력" at={daysBetween(d, today) / daysBetween(d, a.until)} tone="ok" end={approvalText(r, today)} /> : null;
  }
  const steps = vt === 'now' ? offerSteps(r, today) : undefined;
  return <>{steps && <div className={s.stepBar} data-testid="step-bar">{steps.map(x => <span key={x.label} data-state={x.state}><b>{x.label}</b>{x.when}</span>)}</div>}<BidPhone r={r} /></>;
}

/** 휴대폰 공모 진행 줄: 시총. 공모가가 정해지기 전에는 예상 시총 */
/** 휴대폰, 분기 성적에서 연 목록: 그 상자의 세 항목(공모가 위치, 첫날 수익률, 경쟁률)이 모두 보이는 한 가지 모양 */
function DealKey({ r }: { r: IpoRecord }) {
  const ret = (label: string, v: number | undefined) => <><small>{label}</small> <b className={v == null || v === 0 ? '' : v > 0 ? s.keyUp : s.keyDown}>{fmtSignedPct(v)}</b></>;
  return (
    <div className={`${s.mKey} ${s.dealKey}`} data-testid="m-key">
      <p>{ret('첫날', returnOf(r, r.prices.firstDayClose))} {ret('현재', returnOf(r, r.prices.latest ?? r.prices.firstDayClose))}</p>
      <span>{r.offer.finalPrice != null ? priceText(r) : '공모가 미확인'}</span>
      <span>기관 {fmtComp(r.results.institutionalCompetition)}, 일반 {fmtComp(r.results.retailCompetition)}</span>
    </div>);
}

function PhoneCap({ r }: { r: IpoRecord }) {
  if (r.listingType === 'spac_merger') return null;
  const cap = r.offer.finalPrice != null ? `시총 ${capText(r, true)}` : expectedCap(r) ? `예상 시총 ${expectedCap(r)}` : undefined;
  return cap ? <span data-testid="m-cap">{cap}</span> : null;
}

/** 시가총액 칸이 숨는 좁은 화면에서 공모가 아래에 보이는 시총 */
function CapLine({ r, listed }: { r: IpoRecord; listed: boolean }) {
  if (r.offer.finalPrice == null) return null;
  return <span className={s.capNarrow} data-testid="cap-narrow" title="공모가 × 상장주식수">시총 {capText(r, !listed)}</span>;
}

/** 상장일에 바로 팔 수 있는 주식의 비율 (상장예정주식 대비, 기관 확약분 제외). 신고서 표를 읽지 못한 회사는 미확인 */
function FloatCell({ r, f, today }: { r: IpoRecord; f?: DayOneFloat; today: string }) {
  const listed = !!r.dates.listing && r.dates.listing <= today;
  if (r.listingType !== 'general') return <div className={s.col} data-testid="float" title="일반 상장만 집계">{merging(r) ? <b className={s.noOffer}>미집계</b> : <b>{DASH}</b>}<span>{'\u00a0'}</span></div>;
  return <div className={s.col} data-testid="float" title={`상장예정주식 가운데 상장 첫날 바로 팔 수 있는 주식${f ? ` ${f.n.toLocaleString('ko-KR')}주` : ''}${f && listed ? '. 현재는 신고서의 보호예수 해제 일정대로 풀렸다고 본 비율' : ''}`}><b>{f ? fmtPct(f.pct, 1) : '미확인'}</b><span>{f ? (listed ? `현재 ${fmtPct(floatNow(f, today), 1)}` : f.before ? '확약 반영 전' : manShares(f.n)) : '\u00a0'}</span></div>;
}

/** 공모가 산정 방법과 배수, 할인율 (증권신고서 요약표) */
function ValCell({ r }: { r: IpoRecord }) {
  const v = valuationText(r.offer.valuation, r.offer.finalPrice, r.offer);
  if (!v) return <div className={`${s.col} ${s.valCol}`}>{merging(r) ? NO_OFFER : <b>{DASH}</b>}<span> </span></div>;
  return <div className={`${s.col} ${s.valCol}`} data-testid="valuation" title={v.title}><b>{v.main}</b><span>{v.sub}</span></div>;
}

/** 공모가 대비 현재 등락률, 아래에 첫날 종가 기준 */
function ReturnCell({ r, today }: { r: IpoRecord; today?: string }) {
  const now = returnOf(r, r.prices.latest ?? r.prices.firstDayClose);
  const first = returnOf(r, r.prices.firstDayClose);
  const tone = (x?: number) => (x == null ? undefined : x > 0 ? s.up : x < 0 ? s.down : undefined);
  // 상장 당일 가격이 아직 없으면 언제 나오는지 적는다
  if (now == null && today && r.dates.listing === today) return (
    <div className={`${s.col} ${s.retCol}`} data-testid="return"><span className={s.wait}>장 마감 후 반영</span></div>
  );
  return (
    <div className={`${s.col} ${s.retCol}`} data-testid="return">
      <b className={tone(now)}>{fmtSignedPct(now)}</b>
      <span>{first != null ? `${r.prices.liveAt ? `장중 ${r.prices.liveAt}` : '첫날'} ${fmtSignedPct(first)}` : ' '}</span>
    </div>
  );
}

/** 최근 7일 안에 수집에서 일정이 옮겨진 회사 표시 (마우스를 올리면 무엇이 바뀌었는지) */
export function ChangedTag({ list }: { list?: ScheduleChange[] }) {
  if (!list?.length) return null;
  return <em className={s.changed} data-testid="sched-changed" title={`최근 일정 변경: ${list.map(changeText).join(', ')}`}>일정 변경</em>;
}

export interface RowsProps { list: IpoRecord[]; /** 앞에서 몇 곳이 올해인지. 그 뒤는 작년 회사로 구분 줄 아래에 잇는다 */ curN?: number; /** 승인과 미승인·철회를 나누는 구분 줄: 묶음이 시작하는 자리와 전체 건수 */ groups?: { at: number; label: string; total: number }[]; pastLabel?: string; limit: number; tab: string; vt: string; today: string; priceDay: string;
  themes?: Record<string, string[]>; changes?: Record<string, ScheduleChange[]>; floats?: Record<string, DayOneFloat>; usualReview?: Record<string, number>; /** 메인의 분기 성적에서 연 목록 */ deal?: boolean }
export function CompanyRows({ list, curN = list.length, groups = [], pastLabel = '', limit, tab, vt, today, priceDay, themes = {}, changes = {}, floats = {}, usualReview = {}, deal }: RowsProps) {
  const rv = vt === 'review' || vt === 'result' || vt === 'waiting';
  const fl = tab === 'filed';   // 신고서 제출: 경쟁률·신청가격·확정가는 아직 있을 수 없어 공모 예정과 두 일정을 보인다
  const pl = rv || fl;
  const hd = rv;   // 신고서를 내기 전 단계(공모 대기까지): 트랙을 아직 알 수 없어 트랙 칸이 없다
  const df = tab === 'demand_forecast';   // 수요예측: 일반경쟁률은 청약 뒤에, 신청가격은 끝난 뒤에나 나오니 희망공모가와 두 일정을 보인다
  const sb = tab === 'subscription';
  const ls = ['demand_forecast', 'subscription'].includes(tab);   // 상장예정일을 보이는 단계
  const cf = tab === 'listed' || ['subscription', 'listing_scheduled'].includes(tab);   // 공모가가 정해진 뒤의 탭: 시가총액이 먼저, 공모금액은 그 아래
  const ff = !rv;   // 신고서를 낸 뒤의 모든 탭: 첫날 유통물량
  const pastN = list.length - curN;
  return (<>
      <div data-testid="list-head" data-empty={list.length ? undefined : ""} className={`${s.listhead} ${pl ? s.rvList : ''} ${hd ? s.hdList : ''} ${fl ? s.flList : ''} ${df || sb ? s.dtList : ''} ${df ? s.dfList : ''} ${sb ? s.sbList : ''} ${ff ? s.ffList : ''}`}><span /><span>회사</span>{!hd && <span className={s.trackCol}>트랙</span>}<span className={`${s.r} ${s.finCol}`}>매출·순이익</span>{!fl && <span className={pl ? s.indCol : `${s.r} ${s.wide}`}>{pl ? '업종' : cf ? <>시가총액<small className={s.basis}>공모가 기준</small></> : '공모금액'}</span>}<span className={hd ? s.prodCol : s.r}>{hd ? '주요 제품' : pl ? '공모 예정' : '기관경쟁률'}</span>{!pl && !df && <span className={`${s.r} ${s.retailCol}`}>일반경쟁률</span>}{!pl && !df && <span className={`${s.r} ${s.bidCol}`}>기관 신청가격</span>}{!rv && <span className={`${s.r} ${s.valCol}`}>밸류에이션</span>}{!pl && <span className={`${s.r} ${s.priceCol}`}>확정공모가</span>}<span className={`${s.r} ${rv ? '' : vt === 'now' ? (fl || df ? '' : s.wide) : s.retCol}`}>{vt === 'waiting' ? '승인, 효력 만료' : vt === 'now' ? '희망공모가' : rv ? '청구일' : <>공모가 대비{priceDay && <small className={s.basis}>{fmtYMD(priceDay)} 종가<br />최대 1거래일 지연</small>}</>}</span>{(fl || df) && <><span className={s.r}>수요예측일</span><span className={s.r}>청약일</span></>}{sb && <span className={s.r}>청약일</span>}{ls && <span className={s.r}>상장예정일</span>}{ff && <span className={s.r}>첫날<br />유통물량</span>}<span className={s.c} data-align="center">단계</span></div>
      {list.length === 0 && <p className={s.empty}>해당 회사 없음</p>}
      {pastN > 0 && curN === 0 && <p className={s.yearNone} data-testid="year-none">{today.slice(0, 4)}년에 상장한 회사 아직 없음</p>}
      <ul className={`${s.list} ${pl ? s.rvList : ''} ${hd ? s.hdList : ''} ${fl ? s.flList : ''} ${df || sb ? s.dtList : ''} ${df ? s.dfList : ''} ${sb ? s.sbList : ''} ${ff ? s.ffList : ''}`} data-testid="company-list">
        {list.slice(0, limit).map((r, i) => {
          // 심사 결과 탭의 배지는 지금 단계가 아니라 심사 결과를 보인다. 그 뒤에 달라진 것은 배지 아래에
          const now = currentStage(r, today), rs = vt === 'result', st: Stage = rs ? r.reviewOutcome ?? now : now, since = rs ? sinceApproval(r, today) : undefined;
          const band = r.offer.priceBandLow != null && r.offer.priceBandHigh != null ? `밴드 ${r.offer.priceBandLow.toLocaleString('ko-KR')}~${r.offer.priceBandHigh.toLocaleString('ko-KR')}` : '';
          // 심사 결과: 승인 초록, 미승인 빨강, 철회 회색
          const tone = st === 'listed' || st === 'listing_scheduled' || st === 'approved' ? 'green' : st === 'rejected' ? 'red'
            : st === 'subscription' || st === 'demand_forecast' ? 'accent' : 'gray';
          const pill = { green: s.pGreen, red: s.pRed, accent: s.pAccent, gray: s.pGray }[tone];
          const fin = latestFinancials(r);
          const when = st === 'listing_scheduled' && !r.dates.listing && r.merger?.merged ? ` 합병 ${fmtMD(r.merger.merged)}` : st === 'listing_scheduled' && r.dates.listing ? ` ${fmtMD(r.dates.listing)}, D-${daysBetween(today, r.dates.listing)}` : st === 'listed' || st === 'listing_scheduled' ? ` ${fmtMD(r.dates.listing)}`
            : (st === 'approved' || st === 'rejected' || st === 'withdrawn') && r.dates.reviewResult ? ` ${fmtMD(r.dates.reviewResult)}` : '';
          const g = groups.findLast(x => x.at <= i);
          return (
            <Fragment key={r.id}>
            {g?.at === i && <li className={s.yearDivider} data-testid="outcome-divider">{g.label} {g.total}곳</li>}
            {pastN > 0 && i === curN && <li className={s.yearDivider} data-testid="year-divider">{openYear(today)}년 {pastLabel} {pastN}곳</li>}
            <li data-testid="company-row">
              <Link href={`/company/${r.id}/`} className={s.row}>
                <span className={s.rank}>{i < curN ? i - (g?.at ?? 0) + 1 : i - curN + 1}</span>
                <div className={s.nm}><b title={r.name}>{breakName(r.name).map((t, j) => <Fragment key={j}>{j > 0 && <wbr />}{t}</Fragment>)}</b><span className={s.whoLine}><span className={s.who} data-testid="who" data-many={leadBrokers(r).length > 2 ? '' : undefined}><MarketTag market={r.market} /> {leadBrokers(r).join(', ')}</span>{trackLabel(r) && <span className={`${s.trackInline} ${hasTypeTag(r) ? s.trackTag : ''} ${hd ? s.trackShown : ''}`} data-testid="track-inline">{hasTypeTag(r) ? <TypeTag r={r} /> : trackLabel(r)}</span>}</span>{vt === 'now' && r.results.retailCompetition != null && <span className={s.listedPhone} data-testid="retail-phone">일반경쟁률 {fmtComp(r.results.retailCompetition)}</span>}{vt === 'listed' && r.dates.listing && <span className={s.listedPhone} data-testid="listed-phone">상장 {fmtYMD(r.dates.listing)}</span>}</div>
                {!hd && <div className={`${s.col} ${s.trackCol}`} data-testid="track" title={trackLabel(r) ? undefined : r.dates.registrationFiled ? '증권신고서에서 트랙을 확인하지 못함' : '트랙은 증권신고서를 내면 확인'}><em>{hasTypeTag(r) ? <TypeTag r={r} /> : trackLabel(r) ?? (r.dates.registrationFiled ? DASH : <small className={s.trackWait}>미확인</small>)}</em></div>}
                <div className={`${s.col} ${s.finCol}`} data-testid="fin"><b className={!fin && merging(r) ? s.noOffer : undefined}>{fin?.year ? <small className={s.fy}>{String(fin.year).slice(2)}년 </small> : null}{!fin && merging(r) ? '미확인' : fmtMil(fin?.revenue)}</b>
                  <span className={fin?.netIncome != null && fin.netIncome < 0 ? s.neg : undefined}>{fin?.netIncome != null ? `순이익 ${fmtMil(fin.netIncome)}` : ' '}</span>{hd && r.financials?.equity != null && r.listingType !== 'spac' && <span>자기자본 {fmtMil(r.financials.equity)}</span>}</div>
                {pl ? <>
                  {!fl && <div className={`${s.col} ${s.indCol}`} data-testid="industry"><b className={s.clip} title={r.financials?.industry}>{r.financials?.industry ?? DASH}</b>{themes[r.id]?.length ? <span className={s.themes} data-testid="themes">{themes[r.id].join(', ')}</span> : <span> </span>}</div>}
                  {hd ? <div className={`${s.col} ${s.prodCol}`}><p className={s.prod} data-testid="products">{(r.listingType === 'spac' ? '기업 인수합병' : r.profile?.mainProducts?.trim()) || <small className={s.trackWait}>미확인</small>}</p></div> : <PlanCell r={r} />}
                  {fl && <ValCell r={r} />}
                </> : <>
                  <div className={`${s.col} ${s.wide} ${s.when}`} data-testid="amount">{cf ? <CapFirst r={r} listed={tab === 'listed'} /> : <b>{amountText(r) ?? DASH}</b>}</div>
                  <div className={s.col}>{merging(r) ? NO_OFFER : <b>{fmtComp(r.results.institutionalCompetition)}</b>}
                  <span>{r.results.lockupRatio != null ? `확약 ${fmtPct(r.results.lockupRatio, 2)}` : r.dates.demandForecastStart ? `${fmtMD(r.dates.demandForecastStart)} 시작` : ' '}</span></div>
                  {!df && <div className={`${s.col} ${s.retailCol}`} data-testid="retail">{merging(r) ? NO_OFFER : <b>{fmtComp(r.results.retailCompetition)}</b>}
                  <span>{r.dates.subscriptionStart && !r.results.retailCompetition ? `${fmtMD(r.dates.subscriptionStart)} 청약` : ' '}</span></div>}
                  {!df && <BidCell r={r} />}
                  <ValCell r={r} />
                </>}
                {!pl && <div className={`${s.col} ${s.priceCol}`} data-testid="final-price">{merging(r) ? (r.merger?.coPrice ? <><b>{fmtWon(r.merger.coPrice)}</b><span>합병가액</span></> : NO_OFFER) : <><b>{r.offer.finalPrice != null ? fmtWon(r.offer.finalPrice) : df ? '미정' : DASH}</b>{!(df && r.offer.finalPrice == null) && <span>{bandPosition(r) ?? (r.offer.finalPrice == null && r.dates.demandForecastStart && r.dates.demandForecastStart >= today ? '수요예측 후 확정' : vt === 'now' ? ' ' : band || ' ')}</span>}{cf && <CapLine r={r} listed={tab === 'listed'} />}</>}</div>}
                {vt === 'waiting'
                  ? <div className={s.col} data-testid="approved-at"><b>승인 {fmtYMD(r.dates.reviewResult)}</b>
                      <span>{approvalText(r, today)}</span></div>
                  : (vt === 'review' || vt === 'result')
                  ? <div className={s.col} data-testid="filed"><b>{fmtYMD(r.dates.preReviewFiled)}</b>
                      <span>{!r.dates.preReviewFiled ? ' ' : r.dates.reviewResult ? `결과까지 ${daysBetween(r.dates.preReviewFiled, r.dates.reviewResult)}일` : `청구 후 ${daysBetween(r.dates.preReviewFiled, today)}일`}</span>{now === 'approved' && approvalOf(r, today) && <span data-testid="expiry">{approvalText(r, today)}</span>}</div>
                  : vt === 'now'
                  ? <div className={`${s.col} ${fl || df ? '' : s.wide}`} data-testid="band">{r.offer.priceBandLow != null && r.offer.priceBandHigh != null
                      ? <><b>{fmtWon(r.offer.priceBandLow)}</b><span>~{fmtWon(r.offer.priceBandHigh)}</span></> : r.listingType === 'spac' && r.offer.priceBandLow != null ? <><b>{fmtWon(r.offer.priceBandLow)}</b><span> </span></> : merging(r) ? NO_OFFER : <><b>{DASH}</b><span> </span></>}</div>
                  : <ReturnCell r={r} today={today} />}
                {(fl || df) && <><WhenCell r={r} kind="forecast" /><WhenCell r={r} kind="sub" /></>}
                {sb && <WhenCell r={r} kind="sub" refund />}
                {ls && <div className={`${s.col} ${s.when}`} data-testid="when-listing"><b>{r.dates.listing ? fmtYMD(r.dates.listing) : '미정'}</b><span>{r.dates.listing ? `D-${daysBetween(today, r.dates.listing)}` : '\u00a0'}</span></div>}
                {ff && <FloatCell r={r} f={floats[r.id]} today={today} />}
                {deal ? <DealKey r={r} /> : (() => { const k = mobileKey(r, vt, today); return (
                  <div className={s.mKey} data-testid="m-key" data-tone={k.tone}>{k.label ? <p><small>{k.label}</small> <b>{k.main}</b></p> : <b>{k.main}</b>}{k.sub && <span>{k.sub}{tab === 'listed' && r.offer.finalPrice != null && !bandPosition(r) && <span data-testid="m-cap">, 시총 {capText(r)}</span>}</span>}{k.more && <span>{k.more}</span>}{vt === 'now' && <PhoneCap r={r} />}{ff && vt !== 'now' && r.listingType === 'general' && <span>{tab === 'listed' && bandPosition(r) && <span data-testid="m-cap">시총 {capText(r)}, </span>}<span data-testid="m-float">첫날 유통 {floats[r.id] ? fmtPct(floats[r.id].pct, 1) : '미확인'}</span></span>}</div>); })()}
                <span className={`${s.pill} ${pill}`} data-testid="stage" data-tone={tone}>
                  {rs && r.dates.reviewResult ? `${st === 'approved' ? '승인' : STAGE_LABEL[st]}${when}` : STAGE_LABEL[st]}{!rs && <ChangedTag list={changes[r.id]} />}{!rs && r.postponed && <em className={s.postponed} data-testid="postponed" title={`정정신고서로 일정 연기: ${postponedText(r)}`}>일정 연기</em>}{vt === 'waiting' && r.dates.preReviewFiled && r.dates.reviewResult
                    ? <small data-testid="review-days" title="예비심사 청구일부터 승인까지">청구 {daysBetween(r.dates.preReviewFiled, r.dates.reviewResult)}일 만에</small>
                    : !(rs && r.dates.reviewResult) && when && <small>{when.trim()}</small>}{since && <small className={s.since}>{since.label}{since.date && ` ${fmtMD(since.date)}`}</small>}</span>
                <PhoneBar r={r} vt={vt} today={today} usual={usualReview[reviewKey(r)]} />
              </Link>
            </li>
            </Fragment>
          );
        })}
      </ul>
  </>);
}
