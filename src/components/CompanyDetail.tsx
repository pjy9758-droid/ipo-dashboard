import Link from 'next/link';
import type { IpoRecord, Stage } from '@/lib/types';
import { currentStage } from '@/lib/stage';
import { DASH, MARKET_LABEL, TYPE_LABEL, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtKrwBig, fmtMil, bandPosition } from '@/lib/format';
import { SiteNav } from './SiteNav';
import s from './company.module.css';

const signCls = (x?: number) => (x != null && x < 0 ? s.down : undefined);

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

export function CompanyDetail({ record: r, today }: { record: IpoRecord; today: string }) {
  const st = currentStage(r, today);
  const ret = r.offer.finalPrice && r.prices.firstDayClose != null ? r.prices.firstDayClose / r.offer.finalPrice - 1 : null;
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
  const sub = [MARKET_LABEL[r.market], TYPE_LABEL[r.listingType], r.offer.underwriters.join(', ')].filter(Boolean).join(' · ');
  const stopped = st === 'rejected' || st === 'withdrawn';
  return (
    <>
      <SiteNav current="company" />
      <main className={s.wrap}>
        <header className={s.head}>
          <span className={`${s.pill} ${stopped ? s.pRed : st === 'listed' ? s.pGreen : s.pAccent}`}>{STAGE_LABEL[st]}</span>
          <h1>{r.name}</h1>
          <p>{sub}</p>
        </header>

        <section className={s.timeline}>
          {steps.map(x => (
            <div key={x.label} className={`${x.done ? s.done : ''} ${!stopped && ORDER.indexOf(x.stage) === ORDER.indexOf(st === 'listing_scheduled' ? 'listed' : st) ? s.cur : ''}`}>
              <span>{x.label}</span><b>{x.when}</b>
            </div>
          ))}
        </section>

        <div className={s.grid}>
          <section>
            <h2>공모 개요</h2>
            <dl className={s.dl}>
              <dt>희망 공모가</dt><dd>{r.offer.priceBandLow != null ? `${fmtWon(r.offer.priceBandLow)} ~ ${fmtWon(r.offer.priceBandHigh)}` : DASH}</dd>
              <dt>확정 공모가</dt><dd>{fmtWon(r.offer.finalPrice)} {bandPosition(r) && <small>{bandPosition(r)}</small>}</dd>
              <dt>공모 주식 수</dt><dd>{r.offer.shares != null ? `${r.offer.shares.toLocaleString('ko-KR')}주` : DASH}</dd>
              <dt>공모 금액</dt><dd>{r.offer.amountKrw != null ? fmtKrwBig(r.offer.amountKrw) : DASH}</dd>
              <dt>주관사</dt><dd>{r.offer.underwriters.join(', ') || DASH}</dd>
              <dt>시장</dt><dd>{MARKET_LABEL[r.market]}</dd>
            </dl>
            <h2 className={s.h2gap}>최근 실적 <small className={s.unit}>청구 때 제출, 최근 사업연도</small></h2>
            <dl className={s.dl} data-testid="financials">
              <dt>업종</dt><dd>{r.financials?.industry ?? DASH}</dd>
              <dt>매출액</dt><dd>{fmtMil(r.financials?.revenue)}</dd>
              <dt>법인세차감전이익</dt><dd className={signCls(r.financials?.pretaxIncome)}>{fmtMil(r.financials?.pretaxIncome)}</dd>
              <dt>순이익</dt><dd className={signCls(r.financials?.netIncome)}>{fmtMil(r.financials?.netIncome)}</dd>
              <dt>자기자본</dt><dd className={signCls(r.financials?.equity)}>{fmtMil(r.financials?.equity)}</dd>
            </dl>
          </section>
          <section>
            <h2>수요예측 · 청약 결과</h2>
            <dl className={s.dl}>
              <dt>기관 경쟁률</dt><dd data-testid="competition">{fmtComp(r.results.institutionalCompetition)}</dd>
              <dt>의무보유 확약 비율</dt><dd>{fmtPct(r.results.lockupRatio, 2)}</dd>
              <dt>일반 청약 경쟁률</dt><dd>{fmtComp(r.results.retailCompetition)}</dd>
            </dl>
            <h2 className={s.h2gap}>상장 후 주가</h2>
            <dl className={s.dl}>
              <dt>첫날 종가</dt><dd>{fmtWon(r.prices.firstDayClose)}</dd>
              <dt>공모가 대비</dt><dd data-testid="first-day-return" className={ret == null ? '' : ret >= 0 ? s.up : s.down}>{fmtSignedPct(ret)}</dd>
              {LATER.map(([k, label]) => (
                <PriceRow key={k} id={`price-${k}`} label={label} price={r.prices[k]} offer={r.offer.finalPrice} />
              ))}
              <PriceRow id="price-latest" label={r.prices.latestDate ? `현재 (${r.prices.latestDate} 기준)` : '현재'} price={r.prices.latest} offer={r.offer.finalPrice} />
            </dl>
          </section>
        </div>

        <section className={s.links}>
          <h2>원문</h2>
          {r.links.dart ? <a href={r.links.dart} target="_blank" rel="noreferrer">DART 증권신고서 ↗</a> : <span>DART 증권신고서 {DASH}</span>}
          {r.links.kind ? <a href={r.links.kind} target="_blank" rel="noreferrer">KIND 예비심사 상세 ↗</a> : <span>KIND 예비심사 상세 {DASH}</span>}
          <p className={s.note}>숫자는 DART 공시 원문과 KIND에서 자동으로 읽어 온 값이에요. 투자 판단 전에 원문을 확인하세요.</p>
        </section>
      </main>
    </>
  );
}
