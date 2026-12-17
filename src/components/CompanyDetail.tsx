import { Fragment } from 'react';
import Link from 'next/link';
import { indexReturn, INDEX_LABEL, type IndexData } from '@/lib/benchmark';
import type { IpoRecord, Stage, AllotmentGroup, NewsItem, Disclosure } from '@/lib/types';
import { addMonths, toKstDate } from '@/lib/dates';
import { longReturn, type LongPrices } from '@/lib/yearly';
import { currentStage } from '@/lib/stage';
import { DASH, MARKET_LABEL, TYPE_LABEL, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtKrwBig, fmtMil, bandPosition, returnOf, offerBase, postponedText } from '@/lib/format';
import { SiteNav } from './SiteNav';
import s from './company.module.css';
import { MarketTag } from './MarketTag';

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

export function CompanyDetail({ record: r, today, news = [], disclosures = [], index, long }: { record: IpoRecord; today: string; news?: NewsItem[]; disclosures?: Disclosure[]; index?: IndexData; long?: LongPrices }) {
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
  const sub = [trackLabel(r) ?? TYPE_LABEL[r.listingType], r.offer.underwriters.join(', ')].filter(Boolean).join(' · ');
  const stopped = st === 'rejected' || st === 'withdrawn';
  const p = r.profile;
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
          <h1>{r.name}</h1>
          <p><MarketTag market={r.market} /> {sub}</p>
        </header>

        {r.postponed && <p className={s.postponedNote} data-testid="postponed-note"><b>일정 연기</b> 정정신고서로 공모 일정을 미룸 · {postponedText(r)}</p>}
        <section className={s.timeline}>
          {steps.map(x => (
            <div key={x.label} className={`${x.done ? s.done : ''} ${!stopped && ORDER.indexOf(x.stage) === ORDER.indexOf(st === 'listing_scheduled' ? 'listed' : st) ? s.cur : ''}`}>
              <span>{x.label}</span><b>{x.when}</b>
            </div>
          ))}
        </section>

        <div className={s.grid}>
          <section>
            <h2>기업 개요</h2>
            <dl className={s.dl} data-testid="profile">
              <dt>진행 상황</dt><dd>{STAGE_LABEL[st]}</dd>
              <dt>시장 구분</dt><dd>{MARKET_LABEL[r.market]}</dd>
              <dt>상장 트랙</dt><dd>{trackLabel(r) ?? DASH}</dd>
              <dt>종목 코드</dt><dd>{r.stockCode ?? DASH}</dd>
              <dt>업종</dt><dd>{r.financials?.industry ?? DASH}</dd>
              <dt>대표자</dt><dd>{p?.ceo ?? DASH}</dd>
              <dt>기업 구분</dt><dd>{p?.companyType ?? DASH}</dd>
              <dt>본점 소재지</dt><dd>{p?.address ?? DASH}</dd>
              <dt>홈페이지</dt><dd>{p?.homepage ?? DASH}</dd>
              <dt>대표 전화</dt><dd>{p?.phone ?? DASH}</dd>
              <dt>최대주주</dt><dd>{p?.largestHolder ? `${p.largestHolder}${p.largestHolderPct != null ? ` ${p.largestHolderPct}%` : ''}` : DASH}</dd>
            </dl>
            <h2 className={s.h2gap}>최근 실적{r.dates.preReviewFiled ? ` (${Number(r.dates.preReviewFiled.slice(0, 4)) - 1}년)` : ''} <small className={s.unit}>청구 때 제출한 최근 사업연도. 연도는 청구한 해의 전년도로 추정</small></h2>
            <dl className={s.dl} data-testid="financials">
              <dt>매출액</dt><dd>{fmtMil(r.financials?.revenue)}</dd>
              <dt>법인세차감전이익</dt><dd className={signCls(r.financials?.pretaxIncome)}>{fmtMil(r.financials?.pretaxIncome)}</dd>
              <dt>순이익</dt><dd className={signCls(r.financials?.netIncome)}>{fmtMil(r.financials?.netIncome)}</dd>
              <dt>자기자본</dt><dd className={signCls(r.financials?.equity)}>{fmtMil(r.financials?.equity)}</dd>
            </dl>
          </section>
          <section>
            <h2>공모 정보</h2>
            <dl className={s.dl} data-testid="offer">
              <dt>총 공모 주식 수</dt><dd>{shares(r.offer.shares)}</dd>
              <dt>액면가</dt><dd>{fmtWon(r.offer.faceValue)}</dd>
              <dt>상장 공모</dt><dd>{split ? <>{split.map(x => <span key={x} className={s.line}>{x}</span>)}</> : DASH}</dd>
              <dt>희망공모가</dt><dd>{r.offer.priceBandLow != null ? `${fmtWon(r.offer.priceBandLow)} ~ ${fmtWon(r.offer.priceBandHigh)}` : DASH}</dd>
              <dt>확정공모가</dt><dd>{fmtWon(r.offer.finalPrice)} {bandPosition(r) && <small>{bandPosition(r)}</small>}</dd>
              <dt>공모 금액</dt><dd>{r.offer.amountKrw != null ? fmtKrwBig(r.offer.amountKrw) : DASH}</dd>
              <dt>주간사</dt><dd>{r.offer.underwriters.join(', ') || DASH}</dd>
            </dl>
            {r.offer.syndicate?.length ? (
              <table className={s.tbl} data-testid="syndicate">
                <thead><tr><th>인수회사</th><th>주식 수</th><th>구분</th></tr></thead>
                <tbody>{r.offer.syndicate.map(x => (
                  <tr key={x.name}><td>{x.name}</td><td>{shares(x.shares)}</td><td>{x.role ?? DASH}</td></tr>
                ))}</tbody>
              </table>
            ) : null}
          </section>

          <section>
            <h2>청약 일정</h2>
            <dl className={s.dl} data-testid="schedule">
              <dt>수요예측일</dt><dd>{range(r.dates.demandForecastStart, r.dates.demandForecastEnd)}</dd>
              <dt>공모 청약일</dt><dd>{range(r.dates.subscriptionStart, r.dates.subscriptionEnd)}</dd>
              <dt>배정 공고일</dt><dd>{dot(r.dates.allotmentNotice)}</dd>
              <dt>납입일</dt><dd>{dot(r.dates.payment)}</dd>
              <dt>환불일</dt><dd>{dot(r.dates.refund)}</dd>
              <dt>상장일</dt><dd>{dot(r.dates.listing)}</dd>
              <dt>우리사주조합</dt><dd>{group(r.offer.allotment?.employee)}</dd>
              <dt>기관투자자 등</dt><dd>{group(r.offer.allotment?.institution)}</dd>
              <dt>일반 청약자</dt><dd>{group(r.offer.allotment?.retail)}</dd>
              <dt>청약 증거금률</dt><dd>{r.offer.depositRate ? `기관 ${r.offer.depositRate.institution ?? DASH}% · 일반 ${r.offer.depositRate.retail ?? DASH}%` : DASH}</dd>
            </dl>
          </section>
          <section>
            <h2>수요예측 · 청약 결과</h2>
            <dl className={s.dl}>
              <dt>기관경쟁률</dt><dd data-testid="competition">{fmtComp(r.results.institutionalCompetition)}</dd>
              <dt>확약 비율</dt><dd>{fmtPct(r.results.lockupRatio, 2)}</dd>
              <dt>일반경쟁률</dt><dd>{fmtComp(r.results.retailCompetition)}</dd>
            </dl>
            <h2 className={s.h2gap}>상장 후 주가 <small className={s.unit}>KIND 공모가 대비 주가 기준</small></h2>
            <dl className={s.dl}>
              {r.prices.adjOfferPrice != null && <><dt>수정 공모가</dt><dd data-testid="adj-offer">{fmtWon(r.prices.adjOfferPrice)} <small>상장 뒤 분할·병합 반영, 수익률 기준</small></dd></>}
              <dt>첫날 종가</dt><dd>{fmtWon(r.prices.firstDayClose)}</dd>
              <dt>공모가 대비</dt><dd data-testid="first-day-return" className={ret == null ? '' : ret >= 0 ? s.up : s.down}>{fmtSignedPct(ret)}</dd>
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
                  <span>{[n.source, toKstDate(n.published).slice(5).replace('-', '.')].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
