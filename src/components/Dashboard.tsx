'use client';
import { pickFrom } from '@/lib/pick';
import { MetaLine } from './MetaLine';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { HomePricing } from './HomePricing';
import { HomeExtras, TempMini } from './HomeExtras';
import { BID_PARTS, bidsOf } from './BidMix';
import { StackBar, share } from './StackBar';
import { FitLine } from './FitLine';
import { MarketTag, TypeTag, hasTypeTag } from './MarketTag';
import { latestFinancials } from '@/lib/financials';
import { reviewKey } from '@/lib/review-days';
import { leadBrokers } from '@/lib/brokers';
import type { Filter, IpoRecord, ListingType, Market, Meta, Stage } from '@/lib/types';
import type { RankedNews } from '@/lib/news-rank';
import { useFold } from './useFold';
import { offerMarketCap } from '@/lib/market-cap';
import { floatNow, manShares, type DayOneFloat } from '@/lib/float';
import { mobileKey, offerSteps, sinceApproval, spanYMD } from '@/lib/mobile-key';
import { applyFilter, avgReviewDays, outcomeRates, medianInstitutionalCompetition,
  aboveBandRatio, totalOfferAmount, avgFirstDayReturn } from '@/lib/stats';
import { onePerTopic } from '@/lib/policy-filter';
import { SlideLine } from './SlideLine';
import { useTween } from './useTween';
import { Roll, RollNumber } from './RollNumber';
import { approvalOf, currentStage, recentResult } from '@/lib/stage';
import { boardWeek, isSunday, nextWeek, todayHeadline } from '@/lib/headline';
import { ALL_TYPES } from '@/lib/yearly';
import { DASH, MARKET_LABEL, TYPE_LABEL, breakName, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtMD, fmtYMD, fmtKrwBig, fmtMil, bandPosition, returnOf, valuationText, postponedText, shortDates } from '@/lib/format';
import { toKstDate, daysBetween, weekStartOf, openYear } from '@/lib/dates';
import { SiteNav } from './SiteNav';
import { changeText, type ScheduleChange } from '@/lib/schedule-changes';
import { useUrlState } from '@/lib/url-state';
import s from './dashboard.module.css';
import x from './homeextras.module.css';

const MARKETS: Market[] = ['KOSPI', 'KOSDAQ', 'KONEX'];
const TYPES: ListingType[] = ['general', 'spac', 'reit', 'transfer', 'spac_merger', 'relisting'];
/** 처음 켜 둘 유형: 사이트 전체가 같다 (전체) */
const DEFAULT_TYPES: ListingType[] = ALL_TYPES;
/** 공모 대기 회사의 승인 효력: 남은 날, 6개월을 넘겼으면 연장 여부 */
const approvalText = (r: IpoRecord, today: string) => {
  const a = approvalOf(r, today);
  return !a ? ' ' : a.state === 'extended' ? '효력 연장' : a.state === 'checking' ? '6개월 지남, 확인 중' : `만료 ${fmtYMD(a.until)}, D-${daysBetween(today, a.until)}`;
};
const START = '2016-01-01';
/** 홈은 올해 것만 보여 준다 (기간 고르기 없음, 지난 해는 상장기업 리스트에서) */
const yearStart = (today: string) => `${today.slice(0, 4)}-01-01`;

// ---------- 필터 ↔ URL ----------
function readFilter(today: string): Filter {
  const q = new URLSearchParams(window.location.search);
  const list = <T extends string>(k: string, all: T[], def: T[] = all) => { const v = q.get(k); return v === null ? def : (v.split(',').filter(x => (all as string[]).includes(x)) as T[]); };
  return { markets: list('markets', MARKETS), types: list('types', TYPES, DEFAULT_TYPES), from: yearStart(today), to: today };
}
function writeFilter(f: Filter, today: string) {
  const q = new URLSearchParams(window.location.search);   // 고른 단계(stage)는 그대로 둔다
  q.delete('markets'); q.delete('types');
  if (f.markets.length !== MARKETS.length) q.set('markets', f.markets.join(','));
  if (f.types.length !== DEFAULT_TYPES.length || !DEFAULT_TYPES.every(t => f.types.includes(t))) q.set('types', f.types.join(','));
  const qs = q.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
}

// ---------- 화면 ----------
export function Dashboard({ records, meta, today: buildToday, news = [], policyFeed = [], themes = {}, changes = {}, floats = {}, usualReview = {} }: { usualReview?: Record<string, number>; floats?: Record<string, DayOneFloat>; records: IpoRecord[]; meta: Meta; today: string; news?: RankedNews[]; policyFeed?: RankedNews[]; themes?: Record<string, string[]>; changes?: Record<string, ScheduleChange[]> }) {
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
      setFilter(f => ({ ...f, from: yearStart(now), to: now }));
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

  // 진행 중인 회사(파이프라인·이번 주 일정·진행 중/예비심사 목록)는 기간과 상관없이 시장·유형만 거른다
  const live = useMemo(() => applyFilter(records, { ...filter, from: START, to: today }), [records, filter, today]);
  // 맨 위 문구는 오늘이 실제 일정(시작~끝) 안에 드는 회사만 센다 (수요예측 끝나고 청약 기다리는 회사는 빼기)
  const within = (a?: string, b?: string) => !!a && a <= today && today <= (b ?? a);
  const inDemand = live.filter(r => within(r.dates.demandForecastStart, r.dates.demandForecastEnd));
  const inSub = live.filter(r => within(r.dates.subscriptionStart, r.dates.subscriptionEnd));
  const waiting = live.filter(r => currentStage(r, today) === 'approved' && !!approvalOf(r, today)).length;
  const head = todayHeadline(live, today, waiting), next = nextWeek(live, today), { later } = boardWeek(live, today), sunday = isSunday(today), ended = sunday ? '지난주' : '이번 주';
  // 월요일부터 오늘까지의 변화 (일요일에는 끝난 주라 '지난주'로 부른다)
  const monday = weekStartOf(today);
  const inWeek = (d?: string) => !!d && d >= monday && d <= today;
  const pickOf = (f: (r: IpoRecord) => boolean) => live.filter(f).map(r => r.id);
  // 평일에는 큰 제목이 이번 주 상장을 이미 말하므로 상장은 일요일에만 쓴다
  const week: [string, Focus['tab'], string, string[]][] = [
    ...(sunday ? [['지난주 상장', 'listed', '상장', pickOf(r => inWeek(r.dates.listing))] as [string, Focus['tab'], string, string[]]] : []),
    [sunday ? '청구' : '이번 주 신규 청구', 'review', '신규 청구', pickOf(r => inWeek(r.dates.preReviewFiled))],
    ['승인', 'result', '승인', pickOf(r => r.reviewOutcome === 'approved' && inWeek(r.dates.reviewResult))],
    ['미승인·철회', 'result', '미승인·철회', pickOf(r => (r.reviewOutcome === 'rejected' || r.reviewOutcome === 'withdrawn') && inWeek(r.dates.reviewResult))],
  ];
  const range = (a?: string, b?: string) => (a ? `${fmtMD(a)}${b && b !== a ? `~${fmtMD(b)}` : ''}` : '');

  return (
    <>
      <SiteNav current="home" />
      <div className={s.wrap} data-boxes="">
        <div className={s.heroTop} data-stick=""><LastUpdated meta={meta} /><TempMini records={records} today={today} /><FilterBar filter={filter} onChange={update} /></div>
        <section className={s.hero}>
          <FitLine min={20}>{head.map((p, i) => {
            const inner = p.em ? <em>{p.text}</em> : p.text;
            const click = p.ids ? () => open({ tab: /수요예측/.test(p.text) ? 'demand_forecast' : /청약/.test(p.text) ? 'subscription' : undefined, pick: { label: `${p.em ? '오늘' : '이번 주'} ${p.text.replace(/^\d+곳 /, '')}`, ids: p.ids! } }) : p.waiting ? () => open({ tab: 'waiting' }) : undefined;
            return <span key={i}>{click ? <button type="button" className={s.headLink} data-cursor="목록 보기" onClick={click}>{inner}</button> : inner}{p.after}{p.after?.endsWith(',') && <br className={s.brPhone} data-phone-break="" />}</span>;
          })}</FitLine>
          {(inDemand.length > 0 || inSub.length > 0) && (
            <div className={s.heroNow} data-testid="hero-now">
              {inDemand.length > 0 && <div><span className={s.heroKind}>수요예측</span>{inDemand.map(r => (
                <Link key={r.id} href={`/company/${r.id}/`}>{r.name}<small>{range(r.dates.demandForecastStart, r.dates.demandForecastEnd)}</small></Link>))}</div>}
              {inSub.length > 0 && <div><span className={s.heroKind}>청약</span>{inSub.map(r => (
                <Link key={r.id} href={`/company/${r.id}/`}>{r.name}<small>{range(r.dates.subscriptionStart, r.dates.subscriptionEnd)}</small></Link>))}</div>}
            </div>
          )}
          <p data-testid="hero-week">{week.map(([text, tab, label, ids], i) => <Fragment key={label}>{i > 0 && ', '}{ids.length ? <button type="button" className={s.link} data-cursor="목록 보기" onClick={() => open({ tab, pick: { label: `${ended} ${label}`, ids } })}>{text} {ids.length}곳</button> : `${text} 0곳`}</Fragment>)}</p>
          {later && next.every(([, ids]) => !ids.length) ? <p className={s.next} data-testid="hero-next">다음 일정은 <Link className={s.link} href={`/company/${later.id}/`}>{fmtYMD(later.date)} {later.name} {later.kind}</Link></p> : <p className={s.next} data-testid="hero-next">다음 주 {next.map(([k, ids], i) => { const label = k === '상장' ? '상장 예정' : k, text = `${label} ${ids.length}곳`; return (
            <Fragment key={k}>{i > 0 && ', '}{ids.length ? <button type="button" className={s.link} data-cursor="목록 보기" onClick={() => open({ tab: STAGE_OF[k], pick: { label: `다음 주 ${label}`, ids } })}>{text}</button> : text}</Fragment>); })}</p>}
        </section>
        <Pipeline rows={live} today={today} onPick={open} />
        <WeekSchedule rows={live} today={today} changes={changes} />
        <section className={`${s.main} ${x.page}`}>
          <div ref={listRef} className={s.listAnchor}><CompanyList note={`${fmtYMD(today)} 현재`} live={live} today={today} focus={focus} setFocus={setFocus} themes={themes} changes={changes} floats={floats} usualReview={usualReview} /></div>
          <div className={x.stack}>
            <HomeExtras records={records} today={today} />
            <HomePricing rows={live} today={today} onPick={(label, ids) => open({ tab: 'listed', pick: { label, ids } })} />
          </div>
          <Trend rows={live} today={today} />
          <Facts rows={live} filter={openYear(today) < Number(today.slice(0, 4)) ? { ...filter, from: `${openYear(today)}-01-01`, to: `${openYear(today)}-12-31` } : filter} today={today} />
          <HomeWatch rows={live} today={today} />
          <div className={s.bottom}>
            <News items={news} feed={policyFeed} />
          </div>
          <p className={s.pcOnlyNote}>단계별 숫자, 필터, 그래프는 PC 화면에서 볼 수 있습니다.</p>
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
      마지막 갱신 {shortDates(kst)} (KST)
      {failed.length > 0 && <span className={s.warn}>, 일부 출처 수집 실패({failed.join(', ')}) — 이전 데이터 표시 중</span>}
    </div>
  );
}

/** 다음 주 일정에서 고른 회사들이 지금 있는 단계. 상장한 회사의 칸(공모가 대비)으로 보이지 않게 그 단계의 틀로 연다 */
const STAGE_OF = { 수요예측: 'filed', 청약: 'demand_forecast', 상장: 'listing_scheduled' } as const;
/** 목록 좁히기: 탭 이동(tab), 또는 특정 회사들만(pick: 이번 주 신규 청구 등, tab 모양으로 보여 줌) */
type Focus = { tab?: string; pick?: { label: string; ids: string[] } };

/** 위 숫자 줄: 아래 탭(PC)과 같은 항목·같은 숫자. 누르면 그 탭이 열린다.
    연초에 올해 것이 아직 0곳이면 밑에 작년 숫자를 적고, 누르면 작년 회사만 연다 */
function Pipeline({ rows, today, onPick }: { rows: IpoRecord[]; today: string; onPick: (f: Focus) => void }) {
  const sub = (key: string, xs: IpoRecord[]): string => {
    const last = (ds: (string | undefined)[]) => { const e = ds.filter(Boolean).sort().at(-1); return e ? `~${fmtMD(e)}` : ''; };
    switch (key) {
      case 'result': return xs.length ? `최근\u00a03개월, 승인\u00a0${xs.filter(r => r.reviewOutcome === 'approved').length}곳` : '최근 3개월';
      case 'demand_forecast': return last(xs.map(r => r.dates.demandForecastEnd));
      case 'subscription': return last(xs.map(r => r.dates.subscriptionEnd));
      case 'listing_scheduled': { const d = xs.map(r => r.dates.listing).filter((x): x is string => !!x && x >= today).sort()[0]; return d ? `${fmtMD(d)} 첫 상장` : ''; }
      case 'listed': return `${today.slice(0, 4)}년, ${Number(today.slice(5, 7))}월 ${xs.filter(r => r.dates.listing!.slice(0, 7) === today.slice(0, 7)).length}곳`;
      default: return '';
    }
  };
  return (
    <section className={s.flow} data-testid="pipeline">
      {TABS.filter(t => t.only !== 'phone').map(t => { const xs = tabRows(t, rows, today), old = xs.length ? [] : lastYearRows(t, rows, today), label = `${openYear(today)}년 ${t.label}`; return (
        <div key={t.key} className={(t.key === 'demand_forecast' || t.key === 'subscription') && xs.length ? s.hot : undefined}>
          <button type="button" data-testid={`stage-${t.key}`} className={s.stageBtn} onClick={() => onPick({ tab: t.key })} data-cursor="목록 보기">
            <span>{t.label}</span><b><RollNumber>{`${xs.length}`}</RollNumber><small>곳</small></b>{!old.length && <i>{sub(t.key, xs) || ' '}</i>}
          </button>
          {old.length > 0 && <button type="button" className={s.lastYear} data-testid="last-year" aria-label={`${label} ${old.length}곳 보기`} data-cursor="목록 보기" onClick={() => onPick({ tab: t.key, pick: { label, ids: old.map(r => r.id) } })}>{openYear(today)}년 {old.length}곳</button>}
        </div>
      ); })}
    </section>
  );
}

/** 드롭다운: 시장·유형, 화면 맨 위 (모든 숫자가 따른다). 기본값에서 바꾼 칸은 빨갛게, 한 번에 하나만 열린다 */
function FilterBar({ filter, onChange }: { filter: Filter; onChange: (f: Filter) => void }) {
  const [open, setOpen] = useState<'' | 'market' | 'type'>('');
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
  const drop = (key: 'market' | 'type', label: string, text: string, changed: boolean, body: ReactNode) => (
    <div className={s.dd}>
      <button type="button" data-cursor="고르기" aria-expanded={open === key} data-changed={changed ? '' : undefined} onClick={() => setOpen(open === key ? '' : key)}><em>{label}</em>{text}</button>
      {open === key && <div className={s.ddMenu} role="group" aria-label={label} data-list="">{body}<p className={s.ddFoot}>여러 개 고를 수 있습니다</p></div>}
    </div>
  );
  return (
    <div className={`${s.drops} ${s.dropsTop}`} ref={box} data-testid="filter-top">
      {drop('market', '시장', mkText, filter.markets.length !== MARKETS.length,
        MARKETS.map(m => chip(filter.markets.includes(m), MARKET_LABEL[m], () => onChange({ ...filter, markets: pickFrom(MARKETS, filter.markets, m) }))))}
      {drop('type', '유형', tyText, filter.types.length !== DEFAULT_TYPES.length || DEFAULT_TYPES.some(t => !filter.types.includes(t)),
        TYPES.map(t => chip(filter.types.includes(t), TYPE_LABEL[t], () => onChange({ ...filter, types: pickFrom(DEFAULT_TYPES, filter.types, t) }))))}
    </div>
  );
}

/** 홈의 단계 항목. PC는 8개, 휴대폰은 신고서 제출~상장 예정을 '공모 진행' 하나로 묶어 5개. inYear: 그 날짜가 올해인 것만 */
interface Tab { key: string; label: string; hint?: string; stages: Stage[]; only?: 'pc' | 'phone'; inYear?: (r: IpoRecord) => string | undefined; keep?: (r: IpoRecord, today: string) => boolean; sort: (r: IpoRecord, today: string) => string; asc?: boolean }
const nextDay = (r: IpoRecord, today: string) => r.dates.subscriptionStart ?? r.dates.demandForecastStart ?? r.dates.listing ?? (r.merger?.merged && r.merger.merged < today ? '9' : r.merger?.merged) ?? r.dates.registrationFiled ?? '';
const NOW: Stage[] = ['filed', 'demand_forecast', 'subscription', 'listing_scheduled'];
const TABS: Tab[] = [
  { key: 'review', label: '예비심사 중', stages: ['pre_review'], sort: r => r.dates.preReviewFiled ?? '' },
  { key: 'result', label: '심사 결과', hint: '최근 3개월 안에 나온 승인·미승인·철회', stages: Object.keys(STAGE_LABEL) as Stage[], keep: recentResult, sort: r => r.dates.reviewResult ?? '' },
  { key: 'waiting', label: '공모 대기', hint: '승인 후 신고서 전 (승인 효력 6개월, 연장 포함)', stages: ['approved'], keep: (r, today) => !!approvalOf(r, today), sort: r => r.dates.reviewResult ?? '' },
  { key: 'now', label: '공모 진행', hint: '신고서 제출부터 상장 전까지', only: 'phone', stages: NOW, sort: nextDay, asc: true },
  ...NOW.map((st): Tab => ({ key: st, label: STAGE_LABEL[st], only: 'pc', stages: [st], sort: st === 'listing_scheduled' ? r => r.dates.listing ?? '9' : nextDay, asc: true })),
  { key: 'listed', label: '상장', stages: ['listed'], inYear: r => r.dates.listing, sort: r => r.dates.listing ?? '' },
];
/** 한 항목에 드는 회사. 상장은 올해 것만, 심사 결과는 지금 단계와 상관없이 최근 3개월 것 (해가 바뀌어도 비지 않는다) */
const tabRows = (t: Tab, rows: IpoRecord[], today: string) => rows.filter(r => {
  if (!t.stages.includes(currentStage(r, today)) || (t.keep && !t.keep(r, today))) return false;
  const d = t.inYear?.(r);
  return !t.inYear || (!!d && d >= yearStart(today) && d <= today);
});

/** 3월까지는 올해 상장이 적으니 작년 회사를 목록에 이어 보인다. 건수는 올해 것만 센다 */
const lastYearRows = (t: Tab, rows: IpoRecord[], today: string) => {
  const y = openYear(today);
  return t.inYear && `${y}` < today.slice(0, 4) ? rows.filter(r => t.stages.includes(currentStage(r, today)) && !!t.inYear!(r)?.startsWith(`${y}-`)) : [];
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

function CompanyList({ note, live, today, focus, setFocus, themes, changes, floats, usualReview }:
  { usualReview: Record<string, number>; floats: Record<string, DayOneFloat>; note?: string; live: IpoRecord[]; today: string; focus: Focus | null; setFocus: (f: Focus | null) => void; themes: Record<string, string[]>; changes: Record<string, ScheduleChange[]> }) {
  // 표에 쓰인 가장 최근 종가의 날짜 (KIND 최근거래일)
  const priceDay = live.reduce((a, r) => (r.prices.latest != null && (r.prices.latestDate ?? '') > a ? r.prices.latestDate! : a), '');
  // 처음에는 상장 (연초에는 작년 상장이 이어진다). 보일 곳이 하나도 없으면 진행 중인 단계를 연다
  const [firstTab] = useState(() => { const x = TABS.find(k => k.key === 'listed')!; return tabRows(x, live, today).length || lastYearRows(x, live, today).length ? 'listed' : 'now'; });
  const [tab, setTab] = useUrlState('stage', firstTab, { keep: true, ok: k => TABS.some(x => x.key === k) });
  // 요약 줄의 숫자: 해당 탭으로 바꾼다
  useEffect(() => { if (focus?.tab) { setTab(focus.tab); if (!focus.pick) setFocus(null); } }, [focus, setFocus]);
  // PC에는 '공모 진행'이 없으니 회사가 있는 가장 가까운 단계를 연다. 휴대폰 너비로 바뀌면 다시 '공모 진행'으로
  const liveRef = useRef(live);
  useEffect(() => { liveRef.current = live; });
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 961px)');
    const fit = () => setTab(k => {
      if (mq.matches && k === 'now') return ([...NOW].reverse().find(st => tabRows(TABS.find(x => x.key === st)!, liveRef.current, today).length) ?? 'filed');
      return !mq.matches && (NOW as string[]).includes(k) ? 'now' : k;
    });
    fit(); mq.addEventListener('change', fit);
    return () => mq.removeEventListener('change', fit);
  }, [today]);
  const [limit, setLimit] = useUrlState('rows', 10, { keep: true, ok: n => n >= 10 && n <= 1000 });   // 더 보기: 20곳, 그다음부터 50곳씩
  const t = TABS.find(x => x.key === tab)!;
  const pk = focus?.pick;
  const vt = (NOW as string[]).includes(tab) ? 'now' : tab;   // 칸 구성은 공모 진행 네 단계가 모두 같다
  const rv = vt === 'review' || vt === 'result' || vt === 'waiting';
  const fl = tab === 'filed' && !pk;   // 신고서 제출: 경쟁률·신청가격·확정가는 아직 있을 수 없어 공모 예정과 두 일정을 보인다
  const pl = rv || fl;
  const hd = rv;   // 신고서를 내기 전 단계(공모 대기까지): 트랙을 아직 알 수 없어 트랙 칸이 없다
  const df = tab === 'demand_forecast' && !pk;   // 수요예측: 일반경쟁률은 청약 뒤에, 신청가격은 끝난 뒤에나 나오니 희망공모가와 두 일정을 보인다
  const sb = tab === 'subscription' && !pk;
  const ls = !pk && ['demand_forecast', 'subscription'].includes(tab);   // 상장예정일을 보이는 단계
  const cf = tab === 'listed' || !pk && ['subscription', 'listing_scheduled'].includes(tab);   // 공모가가 정해진 뒤의 탭: 시가총액이 먼저, 공모금액은 그 아래
  const ff = !rv;   // 신고서를 낸 뒤의 모든 탭: 첫날 유통물량
  const order = (a: IpoRecord, b: IpoRecord) => (t.asc ? 1 : -1) * t.sort(a, today).localeCompare(t.sort(b, today));
  const cur = (pk ? live.filter(r => pk.ids.includes(r.id)) : tabRows(t, live, today)).sort(order);
  const past = pk ? [] : lastYearRows(t, live, today).sort(order), list = [...cur, ...past];
  return (
    <div>
      {pk && (
        <div className={s.focus} data-testid="focus-chip">
          <b>{pk.label} {list.length}곳</b>
          <button type="button" onClick={() => setFocus(null)}>전체 보기</button>
        </div>
      )}
      <div className={s.tabRow}>
      <div className={s.tabs} role="tablist">
        {TABS.map(x => (
          <button key={x.key} role="tab" title={x.hint} data-only={x.only} aria-selected={!pk && x.key === tab} className={!pk && x.key === tab ? s.on : ''} onClick={() => { setTab(x.key); setFocus(null); setLimit(10); }}>
            {x.label} <small>{tabRows(x, live, today).length}</small>
          </button>
        ))}
        <SlideLine />
      </div>
      {note && <span className={s.yearNote} data-testid="tab-basis">{!pk && tab === 'listed' ? `${[...new Set([openYear(today), Number(today.slice(0, 4))])].join('~')}년에 상장한 곳` : !pk && tab === 'result' ? '최근 3개월에 나온 결과' : note}</span>}
      </div>
      {!rv && vt !== 'now' && vt !== 'waiting' && priceDay && <p className={s.basisPhone} data-testid="price-basis">공모가 대비는 {fmtYMD(priceDay)} 종가 기준, 최대 1거래일 지연</p>}
      {vt === 'review' && list.some(r => usualReview[reviewKey(r)]) && <p className={s.basisPhone} data-testid="usual-note">보통 심사 기간은 최근 1년 승인된 같은 유형의 가운데 값</p>}
      <div data-testid="list-head" className={`${s.listhead} ${pl ? s.rvList : ''} ${hd ? s.hdList : ''} ${fl ? s.flList : ''} ${df || sb ? s.dtList : ''} ${df ? s.dfList : ''} ${sb ? s.sbList : ''} ${ff ? s.ffList : ''}`}><span /><span>회사</span>{!hd && <span className={s.trackCol}>트랙</span>}<span className={`${s.r} ${s.finCol}`}>매출·순이익</span>{!fl && <span className={pl ? s.indCol : `${s.r} ${s.wide}`}>{pl ? '업종' : cf ? <>시가총액<small className={s.basis}>공모가 기준</small></> : '공모금액'}</span>}<span className={hd ? s.prodCol : s.r}>{hd ? '주요 제품' : pl ? '공모 예정' : '기관경쟁률'}</span>{!pl && !df && <span className={`${s.r} ${s.retailCol}`}>일반경쟁률</span>}{!pl && !df && <span className={`${s.r} ${s.bidCol}`}>기관 신청가격</span>}{!rv && <span className={`${s.r} ${s.valCol}`}>밸류에이션</span>}{!pl && <span className={`${s.r} ${s.priceCol}`}>확정공모가</span>}<span className={`${s.r} ${rv ? '' : vt === 'now' ? (fl || df ? '' : s.wide) : s.retCol}`}>{vt === 'waiting' ? '승인, 효력 만료' : vt === 'now' ? '희망공모가' : rv ? '청구일' : <>공모가 대비{priceDay && <small className={s.basis}>{fmtYMD(priceDay)} 종가<br />최대 1거래일 지연</small>}</>}</span>{(fl || df) && <><span className={s.r}>수요예측일</span><span className={s.r}>청약일</span></>}{sb && <span className={s.r}>청약일</span>}{ls && <span className={s.r}>상장예정일</span>}{ff && <span className={s.r}>첫날<br />유통물량</span>}<span className={s.c} data-align="center">단계</span></div>
      {list.length === 0 && <p className={s.empty}>해당 회사 없음</p>}
      {past.length > 0 && cur.length === 0 && <p className={s.yearNone} data-testid="year-none">{today.slice(0, 4)}년에 상장한 회사 아직 없음</p>}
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
          return (
            <Fragment key={r.id}>
            {past.length > 0 && i === cur.length && <li className={s.yearDivider} data-testid="year-divider">{openYear(today)}년 {t.label} {past.length}곳</li>}
            <li data-testid="company-row">
              <Link href={`/company/${r.id}/`} className={s.row}>
                <span className={s.rank}>{i < cur.length ? i + 1 : i - cur.length + 1}</span>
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
                {(() => { const k = mobileKey(r, vt, today); return (
                  <div className={s.mKey} data-testid="m-key" data-tone={k.tone}>{k.label ? <p><small>{k.label}</small> <b>{k.main}</b></p> : <b>{k.main}</b>}{k.sub && <span>{k.sub}{tab === 'listed' && r.offer.finalPrice != null && !bandPosition(r) && <span data-testid="m-cap">, 시총 {capText(r)}</span>}</span>}{k.more && <span>{k.more}</span>}{vt === 'now' && <PhoneCap r={r} />}{ff && vt !== 'now' && r.listingType === 'general' && <span>{tab === 'listed' && bandPosition(r) && <span data-testid="m-cap">시총 {capText(r)}, </span>}<span data-testid="m-float">첫날 유통 {floats[r.id] ? fmtPct(floats[r.id].pct, 1) : '미확인'}</span></span>}</div>); })()}
                <span className={`${s.pill} ${pill}`} data-testid="stage" data-tone={tone}>
                  {STAGE_LABEL[st]}{!rs && <ChangedTag list={changes[r.id]} />}{!rs && r.postponed && <em className={s.postponed} data-testid="postponed" title={`정정신고서로 일정 연기: ${postponedText(r)}`}>일정 연기</em>}{vt === 'waiting' && r.dates.preReviewFiled && r.dates.reviewResult
                    ? <small data-testid="review-days" title="예비심사 청구일부터 승인까지">청구 {daysBetween(r.dates.preReviewFiled, r.dates.reviewResult)}일 만에</small>
                    : when && <small>{when.trim()}</small>}{since && <small className={s.since}>{since}</small>}</span>
                <PhoneBar r={r} vt={vt} today={today} usual={usualReview[reviewKey(r)]} />
              </Link>
            </li>
            </Fragment>
          );
        })}
      </ul>
      {list.length > limit && <button type="button" className={s.more} onClick={() => setLimit(limit === 10 ? 20 : limit + 50)}>더 보기 ({list.length - limit}곳 남음)</button>}
      {tab === 'review' && list.length > 0 && <p className={s.reviewNote} data-testid="review-note">심사 결과를 기다리는 회사 전체입니다. {fmtYMD(list.map(r => r.dates.preReviewFiled ?? '').filter(Boolean).sort()[0])} 전에 청구한 회사는 모두 결과가 나와 여기에 없습니다.</p>}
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
  const ys = useTween([...avgFiled, ...avgApproved].map(n => 100 - (n / max) * 100));   // 평균 선도 막대와 함께 움직인다
  const line = (v: (number | null)[]) => v.map((y, i) => `${((i + 0.5) / 12) * 100},${y}`).join(' ');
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
                  <em data-anim="" style={{ bottom: `calc(${(n / max) * 100}% + 3px)` }}><Roll>{n || ''}</Roll></em>
                  <i data-kind={k} data-n={n} data-anim="" className={cls} style={{ height: `${(n / max) * 100}%` }} title={`${m} ${label} ${n}건`} />
                </div>
              ))}
            </div>
            <span>{Number(m.slice(5))}월</span>
          </div>
        ))}
        <svg className={s.avgLines} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {([['filed', ys.slice(0, 12), s.avFiled], ['approved', ys.slice(12), s.avApproved]] as const).map(([k, v, cls]) => (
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
    .map(r => ({ r, ap: approvalOf(r, today) })).filter(x => x.ap?.state === 'valid').map(x => ({ r: x.r, exp: x.ap!.until }))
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
  const comp = x != null ? `${kind === '상장' ? '일반경쟁률' : '기관경쟁률'} ${fmtComp(x)}` : '';
  return [MARKET_LABEL[r.market], trackLabel(r), price, leadBrokers(r)[0], comp].filter((t): t is string => !!t);
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
/** 최근 7일 안에 수집에서 일정이 옮겨진 회사 표시 (마우스를 올리면 무엇이 바뀌었는지) */
function ChangedTag({ list }: { list?: ScheduleChange[] }) {
  if (!list?.length) return null;
  return <em className={s.changed} data-testid="sched-changed" title={`최근 일정 변경: ${list.map(changeText).join(', ')}`}>일정 변경</em>;
}

function WeekSchedule({ rows, today, changes = {} }: { rows: IpoRecord[]; today: string; changes?: Record<string, ScheduleChange[]> }) {
  const { days } = boardWeek(rows, today);
  if (days.every(d => d.events.length === 0)) return null;   // 큰 제목이 이미 일정이 없다고 말한다 (사용자 결정, 2026-12-27)
  const byId = new Map(rows.map(r => [r.id, r]));
  return (
    <div data-testid="week" className={s.weekTop}>
      <h3 className={s.asideTitle}>이번 주 공모주 일정</h3>
      <div className={s.sched}>
        {days.map(d => (
          <div key={d.date} className={`${s.day} ${d.date === today ? s.today : ''}`} data-today={d.date === today ? '' : undefined}>
            <div className={s.d}>{Number(d.date.slice(8))}<small>{DOW[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</small>{d.date === today && <em className={s.todayMark}>오늘</em>}</div>
            <ul>
              {d.events.length === 0 ? <li className={s.none}>일정 없음</li> : d.events.map((e, i) => (
                <li key={i}><Link href={`/company/${e.id}/`} className={s.evLink}><em className={s.evKind} data-kind={e.kind} data-testid="ev-kind">{e.kind}</em><b>{e.name}</b></Link><ChangedTag list={changes[e.id]} />{byId.get(e.id) && <small data-testid="ev-info" className={s.evInfo}>{eventInfo(byId.get(e.id)!, e.kind).map((t, j) => <span key={j} className={t.includes('경쟁률') ? s.evComp : undefined}>{j === 1 && hasTypeTag(byId.get(e.id)!) ? <TypeTag r={byId.get(e.id)!} /> : t}</span>)}</small>}</li>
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
  const policy = onePerTopic(items.filter(n => n.tag === '정책')), ipo = items.filter(n => n.tag !== '정책');
  // 정책·규제 기사가 없으면 금융당국·거래소 최근 소식을 대신 보여 준다
  const shownPolicy = policy.length ? policy : [...feed].sort((x, y) => y.published.localeCompare(x.published));
  return <>
    {ipo.length > 0 && <NewsBox title="IPO 뉴스" testId="news" items={ipo} first={8} showTag />}
    {shownPolicy.length > 0 ? <NewsBox title="정책 뉴스" testId="policy-news" items={shownPolicy} first={8} showTag={false} />
      : <div className={s.news} data-testid="policy-news"><h3 className={s.asideTitle}>정책 뉴스</h3>
          <p className={s.newsEmpty}>최근 정책·규제 기사가 없습니다. 지난 기사는 <Link href="/policy/">정책·규제</Link>에서 볼 수 있습니다.</p></div>}
  </>;
}

/** 더 보기: 남은 수가 PC와 폰에서 다르면 화면에 맞는 단추만 보인다 */
function MoreButton({ left, text, className, onClick }: { left: { pc: number; phone: number }; text: (n: number) => string; className: string; onClick: () => void }) {
  if (left.pc === left.phone) return left.pc > 0 ? <button type="button" className={className} onClick={onClick}>{text(left.pc)}</button> : null;
  return <>
    {left.pc > 0 && <button type="button" data-on="pc" className={className} onClick={onClick}>{text(left.pc)}</button>}
    {left.phone > 0 && <button type="button" data-on="phone" className={className} onClick={onClick}>{text(left.phone)}</button>}
  </>;
}

function NewsBox({ title, testId, items, first, showTag }: { title: string; testId: string; items: RankedNews[]; first: number; showTag: boolean }) {
  const page = useFold(first, 3, 10), shown = page.shown;
  return (
    <div className={s.news} data-testid={testId}>
      <h3 className={s.asideTitle}>{title}</h3>
      <ul data-fold={page.fold}>
        {items.slice(0, shown).map(n => (
          <li key={n.url}>
            <a href={n.url} target="_blank" rel="noreferrer">{showTag && n.tag && <em className={s.newsTag} data-testid="news-tag">{n.tag}</em>}{n.title}</a>
            <MetaLine parts={[n.source, fmtMD(toKstDate(n.published))]} />
          </li>
        ))}
      </ul>
      <MoreButton className={s.newsMore} left={page.left(items.length)} onClick={page.more} text={n => `더보기 (${n}건 더)`} />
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
      <div className={s.factGrid}><Roll>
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
        {f('첫날 공모가 아래 마감', firsts.length ? fmtPct(firsts.filter(x => x < 0).length / firsts.length) : DASH, firsts.length ? `${firsts.length}곳 중` : undefined)}</Roll>
      </div>
      <p className={s.note}>위 필터(시장·유형·기간)를 따릅니다. 청구는 청구일, 심사는 결과가 나온 날, 상장은 상장일로 셉니다. 경쟁률·확약·밴드·첫날 숫자는 일반 상장만.</p>
    </div>
  );
}
