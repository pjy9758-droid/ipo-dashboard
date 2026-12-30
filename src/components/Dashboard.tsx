'use client';
import { byOutcome } from '@/lib/outcome-groups';
import { toggle } from '@/lib/pick';
import { PickAll } from './PickAll';
import { MetaLine } from './MetaLine';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { HomePricing } from './HomePricing';
import { HomeExtras, TempMini } from './HomeExtras';
import { FitLine } from './FitLine';
import { TypeTag, hasTypeTag } from './MarketTag';
import { reviewKey } from '@/lib/review-days';
import { leadBrokers } from '@/lib/brokers';
import type { Filter, IpoRecord, ListingType, Market, Meta, Stage } from '@/lib/types';
import type { RankedNews } from '@/lib/news-rank';
import { useFold } from './useFold';
import { type DayOneFloat } from '@/lib/float';
import { applyFilter, avgReviewDays, outcomeRates, totalOfferAmount } from '@/lib/stats';
import { onePerTopic } from '@/lib/policy-filter';
import { SlideLine } from './SlideLine';
import { useTween } from './useTween';
import { Roll, RollNumber } from './RollNumber';
import { approvalOf, currentStage, recentResult } from '@/lib/stage';
import { boardWeek, isSunday, nextWeek, nextWeekDays, todayHeadline } from '@/lib/headline';
import { ALL_TYPES } from '@/lib/yearly';
import { DASH, MARKET_LABEL, TYPE_LABEL, trackLabel, STAGE_LABEL, fmtComp, fmtPct, fmtMD, fmtYMD, fmtKrwBig, shortDates } from '@/lib/format';
import { toKstDate, daysBetween, weekStartOf, openYear } from '@/lib/dates';
import { SiteNav } from './SiteNav';
import { type ScheduleChange } from '@/lib/schedule-changes';
import { heroNews, markSeen, readSeen, writeSeen } from '@/lib/hero-seen';
import { useUrlState } from '@/lib/url-state';
import { ChangedTag, CompanyRows } from './CompanyRows';
import s from './dashboard.module.css';
import x from './homeextras.module.css';

const MARKETS: Market[] = ['KOSPI', 'KOSDAQ', 'KONEX'];
const TYPES: ListingType[] = ALL_TYPES;
/** 처음 켜 둘 유형: 사이트 전체가 같다 (전체) */
const DEFAULT_TYPES: ListingType[] = ALL_TYPES;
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

  // 이번 주·다음 주 숫자 중 이 사람이 아직 못 본 변화는 빨간 글씨와 점, 눌러서 확인하면 원래 색 (사용자 요청, 2026-12-30)
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => { const n = heroNews(records, today, readSeen()); writeSeen(n.known); setFresh(n.fresh); }, [records, today]);
  const freshOf = (label: string, ids: string[]) => { const names = new Set(records.filter(r => ids.includes(r.id)).map(r => r.name)); return fresh.filter(k => { const [l, n] = k.split('|'); return l === label && names.has(n); }); };
  const seen = (keys: string[]) => { if (!keys.length) return; writeSeen(markSeen(readSeen() ?? [], keys)); setFresh(f => f.filter(k => !keys.includes(k))); };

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
    ...(sunday ? [['상장', 'listed', '상장', pickOf(r => inWeek(r.dates.listing))] as [string, Focus['tab'], string, string[]]] : []),
    [sunday ? '청구' : '신규 청구', 'review', '신규 청구', pickOf(r => inWeek(r.dates.preReviewFiled))],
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
            const click = p.ids ? () => open({ tab: /수요예측/.test(p.text) ? 'demand_forecast' : /청약/.test(p.text) ? 'subscription' : live.some(r => p.ids!.includes(r.id) && currentStage(r, today) === 'listed') ? 'listed' : 'listing_scheduled', pick: { label: `${p.em ? '오늘' : '이번 주'} ${p.text.replace(/^\d+곳 /, '')}`, ids: p.ids! } }) : p.waiting ? () => open({ tab: 'waiting' }) : undefined;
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
          <div className={s.heroNums} data-testid="hero-nums">
            <div data-testid="hero-week"><strong>{ended}</strong>{week.map(([text, tab, label, ids]) => <HeroNum key={label} text={text} n={ids.length} fresh={freshOf(label, ids).length > 0}
              onClick={() => { seen(freshOf(label, ids)); open({ tab, pick: { label: `${ended} ${label}`, ids } }); }} />)}</div>
            {later && next.every(([, ids]) => !ids.length)
              ? <div data-testid="hero-next"><strong>다음 일정</strong> <Link className={`${s.link} ${s.heroLater}`} href={`/company/${later.id}/`}>{fmtYMD(later.date)} {later.name} {later.kind}</Link></div>
              : <div data-testid="hero-next"><strong>다음 주</strong>{next.map(([k, ids]) => { const label = k === '상장' ? '상장 예정' : k; return <HeroNum key={k} text={label} n={ids.length} fresh={freshOf(k, ids).length > 0}
                onClick={() => { seen(freshOf(k, ids)); open({ tab: STAGE_OF[k], pick: { label: `다음 주 ${label}`, ids } }); }} />; })}</div>}
          </div>
        </section>
        <WeekSchedule rows={live} today={today} changes={changes} />
        <Pipeline rows={live} today={today} onPick={open} />
        <section className={`${s.main} ${x.page}`}>
          <div ref={listRef} className={s.listAnchor}><CompanyList note={`${fmtYMD(today)} 현재`} live={live} today={today} focus={focus} setFocus={setFocus} themes={themes} changes={changes} floats={floats} usualReview={usualReview} /></div>
          <div className={x.stack}>
            <HomeExtras records={records} today={today} />
            <HomePricing rows={live} today={today} onPick={(label, ids) => open({ tab: 'listed', pick: { label, ids, deal: true } })} />
          </div>
          <Trend rows={live} today={today} onPick={(label, ids, month) => open({ tab: 'result', pick: { label, ids, month } })} />
          <HomeWatch rows={live} today={today}>
            <Facts rows={live} filter={openYear(today) < Number(today.slice(0, 4)) ? { ...filter, from: `${openYear(today)}-01-01`, to: `${openYear(today)}-12-31` } : filter} today={today} />
          </HomeWatch>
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
/** 맨 위 숫자 한 칸. 0은 빈 목록이라 누르지 못한다. 새로 바뀐 것은 항목과 숫자를 빨갛게, 점과 함께 */
function HeroNum({ text, n, fresh, onClick }: { text: string; n: number; fresh: boolean; onClick: () => void }) {
  const num = <b data-zero={n ? undefined : ''}>{n}</b>;
  return <>{' '}{n ? <button type="button" className={s.link} data-cursor="목록 보기" onClick={onClick}>{fresh ? <span className={s.fresh} data-fresh="">{text} {num}</span> : <>{text} {num}</>}</button> : <span>{text} {num}</span>}</>;
}
const STAGE_OF = { 수요예측: 'filed', 청약: 'demand_forecast', 상장: 'listing_scheduled' } as const;
/** 목록 좁히기: 탭 이동(tab), 또는 특정 회사들만(pick: 이번 주 신규 청구 등, tab 모양으로 보여 줌) */
type Focus = { tab?: string; pick?: { label: string; ids: string[]; deal?: boolean; month?: 'filed' | 'approved'; tabLike?: boolean } };   // month: 월별 그래프에서 연 한 달, tabLike: 연초에 올해 대신 여는 작년 목록 (탭처럼 최신순), deal: 분기 성적에서 연 목록 (휴대폰 줄에 첫날 수익률과 경쟁률)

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
          {old.length > 0 && <button type="button" className={s.lastYear} data-testid="last-year" aria-label={`${label} ${old.length}곳 보기`} data-cursor="목록 보기" onClick={() => onPick({ tab: t.key, pick: { label, tabLike: true, ids: old.map(r => r.id) } })}>{openYear(today)}년 {old.length}곳</button>}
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
        <><PickAll label="시장" look="" className={s.chip} all={MARKETS} cur={filter.markets} onPick={markets => onChange({ ...filter, markets })} />{MARKETS.map(m => chip(filter.markets.includes(m), MARKET_LABEL[m], () => onChange({ ...filter, markets: toggle(MARKETS, filter.markets, m) })))}</>)}
      {drop('type', '유형', tyText, filter.types.length !== DEFAULT_TYPES.length || DEFAULT_TYPES.some(t => !filter.types.includes(t)),
        <><PickAll label="유형" look="" className={s.chip} all={TYPES} cur={filter.types} onPick={types => onChange({ ...filter, types })} />{TYPES.map(t => chip(filter.types.includes(t), TYPE_LABEL[t], () => onChange({ ...filter, types: toggle(TYPES, filter.types, t) })))}</>)}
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
  const by = (r: IpoRecord) => (pk?.month === 'filed' ? r.dates.preReviewFiled ?? '' : t.sort(r, today)), order = (a: IpoRecord, b: IpoRecord) => (t.asc || (pk && !pk.tabLike) ? 1 : -1) * by(a).localeCompare(by(b), 'ko');
  const cur = (pk ? live.filter(r => pk.ids.includes(r.id)) : tabRows(t, live, today)).sort(order);
  const past = pk ? [] : lastYearRows(t, live, today).sort(order), list = [...cur, ...past];
  // 심사 결과가 섞인 목록은 묶음으로 나누고, 처음에 보이는 수도 묶음마다 센다 (승인이 많아도 미승인·철회가 숨지 않게)
  const split = tab === 'result' ? byOutcome(list, r => r.reviewOutcome) : [], many = split.length > 1;
  const shown = many ? split.flatMap(g => g.rows.slice(0, limit)) : list.slice(0, limit), groups = many ? split.map((g, i) => ({ label: g.label, total: g.rows.length, at: split.slice(0, i).reduce((n, x) => n + Math.min(limit, x.rows.length), 0) })) : [];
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
      {!rv && vt !== 'now' && vt !== 'waiting' && priceDay && <p className={s.basisPhone} data-testid="price-basis">{pk?.deal ? `공모가 대비 수익률, 현재는 ${fmtYMD(priceDay)} 종가 기준` : `공모가 대비는 ${fmtYMD(priceDay)} 종가 기준, 최대 1거래일 지연`}</p>}
      {vt === 'review' && list.some(r => usualReview[reviewKey(r)]) && <p className={s.basisPhone} data-testid="usual-note">보통 심사 기간은 최근 1년 승인된 같은 유형의 가운데 값</p>}
      <CompanyRows {...(many ? { list: shown, groups } : { list, curN: cur.length })} pastLabel={t.label} limit={many ? shown.length : limit} tab={tab} vt={vt} today={today} priceDay={priceDay} themes={themes} changes={changes} floats={floats} usualReview={usualReview} deal={pk?.deal} />
      {list.length > shown.length && <button type="button" className={s.more} onClick={() => setLimit(limit === 10 ? 20 : limit + 50)}>더 보기 ({list.length - shown.length}곳 남음)</button>}
      {!pk && tab === 'review' && list.length > 0 && <p className={s.reviewNote} data-testid="review-note">심사 결과를 기다리는 회사 전체입니다. {fmtYMD(list.map(r => r.dates.preReviewFiled ?? '').filter(Boolean).sort()[0])} 전에 청구한 회사는 모두 결과가 나와 여기에 없습니다.</p>}
    </div>
  );
}

/** 분기별 확정공모가 위치와 첫날 수익률 (참고 화면 02 방식) */
function Trend({ rows, today, onPick }: { rows: IpoRecord[]; today: string; onPick: (label: string, ids: string[], month: 'filed' | 'approved') => void }) {
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - i);
    months.push(d.toISOString().slice(0, 7));
  }
  const ofMonth = { filed: (m: string) => rows.filter(r => r.dates.preReviewFiled?.startsWith(m)), approved: (m: string) => rows.filter(r => r.reviewOutcome === 'approved' && r.dates.reviewResult?.startsWith(m)) };
  const nFiled = (m: string) => ofMonth.filed(m).length, nApproved = (m: string) => ofMonth.approved(m).length;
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
              {([['filed', filed[i], s.pFiled, '청구'], ['approved', approved[i], s.pApproved, '승인']] as const).map(([k, n, cls, label]) => {
                const bar = <><em data-anim="" style={{ bottom: `calc(${(n / max) * 100}% + 3px)` }}><Roll>{n || ''}</Roll></em>
                  <i data-kind={k} data-n={n} data-anim="" className={cls} style={{ height: `${(n / max) * 100}%` }} title={`${m} ${label} ${n}건`} /></>;
                return n ? <button key={k} type="button" className={s.pairCol} data-cursor="목록 보기" aria-label={`${Number(m.slice(5))}월 ${label} ${n}곳`}
                  onClick={() => onPick(`${m.slice(2, 4)}년 ${Number(m.slice(5))}월 ${label}`, ofMonth[k](m).map(r => r.id), k)}>{bar}</button> : <div key={k} className={s.pairCol}>{bar}</div>;
              })}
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

/** 메인 아래쪽 한 줄: 시장 숫자(children), 승인 효력 만료 임박(해당 회사가 있을 때만), 예비심사 장기 대기 */
function HomeWatch({ rows, today, children }: { rows: IpoRecord[]; today: string; children: ReactNode }) {
  const [all, setAll] = useState(false);
  const expiring = rows.filter(r => currentStage(r, today) === 'approved' && r.dates.reviewResult)
    .map(r => ({ r, ap: approvalOf(r, today) })).filter(x => x.ap?.state === 'valid').map(x => ({ r: x.r, exp: x.ap!.until }))
    .filter(x => x.exp >= today && daysBetween(today, x.exp) <= 60).sort((a, b) => a.exp.localeCompare(b.exp, 'ko'));
  const slow = rows.filter(r => currentStage(r, today) === 'pre_review' && r.dates.preReviewFiled)
    .map(r => ({ r, days: daysBetween(r.dates.preReviewFiled!, today) })).filter(x => x.days >= 90).sort((a, b) => b.days - a.days);
  const name = (r: IpoRecord) => <Link href={`/company/${r.id}/`} className={s.wName}>{r.name}</Link>;
  return (
    <div className={s.watch} data-testid="watch" data-three={expiring.length ? '' : undefined}>
      {children}
      {expiring.length > 0 && <section data-testid="watch-expiry" className={s.wCard}>
        <h3>승인 효력 만료 임박 <small>승인 후 신고서 전, 60일 안에 만료 {expiring.length}곳</small></h3>
        <ul>{expiring.map(({ r, exp }) => (
          <li key={r.id}>{name(r)}<span className={s.wDim}>승인 {fmtMD(r.dates.reviewResult!)}</span><b className={s.wWarn}>만료 {fmtMD(exp)}, D-{daysBetween(today, exp)}</b></li>
        ))}</ul>
      </section>}
      <section data-testid="watch-slow" className={s.wCard}>
        <h3>예비심사 장기 대기 <small>청구 후 90일 넘게 결과 없음 {slow.length}곳</small></h3>
        {slow.length ? <ul>{slow.slice(0, all ? undefined : 5).map(({ r, days }) => (
          <li key={r.id}>{name(r)}<span className={s.wDim}>청구 {fmtMD(r.dates.preReviewFiled!)}</span><b>{days}일째</b></li>
        ))}</ul> : <p className={s.wNone}>90일 넘게 기다리는 회사 없음</p>}
        {slow.length > 5 && <button type="button" className={`${s.more} ${s.wMore}`} aria-expanded={all} onClick={() => setAll(!all)}>{all ? '접기' : `더 보기 (${slow.length - 5}곳 남음)`}</button>}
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

/** 휴대폰, PC 모두 위아래로 돈다 (사용자 결정, 2026-12-30). 휴대폰 카드는 길고 화면에 꽉 차 원근을 약하게 준다: 세면 가까워진 쪽이 옆으로 넘친다 */
const turnTo = (deg: number) => `perspective(${window.innerWidth > 960 ? window.innerWidth * 3 : 12000}px) rotateX(${deg}deg)`;
function WeekSchedule({ rows, today, changes = {} }: { rows: IpoRecord[]; today: string; changes?: Record<string, ScheduleChange[]> }) {
  const [pick, setPick] = useState<Week | null>(null);
  const front = useRef<HTMLDivElement>(null), from = useRef<{ h: number; side: number } | null>(null), turning = useRef<Animation | null>(null);
  const weeks = { now: boardWeek(rows, today).days, next: nextWeekDays(rows, today) };
  const count = (k: Week) => weeks[k].reduce((n, d) => n + d.events.length, 0);
  const on = pick ?? (count('now') ? 'now' : 'next'), other = on === 'now' ? 'next' : 'now';   // 이번 주가 비면 다음 주가 먼저 (사용자 결정, 2026-12-29)
  // 누르면 내용을 바로 바꾸고 새 면이 위아래로 한 번에 펴진다. 접혔다 펴지는 두 동작은 정신없어 뒤 절반만 남겼다. 상자 높이는 그 사이 이어 준다 (사용자 결정, 2026-12-30)
  useEffect(() => () => turning.current?.cancel(), []);
  useLayoutEffect(() => {
    const f = front.current, t = from.current; from.current = null;
    if (!t || !f) return;
    const a = f.animate([{ transform: turnTo(-t.side), height: `${t.h}px`, overflow: 'hidden' }, { transform: turnTo(0), height: `${f.offsetHeight}px`, overflow: 'hidden' }], { duration: window.innerWidth > 960 ? 450 : 700, easing: 'cubic-bezier(.3, .45, .3, 1)' });
    turning.current = a; a.onfinish = () => { turning.current = null; };
  }, [on]);
  if (!count('now') && !count('next')) return null;   // 큰 제목이 이미 일정이 없다고 말한다 (사용자 결정, 2026-12-27)
  const swap = () => {
    const f = front.current; if (turning.current) return;
    if (!f || typeof f.animate !== 'function') { setPick(other); return; }
    from.current = { h: f.offsetHeight, side: other === 'next' ? 90 : -90 }; setPick(other);
  };
  const card = (k: Week) => <WeekCard days={weeks[k]} week={k} rows={rows} today={today} changes={changes} more={<button type="button" className={s.weekSwap} onClick={swap}>
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 5.5h11M10 2.5l3 3-3 3M14 10.5H3M6 7.5l-3 3 3 3" /></svg>{WEEK[k === 'now' ? 'next' : 'now']} 보기</button>} />;
  return (
    <div data-testid="week" className={s.weekDeck}>
      <div ref={front} data-card="front" className={s.weekTop}>{card(on)}</div>
    </div>
  );
}

type Week = 'now' | 'next';
const WEEK = { now: '이번 주', next: '다음 주' } as const;
function WeekCard({ days, week, rows, today, changes, more }: { days: ReturnType<typeof nextWeekDays>; week: Week; rows: IpoRecord[]; today: string; changes: Record<string, ScheduleChange[]>; more: ReactNode }) {
  const byId = new Map(rows.map(r => [r.id, r]));
  return (
    <>
      <div className={s.weekHead}><h3 className={s.asideTitle}>{WEEK[week]} 공모주 일정</h3>{more}</div>
      {days.every(d => !d.events.length) ? <p className={s.weekNone}>{WEEK[week]} 공모 일정 없음</p> : <div className={s.sched}>
        {days.map(d => (
          <div key={d.date} className={`${s.day} ${d.date === today ? s.today : ''}`} data-today={d.date === today ? '' : undefined}>
            <div className={s.d}>{fmtMD(d.date)}<small>{DOW[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</small>{d.date === today && <em className={s.todayMark}>오늘</em>}</div>
            <ul>
              {d.events.length === 0 ? <li className={s.none}>일정 없음</li> : d.events.map((e, i) => (
                <li key={i}><Link href={`/company/${e.id}/`} className={s.evLink}><em className={s.evKind} data-kind={e.kind} data-testid="ev-kind">{e.kind}</em><b>{e.name}</b></Link><ChangedTag list={changes[e.id]} />{byId.get(e.id) && <small data-testid="ev-info" className={s.evInfo}>{eventInfo(byId.get(e.id)!, e.kind).map((t, j) => <span key={j} className={t.includes('경쟁률') ? s.evComp : undefined}>{j === 1 && hasTypeTag(byId.get(e.id)!) ? <TypeTag r={byId.get(e.id)!} /> : t}</span>)}</small>}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>}
    </>
  );
}

/** IPO 관련 최신 뉴스 (Google 뉴스 검색, 수집할 때마다 새로) */
/** IPO 뉴스: 정책 변동·대형 IPO 기사가 먼저 (순서는 rankNews). 처음 8개, 더보기마다 10개씩 */
/** 홈 오른쪽 뉴스: 정책 기사는 '정책 뉴스' 칸에 따로, 나머지는 'IPO 뉴스' */
function News({ items, feed }: { items: RankedNews[]; feed: RankedNews[] }) {
  const policy = onePerTopic(items.filter(n => n.tag === '정책')), ipo = items.filter(n => n.tag !== '정책');
  // 정책·규제 기사가 없으면 금융당국·거래소 최근 소식을 대신 보여 준다
  const shownPolicy = policy.length ? policy : [...feed].sort((x, y) => y.published.localeCompare(x.published, 'ko'));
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
  const reviewed = rows.filter(r => r.reviewOutcome && inP(r.dates.reviewResult));
  const decided = reviewed.length;
  const avgDays = avgReviewDays(reviewed);
  const rates = outcomeRates(reviewed);
  const filed = rows.filter(r => inP(r.dates.preReviewFiled)).length;
  const period = `${filter.from.slice(0, 7).replace('-', '.')} – ${filter.to.slice(0, 7).replace('-', '.')}`;
  const f = (label: string, value: ReactNode, sub?: string, cls?: string, base?: string) => (
    <div className={s.fact} data-testid="fact"><span>{label}{base && <small>{base}</small>}</span><b className={cls}>{value}{sub && <small>{sub}</small>}</b></div>
  );
  return (
    <div className={s.facts} data-testid="facts">
      <h3 className={s.asideTitle}>시장 숫자 <small>{period}</small></h3>
      <div className={s.factGrid}><Roll>
        {f('예비심사 청구', filed, '곳')}
        {f('평균 심사 기간', avgDays == null ? DASH : Math.round(avgDays), avgDays == null ? undefined : '일', undefined, '결과일 기준')}
        {f('심사 승인율', decided ? fmtPct(rates.approved) : DASH, decided ? `${decided}곳 중` : undefined, undefined, '결과일 기준')}
        {f('미승인·철회율', decided ? `${fmtPct(rates.rejected)}, ${fmtPct(rates.withdrawn)}` : DASH, undefined, undefined, '결과일 기준')}
        {f('공모금액 합계', fmtKrwBig(totalOfferAmount(listed)))}
        {f('상장', listed.length, '곳')}</Roll>
      </div>
      <p className={s.note}>위 필터(시장·유형)를 따릅니다. 청구는 청구일, 심사는 결과가 나온 날, 상장은 상장일로 셉니다. 그래서 청구한 해로 세는 통계와 승인율, 심사 기간이 다릅니다.</p>
    </div>
  );
}
