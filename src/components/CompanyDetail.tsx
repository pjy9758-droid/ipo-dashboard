import { Fragment } from 'react';
import { MetaLine } from './MetaLine';
import Link from 'next/link';
import { indexReturn, INDEX_LABEL, type IndexData } from '@/lib/benchmark';
import type { AiBrief } from '@/lib/ai-brief';
import type { AiPeers } from '@/lib/ai-peers';
import type { IpoRecord, Stage, AllotmentGroup, NewsItem, Disclosure } from '@/lib/types';
import { addMonths, toKstDate } from '@/lib/dates';
import { longReturn, type LongPrices } from '@/lib/yearly';
import { currentStage } from '@/lib/stage';
import { DASH, MARKET_LABEL, TYPE_LABEL, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtKrwBig, fmtMil, bandPosition, returnOf, offerBase, postponedText, valuationText } from '@/lib/format';
import { SiteNav } from './SiteNav';
import s from './company.module.css';
import { MarketTag } from './MarketTag';
import { FitLine } from './FitLine';

const signCls = (x?: number) => (x != null && x < 0 ? s.down : undefined);
const shares = (x?: number) => (x != null ? `${x.toLocaleString('ko-KR')}주` : DASH);
const rng = (a: number, b: number, f: (x: number) => string) => (a === b ? f(a) : `${f(a)}~${f(b)}`);
const group = (g?: AllotmentGroup) => (g ? `${rng(g.shares[0], g.shares[1], x => x.toLocaleString('ko-KR'))}주 (${rng(g.pct[0], g.pct[1], String)}%)` : DASH);

const LATER = [['month1', '1개월 후'], ['month3', '3개월 후'], ['month6', '6개월 후'], ['year1', '1년 후']] as const;

/** 주가 한 줄: 가격과 공모가 대비 등락률 */
function PriceRow({ id, label, price, offer }: { id: string; label: string; price?: number; offer?: number }) {
  const ret = offer && price != null ? price / offer - 1 : null;
  return (
    <>
      <dt>{label}</dt>
      <dd data-testid={id}>{fmtWon(price)}{ret != null && <span className={ret >= 0 ? s.up : s.down}> {fmtSignedPct(ret)}</span>}</dd>
    </>
  );
}

const dot = (d?: string) => (d ? d.replace(/-/g, '.') : DASH);
const range = (a?: string, b?: string) => (a ? (b && b !== a ? `${dot(a)} – ${dot(b).slice(5)}` : dot(a)) : DASH);
const ORDER: Stage[] = ['pre_review', 'approved', 'filed', 'demand_forecast', 'subscription', 'listing_scheduled', 'listed'];

export function CompanyDetail({ record: r, today, news = [], disclosures = [], index, long, brief, peers, similarRecords = [] }: { record: IpoRecord; today: string; news?: NewsItem[]; disclosures?: Disclosure[]; index?: IndexData; long?: LongPrices; brief?: AiBrief; peers?: AiPeers; similarRecords?: IpoRecord[] }) {
  const idxRet = indexReturn(r, index);
  const curRet = returnOf(r, r.prices.latest);
  const st = currentStage(r, today);
  const ret = returnOf(r, r.prices.firstDayClose) ?? null;
  const steps: { label: string; when: string; done: boolean; stage: Stage }[] = [
    { stage: 'pre_review', label: '예비심사 청구', when: dot(r.dates.preReviewFiled), done: !!r.dates.preReviewFiled },
    { stage: 'approved', label: r.reviewOutcome === 'rejected' ? '심사 미승인' : r.reviewOutcome === 'withdrawn' ? '철회' : '심사 결과',
      when: dot(r.dates.reviewResult), done: !!r.reviewOutcome },
    { stage: 'filed', label: '증권신고서 제출', when: dot(r.dates.registrationFiled), done: !!r.dates.registrationFiled },
    { stage: 'demand_forecast', label: '수요예측', when: range(r.dates.demandForecastStart, r.dates.demandForecastEnd),
      done: !!r.dates.demandForecastEnd && r.dates.demandForecastEnd < today },
    { stage: 'subscription', label: '청약', when: range(r.dates.subscriptionStart, r.dates.subscriptionEnd),
      done: !!r.dates.subscriptionEnd && r.dates.subscriptionEnd < today },
    { stage: 'listed', label: '상장', when: dot(r.dates.listing), done: !!r.dates.listing && r.dates.listing <= today },
  ];
  const sub = [trackLabel(r) ?? TYPE_LABEL[r.listingType], r.offer.underwriters.join(', ')];
  const stopped = st === 'rejected' || st === 'withdrawn';
  const p = r.profile;
  const val = valuationText(r.offer.valuation, r.offer.finalPrice);
  const split = r.offer.shares && r.offer.secondaryShares != null ? (() => {
    const total = r.offer.shares!, old = r.offer.secondaryShares!, neu = total - old;
    const pc = (x: number) => `${(x / total * 100).toFixed(2)}%`;
    return [`신주모집 ${neu.toLocaleString('ko-KR')}주 (${pc(neu)})`, `구주매출 ${old.toLocaleString('ko-KR')}주 (${pc(old)})`];
  })() : undefined;
  return (
    <>
      <SiteNav current="company" />
      <main className={s.wrap}>
        <header className={s.head}>
          <span className={`${s.pill} ${stopped ? s.pRed : st === 'listed' ? s.pGreen : s.pAccent}`}>{STAGE_LABEL[st]}</span>
          <FitLine>{r.name}</FitLine>
          <p><MetaLine parts={[<MarketTag key="m" market={r.market} />, ...sub]} /></p>
        </header>

        {r.postponed && <p className={s.postponedNote} data-testid="postponed-note"><b>일정 연기</b> 정정신고서로 공모 일정을 미룸, {postponedText(r)}</p>}
        <section className={s.timeline}>
          {steps.map(x => (
            <div key={x.label} className={`${x.done ? s.done : ''} ${!stopped && ORDER.indexOf(x.stage) === ORDER.indexOf(st === 'listing_scheduled' ? 'listed' : st) ? s.cur : ''}`}>
              <span>{x.label}</span><b>{x.when}</b>
            </div>
          ))}
        </section>

        <dl className={s.keyfacts} data-testid="keyfacts">
          <div><dt>확정공모가</dt><dd>{r.offer.finalPrice != null ? fmtWon(r.offer.finalPrice) : r.offer.priceBandLow != null ? <small>희망 {fmtWon(r.offer.priceBandLow)}~{fmtWon(r.offer.priceBandHigh)}</small> : DASH}</dd></div>
          <div><dt>공모금액</dt><dd>{r.offer.amountKrw != null ? fmtKrwBig(r.offer.amountKrw) : DASH}</dd></div>
          <div><dt>기관경쟁률</dt><dd data-testid="competition">{fmtComp(r.results.institutionalCompetition)}</dd></div>
          <div><dt>일반경쟁률</dt><dd>{fmtComp(r.results.retailCompetition)}</dd></div>
          <div><dt>첫날 수익률</dt><dd data-testid="first-day-return" className={ret == null ? '' : ret >= 0 ? s.up : s.down}>{fmtSignedPct(ret)}</dd></div>
        </dl>

        {brief && <AiBriefBox b={brief} />}
        {peers && <PeersBox id={r.id} p={peers} recs={similarRecords} />}

        <div className={s.grid}>
          <section>
            <h2>공모가 산정</h2>
            <dl className={s.dl} data-testid="offer">
              <dt>희망공모가</dt><dd>{r.offer.priceBandLow != null ? `${fmtWon(r.offer.priceBandLow)} ~ ${fmtWon(r.offer.priceBandHigh)}` : DASH}</dd>
              <dt>확정공모가</dt><dd>{fmtWon(r.offer.finalPrice)} {bandPosition(r) && <small>{bandPosition(r)}</small>}</dd>
              <dt>밸류에이션</dt><dd title={val?.title}>{val ? [val.main, val.sub.replace('\n', ', ')].filter(Boolean).join(' ') : DASH}</dd>
              <dt>비교회사</dt><dd data-testid="filing-peers">{peers?.peers.length ? peers.peers.join(', ') : DASH}</dd>
              <dt>공모주식수</dt><dd>{shares(r.offer.shares)}</dd>
              <dt>신주·구주</dt><dd>{split ? <>{split.map(x => <span key={x} className={s.line}>{x}</span>)}</> : DASH}</dd>
              <dt>액면가</dt><dd>{fmtWon(r.offer.faceValue)}</dd>
            </dl>
          </section>
          <section>
            <h2>수요예측·청약</h2>
            <dl className={s.dl} data-testid="schedule">
              <dt>확약 비율</dt><dd>{fmtPct(r.results.lockupRatio, 2)}</dd>
              <dt>기관 배정</dt><dd>{group(r.offer.allotment?.institution)}</dd>
              <dt>일반 배정</dt><dd>{group(r.offer.allotment?.retail)}</dd>
              <dt>우리사주 배정</dt><dd>{group(r.offer.allotment?.employee)}</dd>
              <dt>증거금률</dt><dd>{r.offer.depositRate ? `기관 ${r.offer.depositRate.institution ?? DASH}%, 일반 ${r.offer.depositRate.retail ?? DASH}%` : DASH}</dd>
              <dt>배정 공고</dt><dd>{dot(r.dates.allotmentNotice)}</dd>
              <dt>납입·환불</dt><dd>{r.dates.payment && r.dates.refund && r.dates.payment !== r.dates.refund ? `${dot(r.dates.payment)}, ${dot(r.dates.refund)}` : dot(r.dates.payment ?? r.dates.refund)}</dd>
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
          <section>
            <h2>상장 후 성과 <small className={s.unit}>KIND 공모가 대비 주가 기준</small></h2>
            <dl className={s.dl}>
              {r.prices.adjOfferPrice != null && <><dt>수정 공모가</dt><dd data-testid="adj-offer">{fmtWon(r.prices.adjOfferPrice)} <small>상장 뒤 분할·병합 반영, 수익률 기준</small></dd></>}
              <dt>첫날 종가</dt><dd>{fmtWon(r.prices.firstDayClose)}</dd>
              {LATER.map(([k, label]) => (
                <PriceRow key={k} id={`price-${k}`} label={label} price={r.prices[k]} offer={offerBase(r)} />
              ))}
              {([['year2', '2년 후', 24], ['year3', '3년 후', 36]] as const).filter(([, , m]) => r.dates.listing && addMonths(r.dates.listing, m) <= today).map(([k, label]) => {
                const p = long?.byId[r.id]?.[k], lr = longReturn(r, p, long?.now[r.id]);
                return <Fragment key={k}><dt>{label}</dt><dd data-testid={`price-${k}`} title="KRX 일별 종가 (그날이 휴장이면 앞 거래일)">{p && !('missing' in p)
                  ? <>{fmtWon(p.close)}{lr != null && <span className={lr >= 0 ? s.up : s.down}> {fmtSignedPct(lr)}</span>} <small>({p.date})</small></> : DASH}</dd></Fragment>;
              })}
              <PriceRow id="price-latest" label={r.prices.latestDate ? `현재 (${r.prices.latestDate} 기준)` : '현재'} price={r.prices.latest} offer={offerBase(r)} />
              {idxRet != null && (r.market === 'KOSPI' || r.market === 'KOSDAQ') && <><dt>같은 기간 지수</dt>
                <dd data-testid="index-return" title="상장일 종가부터 최근 거래일 종가까지 (KRX)">{`${INDEX_LABEL[r.market]} ${fmtSignedPct(idxRet)}`}{curRet != null && Number.isFinite(curRet) ? ` (지수 대비 ${curRet - idxRet >= 0 ? '+' : ''}${((curRet - idxRet) * 100).toFixed(1)}%p)` : ''}</dd></>}
            </dl>
          </section>

          <section>
            <h2>회사 정보</h2>
            <dl className={s.dl} data-testid="profile">
              <dt>업종</dt><dd>{r.financials?.industry ?? DASH}</dd>
              <dt>대표이사</dt><dd>{p?.ceo ?? DASH}</dd>
              <dt>최대주주</dt><dd>{p?.largestHolder ? `${p.largestHolder}${p.largestHolderPct != null ? ` ${p.largestHolderPct}%` : ''}` : DASH}</dd>
              <dt>소속부</dt><dd>{p?.companyType ?? DASH}</dd>
              <dt>종목코드</dt><dd>{r.stockCode ?? DASH}</dd>
              <dt>소재지</dt><dd>{p?.address ?? DASH}</dd>
              <dt>홈페이지·전화</dt><dd>{[p?.homepage, p?.phone].some(Boolean) ? <MetaLine parts={[p?.homepage, p?.phone]} /> : DASH}</dd>
            </dl>
          </section>
          <section>
            <h2>재무 요약{r.dates.preReviewFiled ? ` (${Number(r.dates.preReviewFiled.slice(0, 4)) - 1}년)` : ''} <small className={s.unit}>예비심사 청구 때 낸 최근 사업연도 (연도는 추정)</small></h2>
            <dl className={s.dl} data-testid="financials">
              <dt>매출액</dt><dd>{fmtMil(r.financials?.revenue)}</dd>
              <dt>세전이익</dt><dd className={signCls(r.financials?.pretaxIncome)}>{fmtMil(r.financials?.pretaxIncome)}</dd>
              <dt>순이익</dt><dd className={signCls(r.financials?.netIncome)}>{fmtMil(r.financials?.netIncome)}</dd>
              <dt>자기자본</dt><dd className={signCls(r.financials?.equity)}>{fmtMil(r.financials?.equity)}</dd>
            </dl>
          </section>
        </div>

        <section className={s.links}>
          <h2>원문</h2>
          {r.links.dart ? <a href={r.links.dart} target="_blank" rel="noreferrer">DART 증권신고서 ↗</a> : <span>DART 증권신고서 {DASH}</span>}
          {r.links.kind ? <a href={r.links.kind} target="_blank" rel="noreferrer">KIND 예비심사 상세 ↗</a> : <span>KIND 예비심사 상세 {DASH}</span>}
          <p className={s.note}>숫자는 DART 공시 원문과 KIND에서 자동으로 읽어 온 값. 투자 판단 전 원문 확인 필요.</p>
        </section>
        {disclosures.length > 0 && (
          <section className={s.full} data-testid="disclosures">
            <h2>DART 공시 <small className={s.unit}>최근 1년, 최신 30건</small></h2>
            <ul className={s.news}>
              {disclosures.map(d => (
                <li key={d.rceptNo}>
                  <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${d.rceptNo}`} target="_blank" rel="noopener noreferrer">{d.title}</a>
                  <span>{d.date.slice(5).replace('-', '.')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {news.length > 0 && (
          <section className={s.full} data-testid="company-news">
            <h2>최근 기사 <small className={s.unit}>주요 언론사, 최근 180일</small></h2>
            <ul className={s.news}>
              {news.map(n => (
                <li key={n.url}>
                  <a href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a>
                  <MetaLine parts={[n.source, toKstDate(n.published).slice(5).replace('-', '.')]} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}

/** 유사기업: 신고서의 비교회사(원문에서 확인된 것만)와 AI가 고른 비슷한 IPO 딜 */
function PeersBox({ id, p, recs }: { id: string; p: AiPeers; recs: IpoRecord[] }) {
  const byId = new Map(recs.map(r => [r.id, r]));
  return (
    <section className={s.ai} data-testid="ai-peers">
      <h2>유사기업 <small className={`${s.unit} ${s.aiNote}`}>
        <span>비교회사는 <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${p.rcept}`} target="_blank" rel="noopener noreferrer">증권신고서</a> 그대로</span>, <span>비슷한 IPO 딜은 AI 추천 ({dot(p.at)})</span>, <span>투자 권유 아님</span>
      </small></h2>
      {(p.method || p.multiple) && <p><b>평가 방법</b> {p.multiple && !p.method.includes(p.multiple) ? `${p.method.split(/[.(]/)[0].trim()} ${p.multiple}`.trim() : p.method}</p>}
      {p.criteria && <p><b>선정 기준</b> {p.criteria}</p>}
      {p.excluded.length > 0 && <details className={s.peersOut}><summary>기준에서 빠진 후보 {p.excluded.length}곳</summary>
        <ul>{p.excluded.map(x => <li key={x.name}><b>{x.name}</b> {x.reason}</li>)}</ul></details>}
      {(p.listed?.length ?? 0) > 0 && <div><b>비슷한 상장사 (AI 추천, 국내 상장사 전체)</b>
        <ul className={s.similar}>{p.listed!.map(x => (
          <li key={x.name} data-testid="similar-listed"><b>{x.name}</b><MetaLine className={s.unit} parts={[MARKET_LABEL[x.market], x.industry]} /><span className={s.simWhy}>{x.reason}</span></li>
        ))}</ul></div>}
      {p.similar.length > 0 && <div><b>비슷한 IPO 딜 (AI 추천)</b> <Link className={s.unit} href={`/deals/?like=${id}`}>유사 딜에서 비교</Link>
        <ul className={s.similar}>{p.similar.map(x => { const r = byId.get(x.id); return (
          <li key={x.id} data-testid="similar-deal">
            <Link href={`/company/${x.id}/`}>{x.name}</Link>
            {r && <MetaLine className={s.unit} parts={[MARKET_LABEL[r.market], r.dates.listing?.slice(0, 4) && `${r.dates.listing.slice(0, 4)}년 상장`,
              r.results.institutionalCompetition != null && `기관 ${fmtComp(r.results.institutionalCompetition)}`,
              returnOf(r, r.prices.firstDayClose) != null && `첫날 ${fmtSignedPct(returnOf(r, r.prices.firstDayClose))}`]} />}
            <span className={s.simWhy}>{x.reason}</span>
          </li>); })}</ul></div>}
    </section>
  );
}

/** Claude가 증권신고서를 읽고 만든 요약. 근거 구절이 원문에서 확인된 항목만 보인다 */
function AiBriefBox({ b }: { b: AiBrief }) {
  const risks = b.risks.filter(x => x.ok);
  const changes = b.amendment.changed ? b.amendment.items : [];
  return (
    <section className={s.ai} data-testid="ai-brief">
      <h2>한눈 요약 <small className={`${s.unit} ${s.aiNote}`}>
        <span>AI가 <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${b.rcept}`} target="_blank" rel="noopener noreferrer">증권신고서</a>를 읽고 정리 ({dot(b.at)})</span>, <span>투자 권유 아님</span>, <span>원문 확인 필요</span>
      </small></h2>
      {b.summaryOk && <p className={s.aiLead}>{b.summary}</p>}
      {b.valuationOk && <p><b>공모가 산정</b> {b.valuation}</p>}
      {risks.length > 0 && <div><b>주요 위험</b><ul>{risks.map(x => <li key={x.title}><b>{x.title}</b> {x.detail}</li>)}</ul></div>}
      {changes.length > 0 && <div data-testid="amend"><b>정정 변경점</b> <span className={s.unit}>{b.amendment.note}</span>
        <ul className={s.amend}>{changes.map(x => <li key={x.field}>{x.field}: <span><s>{x.before}</s></span> <span>→ <b>{x.after}</b></span></li>)}</ul></div>}
    </section>
  );
}

