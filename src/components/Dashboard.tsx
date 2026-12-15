'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { quarterlyPricing } from '@/lib/pricing';
import { latestFinancials } from '@/lib/financials';
import { leadBrokers } from '@/lib/brokers';
import { StackBar, StackLegend } from './StackBar';
import type { Filter, NewsItem, IpoRecord, ListingType, Market, Meta, Stage } from '@/lib/types';
import { applyFilter, pipelineCounts, pipelineStage, avgReviewDays, outcomeRates, medianInstitutionalCompetition,
  aboveBandRatio, totalOfferAmount, avgFirstDayReturn } from '@/lib/stats';
import { currentStage } from '@/lib/stage';
import { makeHeadline, upcomingEvents, weekSchedule } from '@/lib/headline';
import { DASH, MARKET_LABEL, TYPE_LABEL, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtMD, fmtKrwBig, fmtMil, bandPosition } from '@/lib/format';
import { toKstDate, daysBetween } from '@/lib/dates';
import { SiteNav } from './SiteNav';
import s from './dashboard.module.css';

const MARKETS: Market[] = ['KOSPI', 'KOSDAQ', 'KONEX'];
const TYPES: ListingType[] = ['general', 'spac', 'reit', 'transfer', 'spac_merger'];
const START = '2016-01-01';
/** 기본 기간: 올해 1월 1일부터 */
const yearStart = (today: string) => `${today.slice(0, 4)}-01-01`;

// ---------- 필터 ↔ URL ----------
function readFilter(today: string): Filter {
  const q = new URLSearchParams(window.location.search);
  const list = <T extends string>(k: string, all: T[]) => { const v = q.get(k); return v === null ? all : (v.split(',').filter(x => (all as string[]).includes(x)) as T[]); };
  return { markets: list('markets', MARKETS), types: list('types', TYPES), from: q.get('from') ?? yearStart(today), to: q.get('to') ?? today };
}
function writeFilter(f: Filter, today: string) {
  const q = new URLSearchParams();
  if (f.markets.length !== MARKETS.length) q.set('markets', f.markets.join(','));
  if (f.types.length !== TYPES.length) q.set('types', f.types.join(','));
  if (f.from !== yearStart(today)) q.set('from', f.from);
  if (f.to !== today) q.set('to', f.to);
  const qs = q.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
}
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter(y => y !== x) : [...xs, x]);

// ---------- 화면 ----------
export function Dashboard({ records, meta, today: buildToday, news = [] }: { records: IpoRecord[]; meta: Meta; today: string; news?: NewsItem[] }) {
  const [today, setToday] = useState(buildToday);
  const [filter, setFilter] = useState<Filter>({ markets: MARKETS, types: TYPES, from: yearStart(buildToday), to: buildToday });
  // 정적 페이지는 빌드 시각에 만들어지므로 '오늘'과 URL의 필터는 브라우저에서 다시 읽는다 (서버 HTML과 첫 화면을 같게 유지)
  useEffect(() => {
    const now = toKstDate(new Date().toISOString());
    const t = now > buildToday ? now : buildToday;
    setToday(t);
    setFilter(readFilter(t));
  }, [buildToday]);
  const update = (f: Filter) => { setFilter(f); writeFilter(f, today); };
  // 숫자를 누르면 아래 목록을 그 단계(또는 탭)로 바꾸고 목록으로 내려간다
  const [focus, setFocus] = useState<Focus | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const open = (f: Focus) => { setFocus(f); listRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); };

  const rows = useMemo(() => applyFilter(records, filter), [records, filter]);
  // 진행 중인 회사(파이프라인·이번 주 일정·진행 중/예비심사 목록)는 기간과 상관없이 시장·유형만 거른다
  const live = useMemo(() => applyFilter(records, { ...filter, from: START, to: today }), [records, filter, today]);
  const counts = useMemo(() => pipelineCounts(live, today), [live, today]);
  const upcoming = useMemo(() => upcomingEvents(live, today), [live, today]);
  const head = makeHeadline(counts, upcoming);
  const inDemand = live.filter(r => currentStage(r, today) === 'demand_forecast');
  const inSub = live.filter(r => currentStage(r, today) === 'subscription');
  const range = (a?: string, b?: string) => (a ? `${fmtMD(a)}${b && b !== a ? `~${fmtMD(b)}` : ''}` : '');
  const month = today.slice(0, 7);
  const thisMonthOut = live.filter(r => (r.reviewOutcome === 'rejected' || r.reviewOutcome === 'withdrawn') && r.dates.reviewResult?.startsWith(month)).length;
  const yearListed = live.filter(r => r.dates.listing?.startsWith(today.slice(0, 4)) && r.dates.listing <= today).length;

  return (
    <>
      <SiteNav current="home" />
      <div className={s.wrap}>
        <section className={s.hero}>
          <LastUpdated meta={meta} />
          <h1>{head.parts.map((p, i) => (/\d곳$|^(수요예측|청약|상장)$/.test(p) ? <em key={i}>{p}</em> : <span key={i}>{p}</span>))}</h1>
          {(inDemand.length > 0 || inSub.length > 0) && (
            <div className={s.heroNow} data-testid="hero-now">
              {inDemand.length > 0 && <div><span className={s.heroKind}>수요예측</span>{inDemand.map(r => (
                <Link key={r.id} href={`/company/${r.id}/`}>{r.name}<small>{range(r.dates.demandForecastStart, r.dates.demandForecastEnd)}</small></Link>))}</div>}
              {inSub.length > 0 && <div><span className={s.heroKind}>청약</span>{inSub.map(r => (
                <Link key={r.id} href={`/company/${r.id}/`}>{r.name}<small>{range(r.dates.subscriptionStart, r.dates.subscriptionEnd)}</small></Link>))}</div>}
            </div>
          )}
          <p>
            <button type="button" className={s.link} onClick={() => open({ stage: 'pre_review' })}>예비심사 대기 {counts.pre_review}곳</button> ·{' '}
            <button type="button" className={s.link} onClick={() => open({ tab: 'result' })}>이번 달 미승인·철회 {thisMonthOut}곳</button> ·{' '}
            <button type="button" className={s.link} onClick={() => open({ tab: 'listed' })}>올해 상장 {yearListed}곳</button>
          </p>
        </section>
        <Pipeline counts={counts} rows={live} today={today} onPick={st => open({ stage: st })} />
        <FilterBar filter={filter} onChange={update} today={today} />
        <section className={s.main}>
          <div>
            <div ref={listRef} className={s.listAnchor}><CompanyList rows={rows} live={live} period={{ from: filter.from, to: filter.to }} today={today} focus={focus} setFocus={setFocus} /></div>
            <Pricing rows={live} today={today} />
            <Trend rows={rows} today={today} />
          </div>
          <aside>
            <WeekSchedule rows={live} today={today} />
            <News items={news} />
            <Facts rows={rows} filter={filter} today={today} />
          </aside>
        </section>
      </div>
    </>
  );
}

function LastUpdated({ meta }: { meta: Meta }) {
  const failed = Object.entries(meta.sources).filter(([, v]) => !v.ok).map(([k]) => k.toUpperCase());
  const t = meta.updatedAt ? new Date(meta.updatedAt) : null;
  const kst = t ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(t) : '아직 없음';
  return (
    <div className={s.eyebrow}>
      마지막 갱신 {kst} (KST)
      {failed.length > 0 && <span className={s.warn}> · 일부 출처 수집 실패({failed.join(', ')}) — 이전 데이터 표시 중</span>}
    </div>
  );
}

const FLOW: Stage[] = ['pre_review', 'approved', 'filed', 'demand_forecast', 'subscription', 'listing_scheduled'];

type Focus = { stage?: Stage; tab?: string };

function Pipeline({ counts, rows, today, onPick }: { counts: Record<Stage, number>; rows: IpoRecord[]; today: string; onPick: (st: Stage) => void }) {
  const sub = (st: Stage): string => {
    const inStage = rows.filter(r => currentStage(r, today) === st);
    const first = (dates: (string | undefined)[]) => dates.filter((d): d is string => !!d && d >= today).sort()[0];
    switch (st) {
      case 'demand_forecast': { const e = inStage.map(r => r.dates.demandForecastEnd).filter(Boolean).sort().at(-1); return e ? `~${fmtMD(e)}` : ''; }
      case 'subscription': { const e = inStage.map(r => r.dates.subscriptionEnd).filter(Boolean).sort().at(-1); return e ? `~${fmtMD(e)}` : ''; }
      case 'listing_scheduled': { const d = first(inStage.map(r => r.dates.listing)); return d ? `${fmtMD(d)} 첫 상장` : ''; }
      default: return '';
    }
  };
  return (
    <section className={s.flow} data-testid="pipeline">
      {FLOW.map(st => (
        <div key={st} className={(st === 'demand_forecast' || st === 'subscription') && counts[st] ? s.hot : undefined}>
          <button type="button" data-testid={`stage-${st}`} className={s.stageBtn} onClick={() => onPick(st)} title={`${STAGE_LABEL[st]} 목록 보기`}>
            <span>{STAGE_LABEL[st]}</span><b>{counts[st]}<small>곳</small></b><i>{sub(st) || ' '}</i>
          </button>
        </div>
      ))}
    </section>
  );
}

function FilterBar({ filter, onChange, today }: { filter: Filter; onChange: (f: Filter) => void; today: string }) {
  const chip = (on: boolean, label: string, click: () => void) => (
    <button key={label} type="button" aria-pressed={on} className={`${s.chip} ${on ? '' : s.off}`} onClick={click}>{label}</button>
  );
  return (
    <div className={s.chips}>
      <span className={s.chipLabel}>시장</span>
      {MARKETS.map(m => chip(filter.markets.includes(m), MARKET_LABEL[m], () => onChange({ ...filter, markets: toggle(filter.markets, m) })))}
      <span className={s.sep} />
      <span className={s.chipLabel}>유형</span>
      {TYPES.map(t => chip(filter.types.includes(t), TYPE_LABEL[t], () => onChange({ ...filter, types: toggle(filter.types, t) })))}
      <span className={s.sep} />
      <span className={s.chipLabel}>기간</span>
      <input aria-label="시작 월" type="month" className={s.month} min="2016-01" max={today.slice(0, 7)} value={filter.from.slice(0, 7)}
        onChange={e => e.target.value && onChange({ ...filter, from: `${e.target.value}-01` })} />
      <span className={s.tilde}>~</span>
      <input aria-label="끝 월" type="month" className={s.month} min="2016-01" max={today.slice(0, 7)} value={filter.to.slice(0, 7)}
        onChange={e => e.target.value && onChange({ ...filter, to: e.target.value === today.slice(0, 7) ? today : `${e.target.value}-31` })} />
    </div>
  );
}

/** periodStages: periodDate(결과일·상장일)가 기간 필터 안인 것만 보이는 단계 */
const TABS: { key: string; label: string; hint?: string; stages: Stage[]; periodStages?: Stage[]; periodDate?: (r: IpoRecord) => string | undefined; sort: (r: IpoRecord) => string; asc?: boolean; live?: boolean }[] = [
  { key: 'review', label: '예비심사 중', live: true, stages: ['pre_review'], sort: r => r.dates.preReviewFiled ?? '' },
  { key: 'result', label: '심사 결과', hint: '승인·미승인·철회', stages: [], periodStages: ['approved', 'rejected', 'withdrawn'], periodDate: r => r.dates.reviewResult,
    sort: r => r.dates.reviewResult ?? r.dates.preReviewFiled ?? '' },
  { key: 'now', label: '공모 진행', hint: '신고서 제출부터 상장 전까지', live: true, stages: ['filed', 'demand_forecast', 'subscription', 'listing_scheduled'],
    sort: r => r.dates.subscriptionStart ?? r.dates.demandForecastStart ?? r.dates.listing ?? r.dates.registrationFiled ?? '', asc: true },
  { key: 'listed', label: '상장', stages: [], periodStages: ['listed'], periodDate: r => r.dates.listing, sort: r => r.dates.listing ?? '' },
];

/** 공모가 대비 현재 등락률, 아래에 첫날 종가 기준 */
function ReturnCell({ r }: { r: IpoRecord }) {
  const p = r.offer.finalPrice;
  const now = p && (r.prices.latest ?? r.prices.firstDayClose) ? (r.prices.latest ?? r.prices.firstDayClose)! / p - 1 : undefined;
  const first = p && r.prices.firstDayClose ? r.prices.firstDayClose / p - 1 : undefined;
  const tone = (x?: number) => (x == null ? undefined : x > 0 ? s.up : x < 0 ? s.down : undefined);
  return (
    <div className={`${s.col} ${s.wide}`} data-testid="return">
      <b className={tone(now)}>{fmtSignedPct(now)}</b>
      <span>{first != null ? `첫날 ${fmtSignedPct(first)}` : ' '}</span>
    </div>
  );
}

function CompanyList({ rows: periodRows, live, period, today, focus, setFocus }:
  { rows: IpoRecord[]; live: IpoRecord[]; period: { from: string; to: string }; today: string; focus: Focus | null; setFocus: (f: Focus | null) => void }) {
  const [tab, setTab] = useState('now');
  // 요약 줄의 숫자: 해당 탭으로 바꾼다
  useEffect(() => { if (focus?.tab) { setTab(focus.tab); setFocus(null); } }, [focus, setFocus]);
  const [limit, setLimit] = useState(20);
  const t = TABS.find(x => x.key === tab)!;
  const src = (x: typeof t) => (x.live ? live : periodRows);
  const rowsOf = (x: typeof t) => [
    ...src(x).filter(r => x.stages.includes(currentStage(r, today))),
    // 심사 결과·상장은 그 일이 일어난 날로 기간을 거른다 (작년 청구·올해 승인/상장은 올해에)
    ...(x.periodStages ? live.filter(r => { const d = x.periodDate?.(r);
      return x.periodStages!.includes(currentStage(r, today)) && !!d && d >= period.from && d <= period.to; }) : []),
  ];
  const fs = focus?.stage;
  const rv = !fs && (tab === 'review' || tab === 'result');
  const list = (fs ? live.filter(r => pipelineStage(r, today) === fs) : rowsOf(t))
    .sort((a, b) => (t.asc ? 1 : -1) * t.sort(a).localeCompare(t.sort(b)));
  return (
    <div>
      {fs && (
        <div className={s.focus} data-testid="focus-chip">
          <b>{STAGE_LABEL[fs]} {list.length}곳</b>
          <button type="button" onClick={() => setFocus(null)}>전체 보기</button>
        </div>
      )}
      <div className={s.tabs} role="tablist">
        {TABS.map(x => (
          <button key={x.key} role="tab" title={x.hint} aria-selected={!fs && x.key === tab} className={!fs && x.key === tab ? s.on : ''} onClick={() => { setTab(x.key); setFocus(null); setLimit(20); }}>
            {x.label} <small>{rowsOf(x).length}</small>
          </button>
        ))}
      </div>
      <div className={s.listhead}><span /><span>회사</span><span className={`${s.trackCol}`}>트랙</span><span className={s.r}>매출 · 순이익</span><span className={`${s.r} ${s.wide}`}>{rv ? '업종' : '공모금액'}</span><span className={s.r}>{rv ? '공모 예정' : '기관경쟁률'}</span><span className={`${s.r} ${s.retailCol}`}>{rv ? '최대주주' : '일반경쟁률'}</span><span className={s.r}>공모가</span><span className={`${s.r} ${(tab === 'review' || tab === 'result') ? '' : s.wide}`}>{tab === 'now' ? '희망 공모가' : (tab === 'review' || tab === 'result') ? '청구일' : '공모가 대비'}</span><span className={s.r}>단계</span></div>
      {list.length === 0 && <p className={s.empty}>해당 회사 없음</p>}
      <ul className={s.list} data-testid="company-list">
        {list.slice(0, limit).map((r, i) => {
          const st = currentStage(r, today);
          const band = r.offer.priceBandLow != null && r.offer.priceBandHigh != null ? `밴드 ${r.offer.priceBandLow.toLocaleString('ko-KR')}~${r.offer.priceBandHigh.toLocaleString('ko-KR')}` : '';
          // 심사 결과: 승인 초록, 미승인 빨강, 철회 회색
          const tone = st === 'listed' || st === 'listing_scheduled' || st === 'approved' ? 'green' : st === 'rejected' ? 'red'
            : st === 'subscription' || st === 'demand_forecast' ? 'accent' : 'gray';
          const pill = { green: s.pGreen, red: s.pRed, accent: s.pAccent, gray: s.pGray }[tone];
          const fin = latestFinancials(r);
          const when = st === 'listed' || st === 'listing_scheduled' ? ` ${fmtMD(r.dates.listing)}`
            : (st === 'approved' || st === 'rejected' || st === 'withdrawn') && r.dates.reviewResult ? ` ${fmtMD(r.dates.reviewResult)}` : '';
          return (
            <li key={r.id}>
              <Link href={`/company/${r.id}/`} className={s.row}>
                <span className={s.rank}>{i + 1}</span>
                <div className={s.nm}><b title={r.name}>{r.name}</b><span>{[MARKET_LABEL[r.market], leadBrokers(r).join(', ')].filter(Boolean).join(' · ')}</span></div>
                <div className={`${s.col} ${s.trackCol}`} data-testid="track" title={trackLabel(r) ? undefined : '증권신고서 제출 후 확인'}><em>{trackLabel(r) ?? DASH}</em></div>
                <div className={s.col} data-testid="fin"><b>{fin?.year ? <small className={s.fy}>{String(fin.year).slice(2)}년 </small> : null}{fmtMil(fin?.revenue)}</b>
                  <span className={fin?.netIncome != null && fin.netIncome < 0 ? s.neg : undefined}>{fin?.netIncome != null ? `순이익 ${fmtMil(fin.netIncome)}` : ' '}</span></div>
                {rv ? <>
                  <div className={`${s.col} ${s.wide}`} data-testid="industry"><b className={s.clip} title={r.financials?.industry}>{r.financials?.industry ?? DASH}</b><span> </span></div>
                  <div className={s.col} data-testid="offer-plan"><b>{r.profile?.offerShares ? `${Math.round(r.profile.offerShares / 10000).toLocaleString('ko-KR')}만주` : DASH}</b>
                    <span>{r.profile?.offerShares && r.profile.listingShares ? `상장예정의 ${fmtPct(r.profile.offerShares / r.profile.listingShares, 1)}` : ' '}</span></div>
                  <div className={`${s.col} ${s.retailCol}`} data-testid="holder"><b className={s.clip} title={r.profile?.largestHolder}>{r.profile?.largestHolder ?? DASH}</b>
                    <span>{r.profile?.largestHolderPct != null ? fmtPct(r.profile.largestHolderPct / 100, 1) : ' '}</span></div>
                </> : <>
                  <div className={`${s.col} ${s.wide}`} data-testid="amount"><b>{r.offer.amountKrw ? fmtKrwBig(r.offer.amountKrw).replace(/원$/, '') : DASH}</b>
                  <span>{r.offer.shares ? `${r.offer.shares.toLocaleString('ko-KR')}주` : ' '}</span></div>
                  <div className={s.col}><b>{fmtComp(r.results.institutionalCompetition)}</b>
                  <span>{r.results.lockupRatio != null ? `확약 ${fmtPct(r.results.lockupRatio, 2)}` : r.dates.demandForecastStart ? `${fmtMD(r.dates.demandForecastStart)} 시작` : ' '}</span></div>
                  <div className={`${s.col} ${s.retailCol}`} data-testid="retail"><b>{fmtComp(r.results.retailCompetition)}</b>
                  <span>{r.dates.subscriptionStart && !r.results.retailCompetition ? `${fmtMD(r.dates.subscriptionStart)} 청약` : ' '}</span></div>
                </>}
                <div className={s.col}><b>{r.offer.finalPrice != null ? fmtWon(r.offer.finalPrice) : (tab === 'review' || tab === 'result') && r.offer.priceBandHigh == null ? '신고서 전' : DASH}</b><span>{bandPosition(r) ?? (tab === 'now' ? ' ' : band || ' ')}</span></div>
                {(tab === 'review' || tab === 'result')
                  ? <div className={s.col} data-testid="filed"><b>{r.dates.preReviewFiled ? fmtMD(r.dates.preReviewFiled) : DASH}</b>
                      <span>{r.dates.preReviewFiled ? `청구 후 ${daysBetween(r.dates.preReviewFiled, today)}일` : ' '}</span></div>
                  : tab === 'now'
                  ? <div className={`${s.col} ${s.wide}`} data-testid="band"><b className={s.bandTxt}>{r.offer.priceBandLow != null && r.offer.priceBandHigh != null
                      ? `${r.offer.priceBandLow.toLocaleString('ko-KR')}~${r.offer.priceBandHigh.toLocaleString('ko-KR')}` : DASH}</b><span>{r.offer.priceBandLow != null ? '원' : ' '}</span></div>
                  : <ReturnCell r={r} />}
                <span className={`${s.pill} ${pill}`} data-testid="stage" data-tone={tone}>{STAGE_LABEL[st]}{when}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {list.length > limit && <button className={s.more} onClick={() => setLimit(limit + 50)}>더 보기 ({list.length - limit}곳 남음)</button>}
    </div>
  );
}

/** 분기별 확정공모가 위치와 첫날 수익률 (참고 화면 02 방식) */
function Pricing({ rows, today }: { rows: IpoRecord[]; today: string }) {
  const qs = quarterlyPricing(rows, today, 8);
  const [open, setOpen] = useState<string | null>(null);
  if (!qs.length) return null;
  return (
    <section className={s.pricing} data-testid="pricing">
      <h3>확정 공모가와 첫날 수익률</h3>
      <p>최근 8개 분기 · 상장일 기준 · 스팩 제외 · 선택한 시장·유형 기준</p>
      <div className={s.pLegend}>
        <StackLegend items={[{ label: '상단 초과', tone: 'up2' }, { label: '상단', tone: 'up1' }, { label: '밴드 내', tone: 'mid' }, { label: '하단', tone: 'down1' }, { label: '하단 미만', tone: 'down2' }]} />
        <StackLegend items={[{ label: '100% 이상', tone: 'up2' }, { label: '50~100%', tone: 'up1' }, { label: '0~50%', tone: 'up0' }, { label: '공모가 하회', tone: 'down2' }]} />
      </div>
      <div className={s.pHead}><span>분기</span><span className={s.r}>상장</span><span>확정가 위치</span><span className={s.r}>기관경쟁률 중앙값</span><span>첫날 종가 수익률</span></div>
      {qs.map(q => (
        <div key={q.quarter} data-testid={`q-${q.quarter}`}>
        <div className={`${s.pRow} ${open === q.quarter ? s.pOpen : ''}`}>
          <button type="button" className={s.pBtn} aria-expanded={open === q.quarter} onClick={() => setOpen(open === q.quarter ? null : q.quarter)}>
            <b>{q.quarter}</b><i aria-hidden className={s.chev} />
          </button>
          <span className={s.r}><b>{q.listed}건</b></span>
          <StackBar parts={[
            { label: '상단 초과', value: q.band.above, tone: 'up2' }, { label: '상단', value: q.band.top, tone: 'up1' },
            { label: '밴드 내', value: q.band.within, tone: 'mid' }, { label: '하단', value: q.band.bottom, tone: 'down1' },
            { label: '하단 미만', value: q.band.below, tone: 'down2' }]} />
          <span className={s.r}><b>{fmtComp(q.medianComp)}</b><small>{q.compCount}건</small></span>
          <StackBar parts={[
            { label: '100% 이상', value: q.firstDay.over100, tone: 'up2' }, { label: '50~100%', value: q.firstDay.to100, tone: 'up1' },
            { label: '0~50%', value: q.firstDay.to50, tone: 'up0' }, { label: '공모가 하회', value: q.firstDay.down, tone: 'down2' }]} />
        </div>
        {open === q.quarter && <QuarterList records={q.records} />}
        </div>
      ))}
    </section>
  );
}

/** 분기를 펼쳤을 때의 회사 목록 */
function QuarterList({ records }: { records: IpoRecord[] }) {
  return (
    <ul className={s.qList} data-testid="q-list">
      {records.map(r => {
        const p = r.offer.finalPrice, fd = p && r.prices.firstDayClose ? r.prices.firstDayClose / p - 1 : undefined;
        return (
          <li key={r.id}>
            <Link href={`/company/${r.id}/`} className={s.qItem}>
              <span className={s.nm}><b>{r.name}</b><span>{fmtMD(r.dates.listing)} 상장 · {[MARKET_LABEL[r.market], trackLabel(r), leadBrokers(r).join(', ')].filter(Boolean).join(' · ')}</span></span>
              <span className={s.r}>{p != null ? fmtWon(p) : DASH}<small>{bandPosition(r)?.replace('밴드 ', '') ?? ' '}</small></span>
              <span className={s.r}>{fmtComp(r.results.institutionalCompetition)}<small>{r.results.lockupRatio != null ? `확약 ${fmtPct(r.results.lockupRatio, 2)}` : ' '}</small></span>
              <span className={`${s.r} ${fd == null ? '' : fd > 0 ? s.up : fd < 0 ? s.down : ''}`}>{fmtSignedPct(fd)}<small>첫날 종가</small></span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Trend({ rows, today }: { rows: IpoRecord[]; today: string }) {
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - i);
    months.push(d.toISOString().slice(0, 7));
  }
  const filed = months.map(m => rows.filter(r => r.dates.preReviewFiled?.startsWith(m)).length);
  const approved = months.map(m => rows.filter(r => r.reviewOutcome === 'approved' && r.dates.reviewResult?.startsWith(m)).length);
  const max = Math.max(1, ...filed);
  const recent = (filed[9] + filed[10] + filed[11]) / 3, before = (filed[6] + filed[7] + filed[8]) / 3;
  const title = recent > before * 1.15 ? '예비심사 청구 증가 추세' : recent < before * 0.85 ? '예비심사 청구 감소 추세' : '예비심사 청구 예년 수준 유지';
  return (
    <div className={s.trend}>
      <h3>{title}</h3>
      <p>최근 12개월 월별 예비심사 청구 건수 · 막대 위 숫자는 그 달 심사 승인 건수 · 선택한 필터 기준</p>
      <div className={s.bars}>
        {months.map((m, i) => (
          <div key={m} className={i === 11 ? s.now : ''}>
            <em>{approved[i] ? `승인 ${approved[i]}` : ''}</em>
            <i style={{ height: `${(filed[i] / max) * 100}%` }} title={`${m} 청구 ${filed[i]}건`} />
            <span>{Number(m.slice(5))}월 {filed[i]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
function WeekSchedule({ rows, today }: { rows: IpoRecord[]; today: string }) {
  const days = weekSchedule(rows, today);
  return (
    <div data-testid="week">
      <h3 className={s.asideTitle}>이번 주 일정</h3>
      <div className={s.sched}>
        {days.map(d => (
          <div key={d.date} className={s.day}>
            <div className={s.d}>{Number(d.date.slice(8))}<small>{DOW[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</small></div>
            <ul>
              {d.events.length === 0 ? <li className={s.none}>일정 없음</li> : d.events.map((e, i) => (
                <li key={i}><Link href={`/company/${e.id}/`} className={s.evLink}><span className={s.dot} style={{ background: e.kind === '청약' ? 'var(--accent)' : e.kind === '상장' ? 'var(--ok)' : 'var(--g500)' }} />{e.name} {e.kind}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** IPO 관련 최신 뉴스 (Google 뉴스 검색, 하루 2회 수집) */
function News({ items }: { items: NewsItem[] }) {
  if (!items.length) return null;
  return (
    <div className={s.news} data-testid="news">
      <h3 className={s.asideTitle}>IPO 뉴스</h3>
      <ul>
        {items.slice(0, 8).map(n => (
          <li key={n.url}>
            <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a>
            <span>{[n.source, fmtMD(toKstDate(n.published))].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Facts({ rows, filter, today }: { rows: IpoRecord[]; filter: Filter; today: string }) {
  const listed = rows.filter(r => r.dates.listing && r.dates.listing <= today);
  const decided = rows.filter(r => r.reviewOutcome).length;
  const avgDays = avgReviewDays(rows);
  const ret = avgFirstDayReturn(listed);
  const period = `${filter.from.slice(0, 7).replace('-', '.')} – ${filter.to.slice(0, 7).replace('-', '.')}`;
  return (
    <div className={s.facts}>
      <h3 className={s.asideTitle}>시장 숫자 <small>{period}</small></h3>
      <div className={s.fact}><span>평균 심사 기간</span><b>{avgDays == null ? DASH : Math.round(avgDays)}<small>일</small></b></div>
      <div className={s.fact}><span>심사 승인률</span><b>{decided ? fmtPct(outcomeRates(rows).approved) : DASH}<small>{decided}곳 중</small></b></div>
      <div className={s.fact}><span>미승인 · 철회율</span><b>{decided ? `${fmtPct(outcomeRates(rows).rejected)} · ${fmtPct(outcomeRates(rows).withdrawn)}` : DASH}</b></div>
      <div className={s.fact} data-testid="fact-competition"><span>기관경쟁률 중앙값</span><b>{fmtComp(medianInstitutionalCompetition(rows))}</b></div>
      <div className={s.fact}><span>밴드 상단 이상 확정</span><b>{fmtPct(aboveBandRatio(rows))}</b></div>
      <div className={s.fact}><span>공모금액 합계</span><b>{fmtKrwBig(totalOfferAmount(rows))}</b></div>
      <div className={s.fact}><span>상장 첫날 평균 (종가)</span><b className={ret != null && ret >= 0 ? s.up : s.down}>{fmtSignedPct(ret)}</b></div>
      <div className={s.fact}><span>상장</span><b>{listed.length}<small>곳</small></b></div>
      <p className={s.note}>값이 없는 회사(수요예측 전 등)는 평균·중앙값 계산에서 제외.</p>
    </div>
  );
}
