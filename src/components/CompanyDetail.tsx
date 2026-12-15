import Link from 'next/link';
import type { IpoRecord, Stage, AllotmentGroup } from '@/lib/types';
import { valuation, type ValuationYear } from '@/lib/valuation';
import { currentStage } from '@/lib/stage';
import { DASH, MARKET_LABEL, TYPE_LABEL, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtKrwBig, fmtMil, bandPosition } from '@/lib/format';
import { SiteNav } from './SiteNav';
import s from './company.module.css';

const signCls = (x?: number) => (x != null && x < 0 ? s.down : undefined);
const shares = (x?: number) => (x != null ? `${x.toLocaleString('ko-KR')}주` : DASH);
const round = (x?: number) => (x == null ? undefined : Math.round(x));
const pct2 = (x?: number) => (x == null ? DASH : `${(x * 100).toFixed(2)}%`);
const times = (x?: number) => (x == null ? DASH : x.toFixed(2));
const rng = (a: number, b: number, f: (x: number) => string) => (a === b ? f(a) : `${f(a)}~${f(b)}`);
const group = (g?: AllotmentGroup) => (g ? `${rng(g.shares[0], g.shares[1], x => x.toLocaleString('ko-KR'))}주 (${rng(g.pct[0], g.pct[1], String)}%)` : DASH);
const RATIOS: [string, string, keyof ValuationYear][] = [
  ['안정성', '부채비율', 'debtRatio'], ['안정성', '유동비율', 'currentRatio'],
  ['수익성', '자기자본이익률', 'roe'], ['수익성', '영업이익률', 'opMargin'],
  ['성장성', '매출액증가율', 'revenueGrowth'], ['성장성', '영업이익증가율', 'opGrowth'],
];
const MULTIPLES: [string, keyof ValuationYear, boolean][] = [
  ['EPS (주당순이익)', 'eps', true], ['PER (주가수익비율)', 'per', false], ['BPS (주당순자산)', 'bps', true],
  ['PBR (주가순자산비율)', 'pbr', false], ['SPS (주당매출액)', 'sps', true], ['PSR (주가매출액비율)', 'psr', false],
];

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
  const sub = [MARKET_LABEL[r.market], trackLabel(r) ?? TYPE_LABEL[r.listingType], r.offer.underwriters.join(', ')].filter(Boolean).join(' · ');
  const stopped = st === 'rejected' || st === 'withdrawn';
  const p = r.profile;
  const v = valuation(r);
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
              <dt>희망 공모가</dt><dd>{r.offer.priceBandLow != null ? `${fmtWon(r.offer.priceBandLow)} ~ ${fmtWon(r.offer.priceBandHigh)}` : DASH}</dd>
              <dt>확정 공모가</dt><dd>{fmtWon(r.offer.finalPrice)} {bandPosition(r) && <small>{bandPosition(r)}</small>}</dd>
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
              <dt>기관 경쟁률</dt><dd data-testid="competition">{fmtComp(r.results.institutionalCompetition)}</dd>
              <dt>의무보유 확약 비율</dt><dd>{fmtPct(r.results.lockupRatio, 2)}</dd>
              <dt>일반 청약 경쟁률</dt><dd>{fmtComp(r.results.retailCompetition)}</dd>
            </dl>
            <h2 className={s.h2gap}>상장 후 주가 <small className={s.unit}>KIND 공모가 대비 주가 기준</small></h2>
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

        {v && (
          <section className={s.full} data-testid="valuation">
            <h2>본질가치 분석 <small className={s.unit}>DART 증권신고서 요약재무정보 · 주가지표는 {r.offer.finalPrice ? '확정 공모가' : '희망 공모가 상단'} {fmtWon(v.price)} 기준</small></h2>
            <table className={s.tbl}>
              <thead><tr><th colSpan={2}>재무 비율</th>{v.years.map(y => <th key={y.year}>{y.year}</th>)}</tr></thead>
              <tbody>
                {RATIOS.map(([grp, label, key], i) => (
                  <tr key={key}>{(i === 0 || RATIOS[i - 1][0] !== grp) && <th rowSpan={RATIOS.filter(x => x[0] === grp).length}>{grp}</th>}
                    <td className={s.lbl}>{label}</td>{v.years.map(y => <td key={y.year} className={signCls(y[key])}>{pct2(y[key])}</td>)}</tr>
                ))}
              </tbody>
            </table>
            <table className={s.tbl}>
              <thead><tr><th>주가 지표</th>{v.years.map(y => <th key={y.year}>{y.year}</th>)}</tr></thead>
              <tbody>
                {MULTIPLES.map(([label, key, won]) => (
                  <tr key={key}><td className={s.lbl}>{label}</td>{v.years.map(y => <td key={y.year} className={signCls(y[key])}>{won ? fmtWon(round(y[key])) : times(y[key])}</td>)}</tr>
                ))}
              </tbody>
            </table>
            <p className={s.note}>주식 수는 최근 자본금 ÷ 액면가({v.shares != null ? `${v.shares.toLocaleString('ko-KR')}주` : DASH}), 비율의 자본은 그해 말 자본총계.</p>
          </section>
        )}

        <section className={s.links}>
          <h2>원문</h2>
          {r.links.dart ? <a href={r.links.dart} target="_blank" rel="noreferrer">DART 증권신고서 ↗</a> : <span>DART 증권신고서 {DASH}</span>}
          {r.links.kind ? <a href={r.links.kind} target="_blank" rel="noreferrer">KIND 예비심사 상세 ↗</a> : <span>KIND 예비심사 상세 {DASH}</span>}
          <p className={s.note}>숫자는 DART 공시 원문과 KIND에서 자동으로 읽어 온 값. 투자 판단 전 원문 확인 필요.</p>
        </section>
      </main>
    </>
  );
}
