'use client';
import { MetaLine } from './MetaLine';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { offeredShares } from '@/lib/clean';
import { HomePricing } from './HomePricing';
import { HomeExtras } from './HomeExtras';
import { BID_PARTS, bidsOf } from './BidMix';
import { StackBar } from './StackBar';
import { FitLine } from './FitLine';
import { MarketTag } from './MarketTag';
import { latestFinancials } from '@/lib/financials';
import { leadBrokers } from '@/lib/brokers';
import type { Filter, IpoRecord, ListingType, Market, Meta, Stage } from '@/lib/types';
import type { RankedNews } from '@/lib/news-rank';
import { mobileKey } from '@/lib/mobile-key';
import { applyFilter, pipelineCounts, pipelineStage, avgReviewDays, outcomeRates, medianInstitutionalCompetition,
  aboveBandRatio, totalOfferAmount, avgFirstDayReturn } from '@/lib/stats';
import { currentStage } from '@/lib/stage';
import { todayHeadline, weekSchedule } from '@/lib/headline';
import { ALL_TYPES } from '@/lib/yearly';
import { DASH, MARKET_LABEL, TYPE_LABEL, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtMD, fmtKrwBig, fmtMil, bandPosition, returnOf, valuationText, postponedText } from '@/lib/format';
import { toKstDate, daysBetween, addMonths, addDays } from '@/lib/dates';
/** 상장예비심사 승인 효력: 결과 통지일부터 6개월 */
const approvalExpiry = (d: string) => addMonths(d, 6);
import { SiteNav } from './SiteNav';
import { changeText, type ScheduleChange } from '@/lib/schedule-changes';
import s from './dashboard.module.css';
import x from './homeextras.module.css';

const MARKETS: Market[] = ['KOSPI', 'KOSDAQ', 'KONEX'];
const TYPES: ListingType[] = ['general', 'spac', 'reit', 'transfer', 'spac_merger', 'relisting'];
/** 처음 켜 둘 유형: 사이트 전체가 같다 (전체) */
const DEFAULT_TYPES: ListingType[] = ALL_TYPES;
const START = '2016-01-01';
/** 기본 기간: 올해 1월 1일부터 */
const yearStart = (today: string) => `${today.slice(0, 4)}-01-01`;

// ---------- 필터 ↔ URL ----------
function readFilter(today: string): Filter {
  const q = new URLSearchParams(window.location.search);
  const list = <T extends string>(k: string, all: T[], def: T[] = all) => { const v = q.get(k); return v === null ? def : (v.split(',').filter(x => (all as string[]).includes(x)) as T[]); };
  return { markets: list('markets', MARKETS), types: list('types', TYPES, DEFAULT_TYPES), from: q.get('from') ?? yearStart(today), to: q.get('to') ?? today };
}
function writeFilter(f: Filter, today: string) {
  const q = new URLSearchParams();
  if (f.markets.length !== MARKETS.length) q.set('markets', f.markets.join(','));
  if (f.types.length !== DEFAULT_TYPES.length || !DEFAULT_TYPES.every(t => f.types.includes(t))) q.set('types', f.types.join(','));
  if (f.from !== yearStart(today)) q.set('from', f.from);
  if (f.to !== today) q.set('to', f.to);
  const qs = q.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
}
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter(y => y !== x) : [...xs, x]);

// ---------- 화면 ----------
export function Dashboard({ records, meta, today: buildToday, news = [], policyFeed = [], themes = {}, changes = {} }: { records: IpoRecord[]; meta: Meta; today: string; news?: RankedNews[]; policyFeed?: RankedNews[]; themes?: Record<string, string[]>; changes?: Record<string, ScheduleChange[]> }) {
  const [today, setToday] = useState(buildToday);
  const [filter, setFilter] = useState<Filter>({ markets: MARKETS, types: DEFAULT_TYPES, from: yearStart(buildToday), to: buildToday });
  // 정적 페이지는 빌드 시각에 만들어지므로 '오늘'과 URL의 필터는 브라우저에서 다시 읽는다 (서버 HTML과 첫 화면을 같게 유지)
  useEffect(() => {
    const now = toKstDate(new Date().toISOString());
    const t = now > buildToday ? now : buildToday;
    setToday(t);
    setFilter(readFilter(t));
  }, [buildToday]);
  // 페이지를 열어 둔 채 자정(한국 시각)이 지나면 '오늘'을 바로 넘긴다. 휴대폰에서 탭을 다시 열 때도 확인
  useEffect(() => {
    const roll = () => {
      const now = toKstDate(new Date().toISOString());
      if (now <= today) return;
      setFilter(f => (f.to === today ? { ...f, to: now } : f));
      setToday(now);
    };
    const KST = 9 * 3600e3, DAY = 86400e3;
    const wait = DAY - ((Date.now() + KST) % DAY) + 1000;
    const id = setTimeout(roll, wait);
    const onShow = () => { if (document.visibilityState === 'visible') roll(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', onShow); };
  }, [today]);
  const update = (f: Filter) => { setFilter(f); writeFilter(f, today); };
  // 숫자를 누르면 아래 목록을 그 단계(또는 탭)로 바꾸고 목록으로 내려간다
  const [focus, setFocus] = useState<Focus | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // 목록으로 내려갈 때 위에 붙은 메뉴(휴대폰은 두 줄) 아래로 제목이 오게, 메뉴 높이를 재서 그만큼 띄운다
  const open = (f: Focus) => {
    setFocus(f);
    const el = listRef.current; if (!el) return;
    const navBottom = Math.max(0, ...[...document.querySelectorAll('nav, [data-stick]')].map(n => n.getBoundingClientRect().bottom).filter(b => b < window.innerHeight / 2));
    const top = el.getBoundingClientRect().top + window.scrollY - navBottom - 16;
    if (typeof window.scrollTo === 'function') window.scrollTo({ top, behavior: 'smooth' });
  };

  const rows = useMemo(() => applyFilter(records, filter), [records, filter]);
  // 진행 중인 회사(파이프라인·이번 주 일정·진행 중/예비심사 목록)는 기간과 상관없이 시장·유형만 거른다
  const live = useMemo(() => applyFilter(records, { ...filter, from: START, to: today }), [records, filter, today]);
  const counts = useMemo(() => pipelineCounts(live, today), [live, today]);
  // 맨 위 문구는 오늘이 실제 일정(시작~끝) 안에 드는 회사만 센다 (수요예측 끝나고 청약 기다리는 회사는 빼기)
  const within = (a?: string, b?: string) => !!a && a <= today && today <= (b ?? a);
  const inDemand = live.filter(r => within(r.dates.demandForecastStart, r.dates.demandForecastEnd));
  const inSub = live.filter(r => within(r.dates.subscriptionStart, r.dates.subscriptionEnd));
  const waiting = live.filter(r => currentStage(r, today) === 'approved' && !!r.dates.reviewResult && approvalExpiry(r.dates.reviewResult) >= today).length;
  const head = todayHeadline(live, today, waiting);
  // 이번 주(월요일~오늘) 변화
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const inWeek = (d?: string) => !!d && d >= monday && d <= today;
  const wkFiled = live.filter(r => inWeek(r.dates.preReviewFiled)).length;
  const wkApproved = live.filter(r => r.reviewOutcome === 'approved' && inWeek(r.dates.reviewResult)).length;
  const wkOut = live.filter(r => (r.reviewOutcome === 'rejected' || r.reviewOutcome === 'withdrawn') && inWeek(r.dates.reviewResult)).length;
  const range = (a?: string, b?: string) => (a ? `${fmtMD(a)}${b && b !== a ? `~${fmtMD(b)}` : ''}` : '');

  return (
    <>
      <SiteNav current="home" />
      <div className={s.wrap}>
        <div className={s.heroTop} data-stick=""><LastUpdated meta={meta} /><FilterBar part="top" filter={filter} onChange={update} today={today} /></div>
        <section className={s.hero}>
          <FitLine min={20}>{head.map((p, i) => {
            const inner = p.em ? <em>{p.text}</em> : p.text;
            const click = p.ids ? () => open({ pick: { label: `${p.em ? '오늘' : '이번 주'} ${p.text.replace(/^\d+곳 /, '')}`, ids: p.ids! } }) : p.waiting ? () => open({ tab: 'waiting' }) : undefined;
            return <span key={i}>{click ? <button type="button" className={s.headLink} onClick={click}>{inner}</button> : inner}{p.after}{p.after?.endsWith(',') && <br className={s.brPhone} data-phone-break="" />}</span>;
          })}</FitLine>
          {(inDemand.length > 0 || inSub.length > 0) && (
            <div className={s.heroNow} data-testid="hero-now">
              {inDemand.length > 0 && <div><span className={s.heroKind}>수요예측</span>{inDemand.map(r => (
                <Link key={r.id} href={`/company/${r.id}/`}>{r.name}<small>{range(r.dates.demandForecastStart, r.dates.demandForecastEnd)}</small></Link>))}</div>}
              {inSub.length > 0 && <div><span className={s.heroKind}>청약</span>{inSub.map(r => (
                <Link key={r.id} href={`/company/${r.id}/`}>{r.name}<small>{range(r.dates.subscriptionStart, r.dates.subscriptionEnd)}</small></Link>))}</div>}
            </div>
          )}
          <p data-testid="hero-week">
            <button type="button" className={s.link} onClick={() => open({ tab: 'review', pick: { label: '이번 주 신규 청구', ids: live.filter(r => inWeek(r.dates.preReviewFiled)).map(r => r.id) } })}>이번 주 신규 청구 {wkFiled}곳</button>,{' '}
            <button type="button" className={s.link} onClick={() => open({ tab: 'result', pick: { label: '이번 주 승인', ids: live.filter(r => r.reviewOutcome === 'approved' && inWeek(r.dates.reviewResult)).map(r => r.id) } })}>승인 {wkApproved}곳</button>,{' '}
            <button type="button" className={s.link} onClick={() => open({ tab: 'result', pick: { label: '이번 주 미승인·철회', ids: live.filter(r => (r.reviewOutcome === 'rejected' || r.reviewOutcome === 'withdrawn') && inWeek(r.dates.reviewResult)).map(r => r.id) } })}>미승인·철회 {wkOut}곳</button>
          </p>
        </section>
        <Pipeline counts={counts} rows={live} today={today} onPick={st => open({ stage: st })} />
        <WeekSchedule rows={live} today={today} changes={changes} />
        <section className={`${s.main} ${x.page}`}>
          <div ref={listRef} className={s.listAnchor}><CompanyList filterBar={<FilterBar part="period" filter={filter} onChange={update} today={today} />} rows={rows} live={live} period={{ from: filter.from, to: filter.to }} today={today} focus={focus} setFocus={setFocus} themes={themes} changes={changes} /></div>
          <div className={x.stack}>
            <HomeExtras records={records} today={today} />
            <HomePricing rows={live} today={today} onPick={(label, ids) => open({ tab: 'listed', pick: { label, ids } })} />
          </div>
          <Trend rows={live} today={today} />
          <HomeWatch rows={live} today={today} />
          <Facts rows={live} filter={filter} today={today} />
          <div className={s.bottom}>
            <News items={news} feed={policyFeed} />
          </div>
          <p className={s.pcOnlyNote}>단계별 숫자, 필터, 그래프, 뉴스는 PC 화면에서 볼 수 있습니다.</p>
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
      {failed.length > 0 && <span className={s.warn}>, 일부 출처 수집 실패({failed.join(', ')}) — 이전 데이터 표시 중</span>}
    </div>
  );
}

const FLOW: Stage[] = ['pre_review', 'approved', 'filed', 'demand_forecast', 'subscription', 'listing_scheduled', 'listed'];
/** 단계 줄의 '올해 상장'은 오늘 상장분까지 (통계의 상장 수와 같다). 오늘 상장은 하루 동안 '상장 예정'에도 보인다 */
const inFlow = (r: IpoRecord, today: string, st: Stage) => (st === 'listed'
  ? !!r.dates.listing && r.dates.listing <= today && r.dates.listing.startsWith(today.slice(0, 4)) : pipelineStage(r, today) === st);

/** 목록 좁히기: 단계 하나(stage), 탭 이동(tab), 또는 특정 회사들만(pick: 이번 주 신규 청구 등, tab 모양으로 보여 줌) */
type Focus = { stage?: Stage; tab?: string; pick?: { label: string; ids: string[] } };
/** 단계로 좁힌 목록의 휴대폰 요약 값은 그 단계에 맞는 탭 모양을 따른다 */
const STAGE_TAB: Partial<Record<Stage, string>> = { pre_review: 'review', approved: 'waiting', rejected: 'result', withdrawn: 'result', listed: 'listed' };

function Pipeline({ counts, rows, today, onPick }: { counts: Record<Stage, number>; rows: IpoRecord[]; today: string; onPick: (st: Stage) => void }) {
  const sub = (st: Stage): string => {
    const inStage = rows.filter(r => inFlow(r, today, st));
    const first = (dates: (string | undefined)[]) => dates.filter((d): d is string => !!d && d >= today).sort()[0];
    switch (st) {
      case 'demand_forecast': { const e = inStage.map(r => r.dates.demandForecastEnd).filter(Boolean).sort().at(-1); return e ? `~${fmtMD(e)}` : ''; }
      case 'subscription': { const e = inStage.map(r => r.dates.subscriptionEnd).filter(Boolean).sort().at(-1); return e ? `~${fmtMD(e)}` : ''; }
      case 'listing_scheduled': { const d = first(inStage.map(r => r.dates.listing)); return d ? `${fmtMD(d)} 첫 상장` : ''; }
      case 'listed': { const m = inStage.filter(r => r.dates.listing!.slice(0, 7) === today.slice(0, 7)).length; return `${Number(today.slice(5, 7))}월 ${m}곳`; }
      default: return '';
    }
  };
  return (
    <section className={s.flow} data-testid="pipeline">
      {FLOW.map(st => (
        <div key={st} className={(st === 'demand_forecast' || st === 'subscription') && counts[st] ? s.hot : undefined}>
          <button type="button" data-testid={`stage-${st}`} className={s.stageBtn} onClick={() => onPick(st)} title={`${STAGE_LABEL[st]} 목록 보기`}>
            <span>{st === 'listed' ? '올해 상장' : STAGE_LABEL[st]}</span><b>{st === 'listed' ? rows.filter(r => inFlow(r, today, 'listed')).length : counts[st]}<small>곳</small></b><i>{sub(st) || ' '}</i>
          </button>
        </div>
      ))}
    </section>
  );
}

/** 2016.01부터 이번 달까지, 최근 달이 위로 */
function monthOptions(today: string) {
  const out: React.ReactNode[] = [];
  let y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  while (y > 2016 || (y === 2016 && m >= 1)) {
    const mm = String(m).padStart(2, '0');
    out.push(<option key={`${y}-${mm}`} value={`${y}-${mm}`}>{`${y}.${mm}`}</option>);
    if (--m === 0) { m = 12; y--; }
  }
  return out;
}

const ym = (d: string) => d.slice(0, 7).replace('-', '.');
/** 드롭다운: 시장·유형은 화면 맨 위(모든 숫자가 따른다), 기간은 목록 탭 줄 오른쪽(목록만 따른다). 기본값에서 바꾼 칸은 빨갛게, 한 번에 하나만 열린다 */
function FilterBar({ part, filter, onChange, today }: { part: 'top' | 'period'; filter: Filter; onChange: (f: Filter) => void; today: string }) {
  const [open, setOpen] = useState<'' | 'market' | 'type' | 'period'>('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(''); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const chip = (on: boolean, label: string, click: () => void) => (
    <button key={label} type="button" data-check="" aria-pressed={on} className={`${s.chip} ${on ? '' : s.off}`} onClick={click}>{label}</button>
  );
  const names = (xs: string[]) => xs.join(', ');
  const mkText = filter.markets.length === MARKETS.length ? '전체' : filter.markets.length === 0 ? '없음' : names(filter.markets.map(m => MARKET_LABEL[m]));
  const offTypes = TYPES.filter(t => !filter.types.includes(t));
  const tyText = offTypes.length === 0 ? '전체' : filter.types.length === 0 ? '없음' : filter.types.length <= 2 ? names(filter.types.map(t => TYPE_LABEL[t])) : `${names(offTypes.map(t => TYPE_LABEL[t]))} 제외`;
  const defFrom = yearStart(today);
  const drop = (key: 'market' | 'type' | 'period', label: string, text: string, changed: boolean, body: ReactNode) => (
    <div className={s.dd}>
      <button type="button" aria-expanded={open === key} data-changed={changed ? '' : undefined} onClick={() => setOpen(open === key ? '' : key)}><em>{label}</em>{text}</button>
      {open === key && (key === 'period'
        ? <div className={s.ddMenu} role="group" aria-label={label}>{body}</div>
        : <div className={s.ddMenu} role="group" aria-label={label} data-list="">{body}<p className={s.ddFoot}>여러 개 고를 수 있습니다</p></div>)}
    </div>
  );
  if (part === 'top') return (
    <div className={`${s.drops} ${s.dropsTop}`} ref={box} data-testid="filter-top">
      {drop('market', '시장', mkText, filter.markets.length !== MARKETS.length,
        MARKETS.map(m => chip(filter.markets.includes(m), MARKET_LABEL[m], () => onChange({ ...filter, markets: toggle(filter.markets, m) }))))}
      {drop('type', '유형', tyText, filter.types.length !== DEFAULT_TYPES.length || DEFAULT_TYPES.some(t => !filter.types.includes(t)),
        TYPES.map(t => chip(filter.types.includes(t), TYPE_LABEL[t], () => onChange({ ...filter, types: toggle(filter.types, t) }))))}
    </div>
  );
  return (
    <div className={s.drops} ref={box} data-testid="filter-drops">
      {drop('period', '기간', `${ym(filter.from)} ~ ${ym(filter.to)}`, filter.from !== defFrom || filter.to.slice(0, 7) !== today.slice(0, 7), <>
        <select aria-label="시작 월" className={s.month} value={filter.from.slice(0, 7)}
          onChange={e => onChange({ ...filter, from: `${e.target.value}-01` })}>{monthOptions(today)}</select>
        <span className={s.tilde}>~</span>
        <select aria-label="끝 월" className={s.month} value={filter.to.slice(0, 7)}
          onChange={e => onChange({ ...filter, to: e.target.value === today.slice(0, 7) ? today : `${e.target.value}-31` })}>{monthOptions(today)}</select>
      </>)}
    </div>
  );
}

/** periodStages: periodDate(결과일·상장일)가 기간 필터 안인 것만 보이는 단계 */
const TABS: { key: string; label: string; hint?: string; stages: Stage[]; periodStages?: Stage[]; periodDate?: (r: IpoRecord) => string | undefined; sort: (r: IpoRecord) => string; asc?: boolean; live?: boolean; keep?: (r: IpoRecord, today: string) => boolean }[] = [
  { key: 'review', label: '예비심사 중', live: true, stages: ['pre_review'], sort: r => r.dates.preReviewFiled ?? '' },
  { key: 'result', label: '심사 결과', hint: '승인·미승인·철회', stages: [], periodStages: ['approved', 'rejected', 'withdrawn'], periodDate: r => r.dates.reviewResult,
    sort: r => r.dates.reviewResult ?? r.dates.preReviewFiled ?? '' },
  { key: 'waiting', label: '공모 대기', hint: '승인 후 신고서 전 (승인 효력 6개월)', live: true, stages: ['approved'],
    keep: (r, today) => !!r.dates.reviewResult && approvalExpiry(r.dates.reviewResult) >= today, sort: r => r.dates.reviewResult ?? '' },
  { key: 'now', label: '공모 진행', hint: '신고서 제출부터 상장 전까지', live: true, stages: ['filed', 'demand_forecast', 'subscription', 'listing_scheduled'],
    sort: r => r.dates.subscriptionStart ?? r.dates.demandForecastStart ?? r.dates.listing ?? r.dates.registrationFiled ?? '', asc: true },
  { key: 'listed', label: '상장', stages: [], periodStages: ['listed'], periodDate: r => r.dates.listing, sort: r => r.dates.listing ?? '' },
];

/** 기관 신청가격 분포 (참여 건수): 통계 화면과 같은 누적 막대 + 건수 설명 */
function BidCell({ r }: { r: IpoRecord }) {
  const x = bidsOf(r);
  if (!x) return <div className={`${s.col} ${s.bidCol}`}><b>{DASH}</b><span> </span></div>;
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

/** 공모가 산정 방법과 배수, 할인율 (증권신고서 요약표) */
function ValCell({ r }: { r: IpoRecord }) {
  const v = valuationText(r.offer.valuation, r.offer.finalPrice, r.offer);
  if (!v) return <div className={`${s.col} ${s.valCol}`}><b>{DASH}</b><span> </span></div>;
  return <div className={`${s.col} ${s.valCol}`} data-testid="valuation" title={v.title}><b>{v.main}</b><span>{v.sub}</span></div>;
}

/** 공모가 대비 현재 등락률, 아래에 첫날 종가 기준 */
function ReturnCell({ r, today }: { r: IpoRecord; today?: string }) {
  const now = returnOf(r, r.prices.latest ?? r.prices.firstDayClose);
  const first = returnOf(r, r.prices.firstDayClose);
  const tone = (x?: number) => (x == null ? undefined : x > 0 ? s.up : x < 0 ? s.down : undefined);
  // 상장 당일 가격이 아직 없으면 언제 나오는지 적는다
  if (now == null && today && r.dates.listing === today) return (
    <div className={`${s.col} ${s.wide}`} data-testid="return"><span className={s.wait}>장 마감 후 반영</span></div>
  );
  return (
    <div className={`${s.col} ${s.wide}`} data-testid="return">
      <b className={tone(now)}>{fmtSignedPct(now)}</b>
      <span>{first != null ? `${r.prices.liveAt ? `장중 ${r.prices.liveAt}` : '첫날'} ${fmtSignedPct(first)}` : ' '}</span>
    </div>
  );
}

function CompanyList({ filterBar, rows: periodRows, live, period, today, focus, setFocus, themes, changes }:
  { filterBar?: ReactNode; rows: IpoRecord[]; live: IpoRecord[]; period: { from: string; to: string }; today: string; focus: Focus | null; setFocus: (f: Focus | null) => void; themes: Record<string, string[]>; changes: Record<string, ScheduleChange[]> }) {
  const [tab, setTab] = useState('now');
  // 요약 줄의 숫자: 해당 탭으로 바꾼다
  useEffect(() => { if (focus?.tab) { setTab(focus.tab); if (!focus.pick) setFocus(null); } }, [focus, setFocus]);
  const [limit, setLimit] = useState(20);
  const t = TABS.find(x => x.key === tab)!;
  const src = (x: typeof t) => (x.live ? live : periodRows);
  const rowsOf = (x: typeof t) => [
    ...src(x).filter(r => x.stages.includes(currentStage(r, today)) && (!x.keep || x.keep(r, today))),
    // 심사 결과·상장은 그 일이 일어난 날로 기간을 거른다 (작년 청구·올해 승인/상장은 올해에)
    ...(x.periodStages ? live.filter(r => { const d = x.periodDate?.(r);
      return x.periodStages!.includes(currentStage(r, today)) && !!d && d >= period.from && d <= period.to; }) : []),
  ];
  const fs = focus?.stage;
  const pk = focus?.pick;
  // 요약 숫자로 연 심사 단계 목록은 해당 탭과 같은 칸으로 (승인·미승인·철회 → 심사 결과, 예비심사 중 → 예비심사 중)
  const asTab = fs === 'approved' || fs === 'rejected' || fs === 'withdrawn' ? 'result' : fs === 'pre_review' ? 'review' : undefined;
  const vt = asTab ?? tab;
  const rv = (!fs || !!asTab) && (vt === 'review' || vt === 'result' || vt === 'waiting');
  // 요약 숫자로 연 단계 목록은 그 단계가 일어난 날 최근순 (승인·미승인·철회는 결과일, 상장은 상장일, 그 밖엔 청구일)
  const stageDay = (r: IpoRecord) => r.dates.reviewResult ?? r.dates.listing ?? r.dates.registrationFiled ?? r.dates.preReviewFiled ?? '';
  const focusDay = (r: IpoRecord) => (fs === 'listed' || fs === 'listing_scheduled' ? r.dates.listing ?? '' : fs === 'approved' || fs === 'rejected' || fs === 'withdrawn' ? r.dates.reviewResult ?? '' : stageDay(r));
  const list = (pk ? live.filter(r => pk.ids.includes(r.id)) : fs ? live.filter(r => inFlow(r, today, fs)) : rowsOf(t))
    .sort(fs ? (a, b) => focusDay(b).localeCompare(focusDay(a)) : (a, b) => (t.asc ? 1 : -1) * t.sort(a).localeCompare(t.sort(b)));
  return (
    <div>
      {(fs || pk) && (
        <div className={s.focus} data-testid="focus-chip">
          <b>{pk ? pk.label : STAGE_LABEL[fs!]} {list.length}곳</b>
          <button type="button" onClick={() => setFocus(null)}>전체 보기</button>
        </div>
      )}
      <div className={s.tabRow}>
      <div className={s.tabs} role="tablist">
        {TABS.map(x => (
          <button key={x.key} role="tab" title={x.hint} aria-selected={!fs && !pk && x.key === tab} className={!fs && !pk && x.key === tab ? s.on : ''} onClick={() => { setTab(x.key); setFocus(null); setLimit(20); }}>
            {x.label} <small>{rowsOf(x).length}</small>
          </button>
        ))}
      </div>
      {filterBar}
      </div>
      <div data-testid="list-head" className={`${s.listhead} ${rv ? s.rvList : ''}`}><span /><span>회사</span><span className={`${s.trackCol}`}>트랙</span><span className={`${s.r} ${s.finCol}`}>매출·순이익</span><span className={rv ? s.indCol : `${s.r} ${s.wide}`}>{rv ? '업종' : '공모금액'}</span><span className={s.r}>{rv ? '공모 예정' : '기관경쟁률'}</span>{!rv && <span className={`${s.r} ${s.retailCol}`}>일반경쟁률</span>}{!rv && <span className={`${s.r} ${s.bidCol}`}>기관 신청가격</span>}{!rv && <span className={`${s.r} ${s.valCol}`}>밸류에이션</span>}{!rv && <span className={`${s.r} ${s.priceCol}`}>확정공모가</span>}<span className={`${s.r} ${rv ? '' : s.wide}`}>{vt === 'waiting' ? '승인, 효력 만료' : vt === 'now' ? '희망공모가' : rv ? '청구일' : '공모가 대비'}</span><span className={s.c} data-align="center">단계</span></div>
      {list.length === 0 && <p className={s.empty}>해당 회사 없음</p>}
      <ul className={`${s.list} ${rv ? s.rvList : ''}`} data-testid="company-list">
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
            <li key={r.id} data-testid="company-row">
              <Link href={`/company/${r.id}/`} className={s.row}>
                <span className={s.rank}>{i + 1}</span>
                <div className={s.nm}><b title={r.name}>{r.name}</b><span><MarketTag market={r.market} /> {leadBrokers(r).join(', ')}{trackLabel(r) && <span className={s.trackInline} data-testid="track-inline">{trackLabel(r)}</span>}</span></div>
                <div className={`${s.col} ${s.trackCol}`} data-testid="track" title={trackLabel(r) ? undefined : r.dates.registrationFiled ? '증권신고서에서 트랙을 확인하지 못함' : '트랙은 증권신고서를 내면 확인'}><em>{trackLabel(r) ?? (r.dates.registrationFiled ? DASH : <small className={s.trackWait}>신고서 제출 후</small>)}</em></div>
                <div className={`${s.col} ${s.finCol}`} data-testid="fin"><b>{fin?.year ? <small className={s.fy}>{String(fin.year).slice(2)}년 </small> : null}{fmtMil(fin?.revenue)}</b>
                  <span className={fin?.netIncome != null && fin.netIncome < 0 ? s.neg : undefined}>{fin?.netIncome != null ? `순이익 ${fmtMil(fin.netIncome)}` : ' '}</span></div>
                {rv ? <>
                  <div className={`${s.col} ${s.indCol}`} data-testid="industry"><b className={s.clip} title={r.financials?.industry}>{r.financials?.industry ?? DASH}</b>{themes[r.id]?.length ? <span className={s.themes} data-testid="themes">{themes[r.id].join(', ')}</span> : <span> </span>}</div>
                  <div className={s.col} data-testid="offer-plan"><b>{r.profile?.offerShares ? `${Math.round(r.profile.offerShares / 10000).toLocaleString('ko-KR')}만주` : DASH}</b>
                    <span>{r.profile?.offerShares && r.profile.listingShares ? `상장예정의 ${fmtPct(r.profile.offerShares / r.profile.listingShares, 1)}` : ' '}</span></div>
                </> : <>
                  <div className={`${s.col} ${s.wide}`} data-testid="amount"><b>{r.offer.amountKrw ? fmtKrwBig(r.offer.amountKrw).replace(/원$/, '') : expectedAmount(r) ?? DASH}</b>
                  <span>{offeredShares(r) ? `${offeredShares(r)!.toLocaleString('ko-KR')}주` : ' '}</span></div>
                  <div className={s.col}><b>{fmtComp(r.results.institutionalCompetition)}</b>
                  <span>{r.results.lockupRatio != null ? `확약 ${fmtPct(r.results.lockupRatio, 2)}` : r.dates.demandForecastStart ? `${fmtMD(r.dates.demandForecastStart)} 시작` : ' '}</span></div>
                  <div className={`${s.col} ${s.retailCol}`} data-testid="retail"><b>{fmtComp(r.results.retailCompetition)}</b>
                  <span>{r.dates.subscriptionStart && !r.results.retailCompetition ? `${fmtMD(r.dates.subscriptionStart)} 청약` : ' '}</span></div>
                  <BidCell r={r} />
                  <ValCell r={r} />
                </>}
                {!rv && <div className={`${s.col} ${s.priceCol}`} data-testid="final-price"><b>{r.offer.finalPrice != null ? fmtWon(r.offer.finalPrice) : DASH}</b><span>{bandPosition(r) ?? (r.offer.finalPrice == null && r.dates.demandForecastStart && r.dates.demandForecastStart >= today ? '수요예측 후 확정' : vt === 'now' ? ' ' : band || ' ')}</span></div>}
                {vt === 'waiting'
                  ? <div className={s.col} data-testid="approved-at"><b>승인 {r.dates.reviewResult ? fmtMD(r.dates.reviewResult) : DASH}</b>
                      <span>{r.dates.reviewResult ? `만료 ${fmtMD(approvalExpiry(r.dates.reviewResult))}, D-${daysBetween(today, approvalExpiry(r.dates.reviewResult))}` : ' '}</span></div>
                  : (vt === 'review' || vt === 'result')
                  ? <div className={s.col} data-testid="filed"><b>{r.dates.preReviewFiled ? fmtMD(r.dates.preReviewFiled) : DASH}</b>
                      <span>{!r.dates.preReviewFiled ? ' ' : r.dates.reviewResult ? `심사 ${daysBetween(r.dates.preReviewFiled, r.dates.reviewResult)}일` : `청구 후 ${daysBetween(r.dates.preReviewFiled, today)}일`}</span></div>
                  : vt === 'now'
                  ? <div className={`${s.col} ${s.wide}`} data-testid="band">{r.offer.priceBandLow != null && r.offer.priceBandHigh != null
                      ? <><b>{fmtWon(r.offer.priceBandLow)}</b><span>~{fmtWon(r.offer.priceBandHigh)}</span></> : <><b>{DASH}</b><span> </span></>}</div>
                  : <ReturnCell r={r} today={today} />}
                {(() => { const k = mobileKey(r, fs ? (STAGE_TAB[fs] ?? 'now') : tab, today); return (
                  <div className={s.mKey} data-testid="m-key" data-tone={k.tone}><b>{k.main}</b><span>{k.sub}</span></div>); })()}
                <span className={`${s.pill} ${pill}`} data-testid="stage" data-tone={tone}>
                  {STAGE_LABEL[st]}<ChangedTag list={changes[r.id]} />{r.postponed && <em className={s.postponed} data-testid="postponed" title={`정정신고서로 일정 연기: ${postponedText(r)}`}>일정 연기</em>}{vt === 'waiting' && r.dates.preReviewFiled && r.dates.reviewResult
                    ? <small data-testid="review-days" title="예비심사 청구일부터 승인까지">심사 {daysBetween(r.dates.preReviewFiled, r.dates.reviewResult)}일</small>
                    : when && <small>{when.trim()}</small>}</span>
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
function Trend({ rows, today }: { rows: IpoRecord[]; today: string }) {
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - i);
    months.push(d.toISOString().slice(0, 7));
  }
  const nFiled = (m: string) => rows.filter(r => r.dates.preReviewFiled?.startsWith(m)).length;
  const nApproved = (m: string) => rows.filter(r => r.reviewOutcome === 'approved' && r.dates.reviewResult?.startsWith(m)).length;
  const filed = months.map(nFiled), approved = months.map(nApproved);
  // 그전 3년 같은 달의 평균
  const avg3 = (count: (m: string) => number) => months.map(m => [1, 2, 3].reduce((t, k) => t + count(`${Number(m.slice(0, 4)) - k}${m.slice(4)}`), 0) / 3);
  const avgFiled = avg3(nFiled), avgApproved = avg3(nApproved);
  const max = Math.max(1, ...filed, ...approved, ...avgFiled, ...avgApproved);
  const line = (v: number[]) => v.map((n, i) => `${((i + 0.5) / 12) * 100},${100 - (n / max) * 100}`).join(' ');
  return (
    <div className={s.trend} data-testid="trend">
      <h3>월별 예비심사 청구·승인</h3>
      <p>최근 12개월</p>
      <p className={s.pairLegend}><span><i className={s.pFiled} />청구</span><span><i className={s.pApproved} />승인</span><span><i className={s.lFiled} />청구 3년 평균</span><span><i className={s.lApproved} />승인 3년 평균</span></p>
      <div className={s.pairs}>
        {months.map((m, i) => (
          <div key={m} data-testid={`m-${m}`} className={i === 11 ? s.now : ''} data-avg={`${avgFiled[i].toFixed(1)} ${avgApproved[i].toFixed(1)}`}
            title={`${Number(m.slice(5))}월 3년 평균: 청구 ${avgFiled[i].toFixed(1)}건, 승인 ${avgApproved[i].toFixed(1)}건`}>
            <div className={s.pairBars}>
              {([['filed', filed[i], s.pFiled, '청구'], ['approved', approved[i], s.pApproved, '승인']] as const).map(([k, n, cls, label]) => (
                <div key={k} className={s.pairCol}>
                  <em style={{ bottom: `calc(${(n / max) * 100}% + 3px)` }}>{n || ''}</em>
                  <i data-kind={k} data-n={n} className={cls} style={{ height: `${(n / max) * 100}%` }} title={`${m} ${label} ${n}건`} />
                </div>
              ))}
            </div>
            <span>{Number(m.slice(5))}월</span>
          </div>
        ))}
        <svg className={s.avgLines} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {([['filed', avgFiled, s.avFiled], ['approved', avgApproved, s.avApproved]] as const).map(([k, v, cls]) => (
            <g key={k}><polyline points={line(v)} className={s.avHalo} /><polyline points={line(v)} className={cls} data-avg-line={k} /></g>
          ))}
        </svg>
      </div>
    </div>
  );
}

/** 홈 관리 카드: 최근 상장 성적 · 승인 효력 만료 임박 · 예비심사 장기 대기 */
function HomeWatch({ rows, today }: { rows: IpoRecord[]; today: string }) {
  const listed = rows.filter(r => r.listingType === 'general' && r.dates.listing && r.dates.listing <= today)
    .sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!)).slice(0, 10);
  const expiring = rows.filter(r => currentStage(r, today) === 'approved' && r.dates.reviewResult)
    .map(r => ({ r, exp: approvalExpiry(r.dates.reviewResult!) }))
    .filter(x => x.exp >= today && daysBetween(today, x.exp) <= 60).sort((a, b) => a.exp.localeCompare(b.exp));
  const slow = rows.filter(r => currentStage(r, today) === 'pre_review' && r.dates.preReviewFiled)
    .map(r => ({ r, days: daysBetween(r.dates.preReviewFiled!, today) })).filter(x => x.days >= 90).sort((a, b) => b.days - a.days);
  const sign = (x?: number) => (x == null ? undefined : x > 0 ? s.up : x < 0 ? s.down : undefined);
  const name = (r: IpoRecord) => <Link href={`/company/${r.id}/`} className={s.wName}>{r.name}</Link>;
  return (
    <div className={s.watch} data-testid="watch">
      <section data-testid="watch-listed" className={s.wCard}>
        <h3>최근 상장 성적 <small>일반 상장 최근 10곳, 수익률은 확정공모가 대비</small></h3>
        <div data-testid="watch-head" className={s.wHead}><span>회사</span><span>상장일</span><span>밴드</span><span>기관경쟁률</span><span>첫날</span><span>현재</span></div>
        <ul className={s.wGrid}>{listed.map(r => { const f = returnOf(r, r.prices.firstDayClose), c = returnOf(r, r.prices.latest); return (
          <li key={r.id}>{name(r)}<span className={s.wDim}>{fmtMD(r.dates.listing!)}</span><span>{bandPosition(r)?.replace('밴드 ', '') ?? DASH}</span>
            <span>{fmtComp(r.results.institutionalCompetition)}</span><b className={sign(f)}>{f == null ? DASH : fmtSignedPct(f)}</b><b className={sign(c)}>{c == null ? DASH : fmtSignedPct(c)}</b></li>
        ); })}</ul>
      </section>
      <section data-testid="watch-expiry" className={s.wCard}>
        <h3>승인 효력 만료 임박 <small>승인 후 신고서 전, 60일 안에 만료 {expiring.length}곳</small></h3>
        {expiring.length ? <ul>{expiring.map(({ r, exp }) => (
          <li key={r.id}>{name(r)}<span className={s.wDim}>승인 {fmtMD(r.dates.reviewResult!)}</span><b className={s.wWarn}>만료 {fmtMD(exp)}, D-{daysBetween(today, exp)}</b></li>
        ))}</ul> : <p className={s.wNone}>60일 안에 만료되는 회사 없음</p>}
      </section>
      <section data-testid="watch-slow" className={s.wCard}>
        <h3>예비심사 장기 대기 <small>청구 후 90일 넘게 결과 없음 {slow.length}곳</small></h3>
        {slow.length ? <ul>{slow.map(({ r, days }) => (
          <li key={r.id}>{name(r)}<span className={s.wDim}>청구 {fmtMD(r.dates.preReviewFiled!)}</span><b>{days}일째</b></li>
        ))}</ul> : <p className={s.wNone}>90일 넘게 기다리는 회사 없음</p>}
      </section>
    </div>
  );
}

const won = (x: number) => `${x.toLocaleString('ko-KR')}원`;
/** 이번 주 일정 한 줄 정보: 시장 · 가격(확정가 또는 희망공모가) · 경쟁률(청약은 기관, 상장은 일반청약) · 대표주관 */
/** 이번 주 일정 한 줄 정보: 시장, 가격, 경쟁률, 주관사를 칸마다 따로 */
function eventInfo(r: IpoRecord, kind: string): string[] {
  const o = r.offer, price = o.finalPrice != null ? won(o.finalPrice)
    : o.priceBandLow != null && o.priceBandHigh != null ? `희망 ${o.priceBandLow.toLocaleString('ko-KR')}~${won(o.priceBandHigh)}` : '';
  const x = kind === '상장' ? r.results.retailCompetition : r.results.institutionalCompetition;
  const comp = x != null ? `${kind === '상장' ? '일반' : '기관'} ${fmtComp(x)}` : '';
  return [MARKET_LABEL[r.market], trackLabel(r), price, comp, leadBrokers(r)[0]].filter((t): t is string => !!t);
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
/** 최근 7일 안에 수집에서 일정이 옮겨진 회사 표시 (마우스를 올리면 무엇이 바뀌었는지) */
function ChangedTag({ list }: { list?: ScheduleChange[] }) {
  if (!list?.length) return null;
  return <em className={s.changed} data-testid="sched-changed" title={`최근 일정 변경: ${list.map(changeText).join(', ')}`}>일정 변경</em>;
}

function WeekSchedule({ rows, today, changes = {} }: { rows: IpoRecord[]; today: string; changes?: Record<string, ScheduleChange[]> }) {
  const days = weekSchedule(rows, today);
  const byId = new Map(rows.map(r => [r.id, r]));
  return (
    <div data-testid="week" className={s.weekTop}>
      <h3 className={s.asideTitle}>이번 주 일정</h3>
      <div className={s.sched}>
        {days.map(d => (
          <div key={d.date} className={`${s.day} ${d.date === today ? s.today : ''}`} data-today={d.date === today ? '' : undefined}>
            <div className={s.d}>{Number(d.date.slice(8))}<small>{DOW[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</small></div>
            <ul>
              {d.events.length === 0 ? <li className={s.none}>일정 없음</li> : d.events.map((e, i) => (
                <li key={i}><Link href={`/company/${e.id}/`} className={s.evLink}><em className={s.evKind} data-kind={e.kind} data-testid="ev-kind">{e.kind}</em><b>{e.name}</b></Link><ChangedTag list={changes[e.id]} />{byId.get(e.id) && <small data-testid="ev-info" className={s.evInfo}>{eventInfo(byId.get(e.id)!, e.kind).map((t, j) => <span key={j}>{t}</span>)}</small>}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** IPO 관련 최신 뉴스 (Google 뉴스 검색, 수집할 때마다 새로) */
/** IPO 뉴스: 정책 변동·대형 IPO 기사가 먼저 (순서는 rankNews). 처음 8개, 더보기마다 10개씩 */
/** 홈 오른쪽 뉴스: 정책 기사는 '정책 뉴스' 칸에 따로, 나머지는 'IPO 뉴스' */
function News({ items, feed }: { items: RankedNews[]; feed: RankedNews[] }) {
  const policy = items.filter(n => n.tag === '정책'), ipo = items.filter(n => n.tag !== '정책');
  // 정책·규제 기사가 없으면 금융당국·거래소 최근 소식을 대신 보여 준다
  const shownPolicy = policy.length ? policy : [...feed].sort((x, y) => y.published.localeCompare(x.published));
  return <>
    {ipo.length > 0 && <NewsBox title="IPO 뉴스" testId="news" items={ipo} first={8} showTag />}
    {shownPolicy.length > 0 ? <NewsBox title="정책 뉴스" testId="policy-news" items={shownPolicy} first={8} showTag={false} />
      : <div className={s.news} data-testid="policy-news"><h3 className={s.asideTitle}>정책 뉴스</h3>
          <p className={s.newsEmpty}>최근 정책·규제 기사가 없습니다. 지난 기사는 <Link href="/policy/">정책·규제</Link>에서 볼 수 있습니다.</p></div>}
  </>;
}

function NewsBox({ title, testId, items, first, showTag }: { title: string; testId: string; items: RankedNews[]; first: number; showTag: boolean }) {
  const [shown, setShown] = useState(first);
  return (
    <div className={s.news} data-testid={testId}>
      <h3 className={s.asideTitle}>{title}</h3>
      <ul>
        {items.slice(0, shown).map(n => (
          <li key={n.url}>
            <a href={n.url} target="_blank" rel="noreferrer">{showTag && n.tag && <em className={s.newsTag} data-testid="news-tag">{n.tag}</em>}{n.title}</a>
            <MetaLine parts={[n.source, fmtMD(toKstDate(n.published))]} />
          </li>
        ))}
      </ul>
      {shown < items.length && <button type="button" className={s.newsMore} onClick={() => setShown(shown + 10)}>더보기 ({items.length - shown}건 더)</button>}
    </div>
  );
}

function Facts({ rows, filter, today }: { rows: IpoRecord[]; filter: Filter; today: string }) {
  // 기간은 그 일이 일어난 날로 거른다: 청구는 청구일, 심사는 결과일, 공모·수익률은 상장일 (작년에 청구해 올해 상장한 회사도 올해에)
  const inP = (d?: string) => !!d && d >= filter.from && d <= filter.to && d <= today;
  const listed = rows.filter(r => inP(r.dates.listing));
  const gen = listed.filter(r => r.listingType === 'general');   // 경쟁률·수익률은 통계 화면과 같이 일반 상장만
  const reviewed = rows.filter(r => r.reviewOutcome && inP(r.dates.reviewResult));
  const decided = reviewed.length;
  const avgDays = avgReviewDays(reviewed);
  const ret = avgFirstDayReturn(gen);
  const rates = outcomeRates(reviewed);
  const median = (xs: number[]) => { const v = [...xs].sort((a, b) => a - b), m = v.length >> 1; return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null; };
  const nums = (xs: (number | undefined | null)[]) => xs.filter((x): x is number => x != null);
  const retail = median(nums(gen.map(r => r.results.retailCompetition)));
  const locks = nums(gen.map(r => r.results.lockupRatio));
  const firsts = nums(gen.map(r => returnOf(r, r.prices.firstDayClose)));
  const filed = rows.filter(r => inP(r.dates.preReviewFiled)).length;
  const period = `${filter.from.slice(0, 7).replace('-', '.')} – ${filter.to.slice(0, 7).replace('-', '.')}`;
  const f = (label: string, value: ReactNode, sub?: string, cls?: string) => (
    <div className={s.fact} data-testid="fact"><span>{label}</span><b className={cls}>{value}{sub && <small>{sub}</small>}</b></div>
  );
  return (
    <div className={s.facts} data-testid="facts">
      <h3 className={s.asideTitle}>시장 숫자 <small>{period}</small></h3>
      <div className={s.factGrid}>
        {f('예비심사 청구', filed, '곳')}
        {f('평균 심사 기간', avgDays == null ? DASH : Math.round(avgDays), avgDays == null ? undefined : '일')}
        {f('심사 승인률', decided ? fmtPct(rates.approved) : DASH, decided ? `${decided}곳 중` : undefined)}
        {f('미승인·철회율', decided ? `${fmtPct(rates.rejected)}, ${fmtPct(rates.withdrawn)}` : DASH)}
        <div className={s.fact} data-testid="fact"><span>기관경쟁률 중간값</span><b data-testid="fact-competition">{fmtComp(medianInstitutionalCompetition(gen))}</b></div>
        {f('일반청약 경쟁률 중간값', fmtComp(retail))}
        {f('확약 비율 평균', locks.length ? fmtPct(locks.reduce((a, b) => a + b, 0) / locks.length) : DASH)}
        {f('밴드 상단 이상 확정', fmtPct(aboveBandRatio(gen)))}
        {f('공모금액 합계', fmtKrwBig(totalOfferAmount(listed)))}
        {f('상장', listed.length, '곳')}
        {f('상장 첫날 평균 (종가)', fmtSignedPct(ret), undefined, ret != null && ret >= 0 ? s.up : s.down)}
        {f('첫날 공모가 아래 마감', firsts.length ? fmtPct(firsts.filter(x => x < 0).length / firsts.length) : DASH, firsts.length ? `${firsts.length}곳 중` : undefined)}
      </div>
      <p className={s.note}>위 필터(시장·유형·기간)를 따릅니다. 청구는 청구일, 심사는 결과가 나온 날, 상장은 상장일로 셉니다. 경쟁률·확약·밴드·첫날 숫자는 일반 상장만.</p>
    </div>
  );
}
