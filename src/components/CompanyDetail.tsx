import type { SplitFile } from '@/lib/offer-split';
import { offeredShares } from '@/lib/clean';
import { Fragment, type ReactNode } from 'react';
import { BidMix } from './BidMix';
import { MetaLine } from './MetaLine';
import Link from 'next/link';
import { indexReturn, INDEX_LABEL, type IndexData } from '@/lib/benchmark';
import type { AiBrief } from '@/lib/ai-brief';
import type { AiPeers } from '@/lib/ai-peers';
import type { IpoRecord, Stage, AllotmentGroup, NewsItem, Disclosure } from '@/lib/types';
import { addMonths, toKstDate } from '@/lib/dates';
import { longReturn, type LongPrices } from '@/lib/yearly';
import { currentStage } from '@/lib/stage';
import { breakName, DASH, MARKET_LABEL, TYPE_LABEL, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtKrwBig, fmtMil, bandPosition, returnOf, offerBase, postponedText, valuationText, reasonWithoutName, fmtYMD, fmtMD } from '@/lib/format';
import { SiteNav } from './SiteNav';
import { classifyDisclosure } from '@/lib/disclosures';
import { withdrawWhy } from '@/lib/withdrawal';
import { pending, type Step } from '@/lib/pending';
import s from './company.module.css';
import { financialSummary, type AnnualFin, type Restated } from '@/lib/financials';
import { nowMultiples, type NowFin } from '@/lib/now-multiples';
import { gradeLines, gradeText, type TechGrade } from '@/lib/tech-grade';
import { MarketTag } from './MarketTag';
import { FitLine } from './FitLine';
import { HistoryBox } from './HistoryBox';
import { IssuesBox } from './IssuesBox';
import type { ListingIssues } from '@/lib/listing-issues';
import type { BizEntry } from '@/lib/business';
import { BusinessMore } from './BusinessMore';
import { FloatBox } from './FloatBox';
import { XlsxButton } from './XlsxButton';
import { currentMarketCap, offerMarketCap } from '@/lib/market-cap';
import { companySummary } from '@/lib/company-summary';
import type { FloatEntry } from '@/lib/float';
import { companySheets } from '@/lib/page-sheets';

const signCls = (x?: number) => (x != null && x < 0 ? s.down : undefined);
const shares = (x?: number) => (x != null ? `${x.toLocaleString('ko-KR')}주` : DASH);
const rng = (a: number, b: number, f: (x: number) => string) => (a === b ? f(a) : `${f(a)}~${f(b)}`);
const group = (g?: AllotmentGroup) => (g ? `${rng(g.shares[0], g.shares[1], x => x.toLocaleString('ko-KR'))}주 (${rng(g.pct[0], g.pct[1], String)}%)` : DASH);

const LATER = [['month1', '1개월 후'], ['month3', '3개월 후'], ['month6', '6개월 후'], ['year1', '1년 후']] as const;

/** 주가 한 줄: 가격과 공모가 대비 등락률 */
function PriceRow({ id, label, price, offer, none = DASH }: { id: string; label: string; price?: number; offer?: number; none?: ReactNode }) {
  const ret = offer && price != null ? price / offer - 1 : null;
  return (
    <>
      <dt>{label}</dt>
      <dd data-testid={id}>{price != null ? fmtWon(price) : none}{ret != null && <span className={ret >= 0 ? s.up : s.down}> {fmtSignedPct(ret)}</span>}</dd>
    </>
  );
}

/** 스팩합병 회사의 개요(DART 기업개황)와 최근 사업보고서 실적. 아는 값만 */
function MergerCompany({ r }: { r: IpoRecord }) {
  const i = r.merger?.info, f = r.merger?.fin, p = r.profile;
  const info: [string, string | undefined][] = [['업종', r.financials?.industry ?? i?.industry], ['대표이사', i?.ceo ?? p?.ceo], ['주요 제품', i?.products ?? p?.mainProducts], ['최대주주', p?.largestHolder ? `${p.largestHolder}${p.largestHolderPct != null ? ` ${p.largestHolderPct}%` : ''} (심사 청구 때)` : undefined], ['종목코드', r.stockCode], ['소재지', i?.address ?? p?.address], ['홈페이지', i?.homepage ?? p?.homepage], ['전화', i?.phone ?? p?.phone]];
  const fin: [string, number | undefined][] = [['매출액', f?.revenue], ['영업이익', f?.operatingIncome], ['순이익', f?.netIncome]];
  const known = info.filter(([, v]) => v), nums = fin.filter(([, v]) => v != null);
  return (
    <>
      {known.length > 0 && <section><h2>회사 정보</h2><dl className={s.dl} data-testid="profile">{known.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl></section>}
      {nums.length > 0 && <section><h2>재무 요약 ({f!.year}년) <small className={s.unit}>사업보고서, 연결 없으면 별도</small></h2>
        <dl className={s.dl} data-testid="financials">{nums.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd className={signCls(v)}>{fmtMil(v)}</dd></Fragment>)}</dl></section>}
    </>
  );
}

/** 스팩합병: 공모 대신 합병으로 상장하므로 합병 조건을 보인다. 아는 값만 */
function MergerBox({ r }: { r: IpoRecord }) {
  const m = r.merger, gone = m ? m.keep === 'co' : /소멸/.test(r.preReview?.type ?? '');
  const rows: [string, string | undefined][] = [
    ['합병 방식', gone ? '스팩 소멸합병 (스팩이 사라지고 회사가 남음)' : '스팩 존속합병 (회사가 스팩에 합쳐지고 스팩이 남음)'],
    ['합병 상대', m?.spac], ['회사 1주 가액', m?.coPrice ? fmtWon(m.coPrice) : undefined], ['스팩 1주 가액', m?.spacPrice ? fmtWon(m.spacPrice) : undefined],
    ['합병비율', m?.ratio ? (gone ? `스팩 1주에 회사 ${m.ratio}주` : `회사 1주에 스팩 ${m.ratio}주`) : undefined],
    ['합병 신주', m?.newShares ? shares(m.newShares) : undefined], ['외부평가', m?.auditor], ['이사회 결의', m?.board ? dot(m.board) : undefined],
    ['상장주선인', r.offer.underwriters.join(', ') || undefined],
  ];
  return (
    <section>
      <h2>합병 조건</h2>
      <dl className={s.dl} data-testid="merger">{rows.filter(([, v]) => v).map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
    </section>
  );
}

const dot = fmtYMD;
const range = (a?: string, b?: string) => (a ? (b && b !== a ? `${dot(a)} – ${a.slice(0, 4) === b.slice(0, 4) ? fmtMD(b) : dot(b)}` : dot(a)) : DASH);
const ORDER: Stage[] = ['pre_review', 'approved', 'filed', 'demand_forecast', 'subscription', 'listing_scheduled', 'listed'];

export function CompanyDetail({ record: r, biz, today, asOf = today, news = [], disclosures = [], index, long, brief, peers, similarRecords = [], nowFin = {}, grade, trackWhy, history = [], float, issues, sold, annual, restated }: { annual?: AnnualFin; restated?: Restated; sold?: SplitFile[string]; asOf?: string; biz?: BizEntry; issues?: ListingIssues[string]; float?: FloatEntry; history?: [string, string][]; grade?: TechGrade; trackWhy?: { by: string; q: string }; nowFin?: Record<string, NowFin>; record: IpoRecord; today: string; news?: NewsItem[]; disclosures?: Disclosure[]; index?: IndexData; long?: LongPrices; brief?: AiBrief; peers?: AiPeers; similarRecords?: IpoRecord[] }) {
  const cap = offerMarketCap(r, float?.total), capNow = currentMarketCap(r, long);
  const idxRet = indexReturn(r, index), fin = financialSummary(r, annual);
  const curRet = returnOf(r, r.prices.latest);
  const st = currentStage(r, today);
  const ret = returnOf(r, r.prices.firstDayClose) ?? null;
  const isMerger = r.listingType === 'spac_merger', m = r.merger;
  // 스팩합병은 수요예측·청약이 없어 주주총회와 합병기일로 지금 단계를 정한다
  const merging = !isMerger || (st !== 'filed' && st !== 'listing_scheduled') ? undefined
    : m?.merged && m.merged < today ? { stage: 'listed' as Stage, pill: '합병 완료, 상장 대기' }
    : m?.meeting === today ? { stage: 'demand_forecast' as Stage, pill: '주주총회' }
    : m?.meeting && m.meeting < today && m.merged ? { stage: 'subscription' as Stage, pill: '합병 예정' } : undefined;
  const cur = merging?.stage ?? (st === 'listing_scheduled' ? 'listed' : st), pay = r.dates.payment;
  const all: { label: string; when: string; done: boolean; stage: Stage }[] = [
    { stage: 'pre_review', label: '예비심사 청구', when: dot(r.dates.preReviewFiled), done: !!r.dates.preReviewFiled },
    { stage: 'approved', label: r.reviewOutcome === 'rejected' ? '심사 미승인' : r.reviewOutcome === 'withdrawn' ? '철회' : '심사 결과',
      when: dot(r.dates.reviewResult), done: !!r.reviewOutcome },
    { stage: 'filed', label: '증권신고서 제출', when: dot(r.dates.registrationFiled), done: !!r.dates.registrationFiled },
    ...(isMerger ? [
      { stage: 'demand_forecast' as Stage, label: '주주총회', when: dot(m?.meeting), done: !!m?.meeting && m.meeting < today },
      { stage: 'subscription' as Stage, label: '합병기일', when: dot(m?.merged), done: !!m?.merged && m.merged < today }] : [
    { stage: 'demand_forecast' as Stage, label: '수요예측', when: range(r.dates.demandForecastStart, r.dates.demandForecastEnd),
      done: !!r.dates.demandForecastEnd && r.dates.demandForecastEnd < today },
    { stage: 'subscription' as Stage, label: '청약', when: range(r.dates.subscriptionStart, r.dates.subscriptionEnd),
      done: !!r.dates.subscriptionEnd && r.dates.subscriptionEnd < today },
    // 배정 공고·납입·환불은 거의 같은 날이라 그날 하는 일만 한 칸에 적는다. 날짜를 모르면 칸을 두지 않는다
    ...(pay ? [{ stage: 'listing_scheduled' as Stage, label: [r.dates.allotmentNotice === pay && '배정', '납입', r.dates.refund === pay && '환불'].filter(Boolean).join('·'), when: dot(pay), done: pay <= today }] : [])]),
    { stage: 'listed', label: '상장', when: isMerger && st === 'listing_scheduled' && !r.dates.listing ? '날짜 미정' : dot(r.dates.listing), done: !!r.dates.listing && r.dates.listing <= today },
  ];
  const steps = isMerger ? all.filter(x => x.when !== DASH) : all;   // 스팩합병은 아는 날짜만
  const sub = [trackLabel(r) ?? TYPE_LABEL[r.listingType], ...(grade ? [`기술평가 ${gradeText(grade)}`] : []), r.offer.underwriters.join(', ')];
  const stopped = st === 'rejected' || st === 'withdrawn';
  const p = r.profile;
  const val = valuationText(r.offer.valuation, r.offer.finalPrice, r.offer);
  // 신주·구주 비율은 신고서 때 주식수와 확정된 주식수가 같을 때만 보인다
  // 최종 투자설명서에서 읽은 주식수가 있으면 그것이 먼저 (공모 구조 화면과 같은 자료)
  const doc = sold && 'f' in sold ? sold : undefined;
  const split = doc || (r.offer.shares && r.offer.secondaryShares != null && offeredShares(r) === r.offer.shares) ? (() => {
    const total = doc ? doc.f + doc.o : r.offer.shares!, old = doc ? doc.o : r.offer.secondaryShares!, neu = total - old;
    const pc = (x: number) => `${(x / total * 100).toFixed(2)}%`;
    return [...(neu ? [`신주모집 ${neu.toLocaleString('ko-KR')}주 (${pc(neu)})`] : []), ...(old ? [`구주매출 ${old.toLocaleString('ko-KR')}주 (${pc(old)})`] : [])];
  })() : undefined;
  const soon = pending(r, today);
  /** 아직 없는 값: 언제 나오는지 (상장 전), 아니면 줄표 */
  const wait = (step: Step): ReactNode => { const t = soon(step); return t ? <span className={s.wait}>{t[0]}{t[1] && <> <span>({t[1]})</span></>}</span> : DASH; };
  const listed = !isMerger && r.dates.listing != null && r.dates.listing <= today;
  const offering = (
        <div className={s.grid} data-testid="offering">
          <section>
            <h2>공모가 산정</h2>
            <dl className={s.dl} data-testid="offer">
              <dt>희망공모가</dt><dd>{r.offer.priceBandLow != null ? `${fmtWon(r.offer.priceBandLow)} ~ ${fmtWon(r.offer.priceBandHigh)}` : wait('filing')}</dd>
              <dt>확정공모가</dt><dd>{r.offer.finalPrice != null ? fmtWon(r.offer.finalPrice) : wait('price')} {bandPosition(r) && <small>{bandPosition(r)}</small>}</dd>
              <dt>밸류에이션</dt><dd title={val?.title}>{val ? [val.main, val.sub.replace('\n', ', ')].filter(Boolean).join(' ') : wait('filing')}</dd>
              <dt>비교회사</dt><dd data-testid="filing-peers">{peers?.peers.length ? peers.peers.join(', ') : wait('filing')}</dd>
              <dt>공모주식수</dt><dd>{offeredShares(r) != null ? shares(offeredShares(r)) : wait('filing')}</dd>
              <dt>신주·구주</dt><dd>{split ? <>{split.map(x => <span key={x} className={s.line}>{x}</span>)}</> : wait('filing')}</dd>
              <dt>액면가</dt><dd>{r.offer.faceValue != null ? fmtWon(r.offer.faceValue) : wait('filing')}</dd>
            </dl>
          </section>
          <section>
            <h2>수요예측·청약</h2>
            <dl className={s.dl} data-testid="schedule">
              <dt>확약 비율</dt><dd>{r.results.lockupRatio != null ? fmtPct(r.results.lockupRatio, 2) : wait('demand')}</dd>
              <dt>기관 배정</dt><dd>{r.offer.allotment?.institution != null ? group(r.offer.allotment.institution) : wait('filing')}</dd>
              <dt>일반 배정</dt><dd>{r.offer.allotment?.retail != null ? group(r.offer.allotment.retail) : wait('filing')}</dd>
              <dt>우리사주 배정</dt><dd>{r.offer.allotment?.employee != null ? group(r.offer.allotment.employee) : wait('filing')}</dd>
              <dt>증거금률</dt><dd>{r.offer.depositRate ? `기관 ${r.offer.depositRate.institution ?? DASH}%, 일반 ${r.offer.depositRate.retail ?? DASH}%` : wait('filing')}</dd>
              <dt>배정 공고</dt><dd>{r.dates.allotmentNotice ? dot(r.dates.allotmentNotice) : wait('filing')}</dd>
              <dt>납입·환불</dt><dd>{r.dates.payment && r.dates.refund && r.dates.payment !== r.dates.refund ? `${dot(r.dates.payment)}, ${dot(r.dates.refund)}` : r.dates.payment ?? r.dates.refund ? dot(r.dates.payment ?? r.dates.refund) : wait('filing')}</dd>
            </dl>
          </section>

          <section>
            <h2>인수단</h2>
            {r.offer.syndicate?.length ? (
              <table className={s.tbl} data-testid="syndicate">
                <thead><tr><th>증권사</th><th>역할</th><th>인수 주식</th></tr></thead>
                <tbody>{r.offer.syndicate.map(x => (
                  <tr key={x.name}><td>{x.name}</td><td>{x.role ?? DASH}</td><td>{shares(x.shares)}</td></tr>
                ))}</tbody>
              </table>
            ) : <dl className={s.dl}><dt>대표주관</dt><dd>{r.offer.underwriters.join(', ') || DASH}</dd></dl>}
          </section>
        </div>
  );
  const facts = (
        <div className={s.grid} data-testid="facts">
          <section>
            <h2>상장 후 성과 <small className={s.unit}>KIND 공모가 대비 주가 기준</small></h2>
            {soon('list') && Object.values(r.prices).every(x => x == null)
              ? <dl className={s.dl}><dt>공모가 대비 주가</dt><dd>{wait('list')}</dd></dl>
              : <dl className={s.dl}>
              {r.prices.adjOfferPrice != null && <><dt>수정 공모가</dt><dd data-testid="adj-offer">{fmtWon(r.prices.adjOfferPrice)} <small>상장 뒤 분할·병합 반영, 수익률 기준</small></dd></>}
              <dt>{r.prices.liveAt ? '현재가' : '첫날 종가'}</dt><dd>{r.prices.firstDayClose != null ? fmtWon(r.prices.firstDayClose) : wait('list')}{r.prices.firstDayClose != null && r.listingType === 'transfer' && !r.offer.finalPrice && <small> 상장 뒤 분할·배당 반영</small>}{r.prices.liveAt && <small> 장중 {r.prices.liveAt} 기준</small>}</dd>
              {LATER.map(([k, label]) => (
                <PriceRow key={k} id={`price-${k}`} label={label} price={r.prices[k]} offer={offerBase(r)} none={wait('list')} />
              ))}
              {([['year2', '2년 후', 24], ['year3', '3년 후', 36]] as const).filter(([, , m]) => r.dates.listing && addMonths(r.dates.listing, m) <= today).map(([k, label]) => {
                const p = long?.byId[r.id]?.[k], lr = longReturn(r, p, long?.now[r.id]);
                return <Fragment key={k}><dt>{label}</dt><dd data-testid={`price-${k}`} title="KRX 일별 종가 (그날이 휴장이면 앞 거래일)">{p && !('missing' in p)
                  ? <>{fmtWon(p.close)}{lr != null && <span className={lr >= 0 ? s.up : s.down}> {fmtSignedPct(lr)}</span>} <small>({dot(p.date)}{lr == null && r.prices.adjOfferPrice != null ? ', 분할·병합 반영 전' : ''})</small></> : DASH}</dd></Fragment>;
              })}
              <PriceRow id="price-latest" label={r.prices.latestDate ? `현재 (${dot(r.prices.latestDate)} 기준)` : '현재'} price={r.prices.latest} offer={offerBase(r)} none={wait('list')} />
              {idxRet != null && (r.market === 'KOSPI' || r.market === 'KOSDAQ') && <><dt>같은 기간 지수</dt>
                <dd data-testid="index-return" title="상장일 종가부터 최근 거래일 종가까지 (KRX)">{`${INDEX_LABEL[r.market]} ${fmtSignedPct(idxRet)}`}{curRet != null && Number.isFinite(curRet) ? ` (지수 대비 ${curRet - idxRet >= 0 ? '+' : ''}${((curRet - idxRet) * 100).toFixed(1)}%p)` : ''}</dd></>}
            </dl>}
          </section>
          <section>
            <h2>회사 정보</h2>
            <dl className={s.dl} data-testid="profile">
              <dt>업종</dt><dd>{r.financials?.industry ?? DASH}</dd>
              {trackLabel(r) && <><dt className={trackWhy && s.noLine}>상장 트랙</dt><dd className={trackWhy && s.noLine} data-testid="track-row">{trackLabel(r)}</dd></>}
              {trackLabel(r) && trackWhy && <dd className={s.why} data-testid="track-why"><details><summary>근거</summary>{trackWhy.q}{r.links.dart && <> <a href={r.links.dart} target="_blank" rel="noopener noreferrer" title={trackWhy.by}>공시 원문</a></>}</details></dd>}
              {grade?.a && <><dt>기술평가</dt><dd data-testid="tech-grade">{gradeLines(grade).map(t => <span key={t} className={s.gradeLine}>{t}</span>)}</dd></>}
              <dt>대표이사</dt><dd>{p?.ceo ?? DASH}</dd>
              <dt>최대주주</dt><dd>{p?.largestHolder ? `${p.largestHolder}${p.largestHolderPct != null ? ` ${p.largestHolderPct}%` : ''}` : DASH}</dd>
              <dt>소속부</dt><dd>{p?.companyType ?? DASH}</dd>
              <dt>종목코드</dt><dd>{r.stockCode ?? DASH}</dd>
              <dt>소재지</dt><dd>{p?.address ?? DASH}</dd>
              <dt>홈페이지·전화</dt><dd>{[p?.homepage, p?.phone].some(Boolean) ? <MetaLine parts={[p?.homepage, p?.phone]} /> : DASH}</dd>
            </dl>
          </section>
          <section>
            <h2>재무 요약{fin.when ? ` (${fin.when})` : ''} <small className={s.unit}>{fin.note}</small></h2>
            <dl className={s.dl} data-testid="financials">{fin.rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd className={signCls(v)}>{fmtMil(v)}</dd></Fragment>)}</dl>
            {restated && <p className={`${s.note} ${s.even}`} data-testid="restated">상장 뒤 {restated.year}년 매출액 {fmtMil(restated.revenue)}, 영업이익 {fmtMil(restated.operatingIncome)}으로 정정됨 (<a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${restated.rceptNo}`} target="_blank" rel="noreferrer">{restated.report}년 사업보고서</a>, {fmtYMD(restated.filed)} 제출)</p>}
          </section>
        </div>
  );
  const more = biz && biz.list.length > 0 ? <BusinessMore {...biz} /> : null;
  return (
    <>
      <SiteNav current="company" />
      <main className={`${s.wrap} ${s.boxes}`} data-boxes="">
        <header className={s.head}>
          <span className={`${s.pill} ${stopped ? s.pRed : st === 'listed' ? s.pGreen : s.pAccent}`}>{merging?.pill ?? STAGE_LABEL[st]}</span>
          <FitLine>{r.name}</FitLine>
          {r.formerNames?.length ? <p className={s.former} data-testid="former-names">옛 이름 {r.formerNames.join(', ')}</p> : null}
          <p><MetaLine parts={[<MarketTag key="m" market={r.market} />, ...sub]} /></p>
          <XlsxButton title={r.name} asOf={asOf} note={[]} sheets={companySheets({ r, today, float, disclosures, history, similar: similarRecords.map(x => ({ r: x })), issues: issues?.list })} />
        </header>

        {r.withdrawals?.map((w, i) => { const { after, why } = withdrawWhy(w.text); return (
          <p key={w.no} className={s.postponedNote} data-testid="withdraw-note"><b>{i > 0 ? '앞선 공모 철회' : r.dates.listing ? '첫 공모 철회' : '공모 철회'} {fmtYMD(w.date)}</b> {after ? `${after}, ` : ''}{why}<a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${w.no}`} target="_blank" rel="noreferrer">철회신고서</a></p>); })}
        {r.postponed && <p className={s.postponedNote} data-testid="postponed-note"><b>일정 연기</b> 정정신고서로 공모 일정을 미룸, {postponedText(r)}</p>}
        <section className={s.timeline} data-testid="timeline" data-n={steps.length}>
          {steps.map(x => (
            <div key={x.label} className={`${x.done ? s.done : ''} ${!stopped && x.stage === cur ? s.cur : ''}`}>
              <span>{x.label}</span><b>{x.when}</b>
            </div>
          ))}
        </section>

        {isMerger ? m && <dl className={s.keyfacts} data-testid="keyfacts">
          <div><dt>합병 상대</dt><dd className={s.spacName}>{breakName(m.spac.replace('기업인수목적', '스팩')).map((t, i) => <Fragment key={i}>{i > 0 && <wbr />}{t}</Fragment>)}</dd></div>
          <div><dt>합병 때 기업가치</dt><dd title="합병가액 × 회사 발행주식수">{m.value ? fmtKrwBig(m.value) : DASH}</dd></div>
          {m.close && m.shares && <div><dt>지금 시가총액</dt><dd>{fmtKrwBig(m.close * m.shares)}</dd></div>}
          {r.prices.latest != null && <div><dt>현재가</dt><dd>{fmtWon(r.prices.latest)}{r.prices.latestDate && <small> {dot(r.prices.latestDate)} 종가</small>}</dd></div>}
        </dl> : <>
        <dl className={`${s.keyfacts} ${s.six}`} data-testid="keyfacts">
          <div><dt>확정공모가</dt><dd>{r.offer.finalPrice != null ? fmtWon(r.offer.finalPrice) : r.offer.priceBandLow != null ? <small>희망 {fmtWon(r.offer.priceBandLow)}~{fmtWon(r.offer.priceBandHigh)}</small> : wait('price')}</dd>{bandPosition(r) && <small className={s.liveAt} data-testid="band-pos">{bandPosition(r)}</small>}</div>
          <div><dt>공모금액</dt><dd>{r.offer.amountKrw != null ? fmtKrwBig(r.offer.amountKrw) : wait('price')}</dd></div>
          <div data-testid="cap"><dt>공모 시총</dt><dd>{cap ? <><small>약 </small>{fmtKrwBig(cap)}</> : r.offer.finalPrice != null ? <small>미확인</small> : wait('price')}</dd>{capNow && <small className={s.liveAt} title={`${dot(r.prices.latestDate!)} 종가 × 거래소 상장주식수`}>현재 {fmtKrwBig(capNow)}</small>}</div>
          <div><dt>기관경쟁률</dt><dd data-testid="competition">{r.results.institutionalCompetition != null ? fmtComp(r.results.institutionalCompetition) : wait('demand')}</dd></div>
          <div><dt>일반경쟁률</dt><dd>{r.results.retailCompetition != null ? fmtComp(r.results.retailCompetition) : wait('sub')}</dd></div>
          <div><dt>첫날 수익률</dt><dd data-testid="first-day-return" className={ret == null ? '' : ret >= 0 ? s.up : s.down}>{ret != null ? fmtSignedPct(ret) : wait('list')}</dd>{r.prices.liveAt && <small data-testid="live-at" className={s.liveAt}>장중 {r.prices.liveAt} 기준</small>}</div>
        </dl>
        <BidMix r={r} /></>}

        {brief ? <AiBriefBox b={brief}>{more}</AiBriefBox> : <div className={s.summary} data-testid="summary">{companySummary(r, today)}{more}</div>}
        {/* 순서: 어떤 회사 → 가격 근거 → 비교 → 물량 → 자세한 자료 → 이슈와 조치 → 연혁. 상장한 회사는 성과·회사 정보·재무를 요약 바로 아래로 (사용자 결정, 2026-12-26) */}
        {listed && facts}
        {isMerger ? <div className={s.grid}><MergerBox r={r} /><MergerCompany r={r} /></div> : offering}
        {peers && <PeersBox id={r.id} p={peers} recs={similarRecords} nowFin={nowFin} />}
        {r.listingType === 'general' && (float || r.links.dart) && <FloatBox entry={float} filing={r.links.dart} listing={r.dates.listing} today={today} />}
        {!listed && !isMerger && facts}
        {issues && issues.list.length > 0 && <IssuesBox {...issues} />}
        {history.length > 0 && <HistoryBox events={history} />}
        {news.length > 0 && (
          <section className={s.full} data-testid="company-news">
            <h2>최근 기사 <small className={s.unit}>주요 언론사, 최근 180일</small></h2>
            <ul className={s.news}>
              {news.map(n => (
                <li key={n.url}>
                  <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
                  <MetaLine parts={[n.source, fmtYMD(toKstDate(n.published))]} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {disclosures.length > 0 && (
          <section className={s.full} data-testid="disclosures">
            <h2>DART 공시 <small className={s.unit}>최근 1년, 최신 30건</small></h2>
            <ul className={`${s.news} ${s.filings}`}>
              {disclosures.map(d => (
                <li key={d.rceptNo}>
                  <span>{classifyDisclosure(d)}</span>
                  <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${d.rceptNo}`} target="_blank" rel="noopener noreferrer">{d.title}</a>
                  <span>{fmtYMD(d.date)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className={s.links}>
          <h2>원문</h2>
          {r.links.dart ? <a href={r.links.dart} target="_blank" rel="noreferrer">DART 증권신고서 ↗</a> : !isMerger && <span>DART 증권신고서 {DASH}</span>}
          {r.links.kind ? <a href={r.links.kind} target="_blank" rel="noreferrer">KIND 예비심사 상세 ↗</a> : !isMerger && <span>KIND 예비심사 상세 {DASH}</span>}
          <p className={s.note}>숫자는 DART 공시 원문과 KIND에서 자동으로 읽어 온 값. 투자 판단 전 원문 확인 필요.</p>
        </section>
      </main>
    </>
  );
}

const x1 = (v?: number) => (v == null ? undefined : `${v.toFixed(1)}배`);
/** 비슷한 IPO 딜 비교 표: 공모가 배수, 경쟁률, 수익률, 현재가 기준 배수를 칸마다 나눠 보인다. 못 구한 값은 까닭을 적는다 */
function SimilarTable({ id, p, byId, nowFin }: { id: string; p: AiPeers; byId: Map<string, IpoRecord>; nowFin: Record<string, NowFin> }) {
  const years = [...new Set(p.similar.map(x => nowFin[x.id]?.year).filter((y): y is number => !!y))].sort();
  const dates = [...new Set(p.similar.map(x => byId.get(x.id)?.prices.latestDate).filter((d): d is string => !!d))].sort();
  return (
    <div className={s.simScroll}>
      <table className={s.simTable} data-testid="similar-table">
        <caption className={s.simCap}>현재가는 {dates.length ? `${fmtYMD(dates.at(-1)!)} 종가` : '최근 종가'}, 실적은 {years.length ? `${years.join('·')}년 사업보고서` : '최근 사업보고서'}(연결, 없으면 별도) 기준. PER은 지배주주 순이익, EV/EBITDA는 (시가총액+순차입금)÷(영업이익+감가상각비)로 이 사이트가 계산한 값</caption>
        <thead>
          <tr><th colSpan={2} className={s.simTitle}><b>비슷한 IPO 딜 ({p.similar.some(x => x.filing) ? '신고서 비교회사 먼저, ' : ''}{p.similar.some(x => !x.filing) ? `AI 추천 ${dot(p.at)}` : '상장 기록이 있는 곳'})</b> <Link className={s.unit} href={`/deals/?like=${id}`}>유사 딜에서 비교</Link></th><th colSpan={2} className={s.simGrp}>청약 경쟁률</th><th colSpan={2} className={s.simGrp}>공모가 대비 수익률</th><th colSpan={3} className={s.simGrp}>현재가 기준</th></tr>
          <tr><th>회사</th><th>공모가 배수</th><th>기관</th><th>일반</th><th>첫날</th><th>현재</th><th>PSR</th><th>PER</th><th>EV/EBITDA</th></tr>
        </thead>
        <tbody>{p.similar.map(x => {
          const r = byId.get(x.id);
          if (!r) return null;
          const v = r.offer.valuation;
          const val = !v ? '평가 방법 미확인' : v.multiple != null ? `${v.model} ${v.multiple.toFixed(1)}배` : `${v.model} 배수 미확인`;
          const listed = !!r.dates.listing;
          const f = nowFin[x.id];
          const m = f ? nowMultiples(f, r.prices.latest) : undefined;
          const now = (k: 'psr' | 'per' | 'evEbitda') => !listed ? '상장 전' : !m ? '실적 미수집' : x1(m[k]) ?? m.why[k] ?? '';
          const ret = (px?: number) => { const q = returnOf(r, px); return q == null ? (listed ? '' : '상장 전') : fmtSignedPct(q); };
          return (
            <tr key={x.id} data-testid={`sim-${x.id}`}>
              <td className={s.simName}><Link href={`/company/${x.id}/`}>{x.name}</Link>
                <span className={s.unit}>{MARKET_LABEL[r.market]}{r.dates.listing ? ` ${r.dates.listing.slice(0, 4)}년 상장` : ''}</span>
                {x.filing && <em className={s.simTag} data-testid="sim-filing">신고서 비교회사</em>}
                {x.reason && <span className={s.simWhy}>{reasonWithoutName(x.reason, x.name)}</span>}</td>
              <td data-testid="sim-val" className={v?.multiple == null ? s.simNa : undefined}>{val}</td>
              <td data-testid="sim-comp">{r.results.institutionalCompetition != null ? fmtComp(r.results.institutionalCompetition) : listed ? '' : '수요예측 전'}</td>
              <td data-testid="sim-comp2" className={s.simSub}>{r.results.retailCompetition != null ? fmtComp(r.results.retailCompetition) : ''}</td>
              <td data-testid="sim-ret">{ret(r.prices.firstDayClose)}</td>
              <td data-testid="sim-ret2" className={s.simSub}>{ret(r.prices.latest)}</td>
              <td data-testid="sim-psr" className={m?.psr == null ? s.simNa : undefined}>{now('psr')}</td>
              <td data-testid="sim-per" className={m?.per == null ? s.simNa : undefined}>{now('per')}</td>
              <td data-testid="sim-ev" className={m?.evEbitda == null ? s.simNa : undefined}>{now('evEbitda')}</td>
            </tr>);
        })}</tbody>
      </table>
    </div>
  );
}

/** 유사기업: 신고서의 비교회사(원문에서 확인된 것만)와 AI가 고른 비슷한 IPO 딜 */
function PeersBox({ id, p, recs, nowFin }: { id: string; p: AiPeers; recs: IpoRecord[]; nowFin: Record<string, NowFin> }) {
  const byId = new Map(recs.map(r => [r.id, r]));
  return (
    <section className={`${s.ai} ${s.noBar}`} data-testid="ai-peers">
      <h2>비교회사 <small className={`${s.unit} ${s.aiNote}`}>
        <span>주관사가 <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${p.rcept}`} target="_blank" rel="noopener noreferrer">증권신고서</a>에 쓴 그대로</span>, <span>투자 권유 아님</span>
      </small></h2>
      {p.peers.length > 0 && <ul className={s.peerList}>{p.peers.map(n => <li key={n} data-testid="filing-peer">{n}</li>)}</ul>}
      {(p.method || p.multiple) && <p><b>평가 방법</b> {p.multiple && !p.method.includes(p.multiple) ? `${p.method.split(/[.(]/)[0].trim()} ${p.multiple}`.trim() : p.method}</p>}
      {p.criteria && <p><b>선정 기준</b> {p.criteria}</p>}
      {p.similar.length > 0 && <SimilarTable id={id} p={p} byId={byId} nowFin={nowFin} />}
    </section>
  );
}

/** Claude가 증권신고서를 읽고 만든 요약. 근거 구절이 원문에서 확인된 항목만 보인다 */
function AiBriefBox({ b, children }: { b: AiBrief; children?: React.ReactNode }) {
  const risks = b.risks.filter(x => x.ok);
  const changes = b.amendment.changed ? b.amendment.items : [];
  return (
    <section className={s.ai} data-testid="ai-brief">
      <h2>한눈 요약 <small className={`${s.unit} ${s.aiNote}`}>
        <span>AI가 <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${b.rcept}`} target="_blank" rel="noopener noreferrer">증권신고서</a>를 읽고 정리 ({dot(b.at)})</span>, <span>투자 권유 아님</span>, <span>원문 확인 필요</span>
      </small></h2>
      {b.summaryOk && <p className={s.aiLead}>{b.summary}</p>}
      {children}
      {risks.length > 0 && <div><b>주요 위험</b><ul>{risks.map(x => <li key={x.title}><b>{x.title}</b> {x.detail}</li>)}</ul></div>}
      {changes.length > 0 && <div data-testid="amend"><b>정정 변경점</b> <span className={s.unit}>{b.amendment.note}</span>
        <ul className={s.amend}>{changes.map(x => <li key={x.field}>{x.field}: <span><s>{x.before}</s></span> <span>→ <b>{x.after}</b></span></li>)}</ul></div>}
    </section>
  );
}

