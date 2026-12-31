'use client';
import { filterOf, toggle } from '@/lib/pick';
import { PickAll } from './PickAll';
import { openYear } from '@/lib/dates';
import { withdrawWhy } from '@/lib/withdrawal';
import { MarketTag } from './MarketTag';
import { useMemo } from 'react';
import Link from 'next/link';
import type { IpoRecord, ListingType, Market } from '@/lib/types';
import { StackBar } from './StackBar';
import { bandMix } from '@/lib/pricing';
import { COLUMNS, DEFAULT_COLUMNS, listedRows, sortRows, averages, monthlyListings, reviewRows, REVIEW_KIND_LABEL, type ReviewRow } from '@/lib/listings';
import { leadBrokers, sortBrokerNames } from '@/lib/brokers';
import { ALL_TYPES } from '@/lib/yearly';
import { DASH, MARKET_LABEL, TYPE_LABEL, fmtWon, fmtYMD } from '@/lib/format';
import { BandGauge } from './BandGauge';
import { useUrlState, sortParam } from '@/lib/url-state';
import { SlideLine } from './SlideLine';
import s from './listings.module.css';
import { FilterBar, FilterGroup } from './FilterGroup';
import { PcNote } from './PcNote';
import { FitLine } from './FitLine';
import { RollNumber } from './RollNumber';
import { XlsxButton } from './XlsxButton';
import { TableBox } from './TableBox';

const FIRST_YEAR = 2016;
const MARKETS: Market[] = ['KOSPI', 'KOSDAQ', 'KONEX'];
const TYPES: ListingType[] = ALL_TYPES;

/** 연도별 상장 리스트. 필터, 머리글 눌러 정렬. 기본 정렬은 공모금액 큰 순 */
export function ListingsBoard({ records, today, asOf, pageYear }: { records: IpoRecord[]; today: string; asOf: string; /** 지난 연도 페이지: 그 해 회사만 받았으므로 다른 연도는 그 연도 페이지로 옮겨 간다 */ pageYear?: number }) {
  const thisYear = Number(today.slice(0, 4));
  // 3월까지는 올해 상장이 적어 작년과 함께 연다
  const both = !pageYear && openYear(today) < thisYear;
  const [year, setYear] = useUrlState<number | null | 'recent'>('year', pageYear ?? (both ? 'recent' : thisYear), { read: raw => { const y = Number(raw); return pageYear ? undefined : raw === 'all' ? null : raw === 'recent' && both ? 'recent' : y >= FIRST_YEAR && y <= thisYear ? y : undefined; } });
  const span = year === 'recent' ? [thisYear - 1, thisYear] : year;
  const [markets, setMarkets] = useUrlState<Market[]>('markets', MARKETS, { ok: v => v.every(m => MARKETS.includes(m)) });
  const [types, setTypes] = useUrlState<ListingType[]>('type', ALL_TYPES, { ok: v => v.every(t => TYPES.includes(t)) });
  const [broker, setBroker] = useUrlState('broker', '');
  const [q, setQ] = useUrlState('q', '');
  const [sort, setSort] = useUrlState<{ key: string; dir: 'asc' | 'desc' }>('sort', { key: 'amount', dir: 'desc' }, { ...sortParam(), keep: true });
  const [view, setView] = useUrlState<'listed' | 'review'>('view', 'listed', { keep: true, ok: v => v === 'listed' || v === 'review' });
  // 통계 '연도별 상장'에서 넘어오는 주소(?year=2025&type=general)도 위 조건들이 그대로 읽는다

  const yearHref = (y: number) => (y === thisYear ? '/listings/' : `/listings/${y}/`);
  const pickYear = (v: string) => { if (pageYear) window.location.assign(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}${v === 'all' ? '/listings/?year=all' : yearHref(Number(v))}`); else setYear(v === 'all' ? null : v === 'recent' ? v : Number(v)); };
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);
  const brokers = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of records) if (r.dates.listing) for (const b of leadBrokers(r)) n.set(b, (n.get(b) ?? 0) + 1);
    return sortBrokerNames(n.keys());   // 가나다순, 영문 이름(KB, NH 등)은 한글 다음
  }, [records]);
  const isDefault = types.length === ALL_TYPES.length && ALL_TYPES.every(t => types.includes(t));
  const review = reviewRows(records, { year: span, markets: filterOf(MARKETS, markets), types: filterOf(TYPES, types), broker, q }, today);
  const rows = sortRows(listedRows(records, { year: span, markets: filterOf(MARKETS, markets), types: filterOf(TYPES, types), broker, q }, today), sort.key, sort.dir);
  const shown = COLUMNS.filter(c => DEFAULT_COLUMNS.includes(c.key));
  const avg = averages(rows, ['firstDay', 'current', 'institutional', 'lockup']);
  const mid = averages(rows, ['firstDay', 'current', 'institutional', 'lockup'], true);
  const mix = bandMix(rows);
  const mixN = mix.above + mix.top + mix.within + mix.bottom + mix.below;
  const share = (x: number) => `${Math.round((x / mixN) * 100)}%`;
  const total = rows.reduce((a, r) => a + (r.offer.amountKrw ?? 0), 0);
  const fmt = (k: string) => COLUMNS.find(c => c.key === k)!;
  const pctTxt = (x?: number) => (x == null ? '—' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`);
  const label = year === 'recent' ? `${thisYear - 1}~${thisYear}년` : year === null ? `${FIRST_YEAR}년 이후` : `${year}년`;
  const onSort = (key: string) => setSort(sort.key === key ? { key, dir: sort.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' });

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        {view === 'listed' ? <>
          <FitLine>{label} 상장 {rows.length}곳, <span className={s.titleAmt} data-testid="title-amount">공모금액 {Math.round(total / 1e8).toLocaleString('ko-KR')}억</span></FitLine>
          <FitLine as="p" className={s.sub} min={11}>{`상장일 기준, 오늘까지 상장한 회사, ${fmtYMD(asOf)} 수집`}</FitLine>
        </> : <>
          <FitLine>{label} 미승인·철회 {review.length}곳</FitLine>
          <FitLine as="p" className={s.sub} min={11}>{`미승인 ${review.filter(x => x.kind === 'rejected').length}, 심사 철회 ${review.filter(x => x.kind === 'withdrawn').length}, 공모 철회 ${review.filter(x => x.kind === 'offerWithdrawn').length}, 결과일(공모 철회는 철회신고서 제출일) 기준`}</FitLine>
        </>}
        <XlsxButton title="상장기업" asOf={asOf} note={[['상장 연도', label], ['시장', markets.length === MARKETS.length ? '전체' : markets.map(x => MARKET_LABEL[x]).join(', ') || '없음'], ['상장 유형', types.map(x => TYPE_LABEL[x]).join(', ') || '없음'], ['대표주관', broker || '전체'], ['검색어', q || '없음']]} sheets={async () => (await import('@/lib/page-sheets')).listingSheets(rows, review)} />
      </header>
      <div className={s.views} role="group" aria-label="보기">
        <button type="button" aria-pressed={view === 'listed'} className={view === 'listed' ? s.viewOn : ''} onClick={() => setView('listed')}>상장</button>
        <button type="button" aria-pressed={view === 'review'} className={view === 'review' ? s.viewOn : ''} onClick={() => setView('review')}>미승인·철회</button>
        <SlideLine pick />
      </div>

      <FilterBar>
        <FilterGroup label="연도" aria="상장 연도 고르기">
          <select aria-label="상장 연도" className={s.sel} value={year ?? 'all'} onChange={e => pickYear(e.target.value)}>
            <option value="all">전체</option>
            {both && <option value="recent">{thisYear - 1}~{thisYear}년</option>}
            {years.map(y => <option key={y} value={y}>{y}년</option>)}
          </select>
        </FilterGroup>
        <FilterGroup label="주관사" aria="주관사 고르기">
          <select aria-label="주관사" className={s.sel} value={broker} onChange={e => setBroker(e.target.value)}>
            <option value="">전체</option>
            {brokers.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </FilterGroup>
        <FilterGroup label="검색">
          <input type="search" aria-label="회사명 검색" className={s.search} placeholder="회사명 검색" value={q} onChange={e => setQ(e.target.value)} />
        </FilterGroup>
        <FilterGroup label="시장">
          <PickAll label="시장" all={MARKETS} cur={markets} onPick={setMarkets} className={s.chip} />{MARKETS.map(m => <button key={m} type="button" data-check="filter" aria-pressed={markets.includes(m)} className={`${s.chip} ${markets.includes(m) ? s.on : ''}`} onClick={() => setMarkets(toggle(MARKETS, markets, m))}>{MARKET_LABEL[m]}</button>)}
        </FilterGroup>
        <FilterGroup label="유형">
          <span className={s.typeRow}><PickAll label="유형" all={TYPES} cur={types} onPick={setTypes} className={s.chip} />{TYPES.map(t => <button key={t} type="button" data-check="filter" aria-pressed={types.includes(t)} className={`${s.chip} ${types.includes(t) ? s.on : ''}`} onClick={() => setTypes(toggle(TYPES, types, t))}>{TYPE_LABEL[t]}</button>)}</span>
        </FilterGroup>
      </FilterBar>

      {view === 'review' ? <ReviewTable rows={review} /> : <>
      <MonthlyChart rows={rows} note={year === 'recent' ? `${label} 합계` : undefined} />

      <div data-box="">
      <div className={s.avgs}>
        <div data-testid="avg-firstDay"><span>첫날 수익률 평균</span><b className={tone(avg.firstDay, s)}><RollNumber>{pctTxt(avg.firstDay)}</RollNumber></b><small>중간값 <RollNumber>{pctTxt(mid.firstDay)}</RollNumber></small></div>
        <div><span>현재 수익률 평균</span><b className={tone(avg.current, s)}><RollNumber>{pctTxt(avg.current)}</RollNumber></b><small>중간값 <RollNumber>{pctTxt(mid.current)}</RollNumber></small></div>
        <div><span>기관경쟁률 평균</span><b><RollNumber>{avg.institutional != null ? `${avg.institutional.toFixed(1)}:1` : '—'}</RollNumber></b><small>중간값 <RollNumber>{mid.institutional != null ? `${mid.institutional.toFixed(1)}:1` : '—'}</RollNumber></small></div>
        <div><span>확약 비율 평균</span><b><RollNumber>{avg.lockup != null ? `${(avg.lockup * 100).toFixed(2)}%` : '—'}</RollNumber></b><small>중간값 <RollNumber>{mid.lockup != null ? `${(mid.lockup * 100).toFixed(2)}%` : '—'}</RollNumber></small></div>
      </div>

      {mixN > 0 && (
        <div className={s.mix} data-testid="band-mix">
          <div className={s.mixHead}>
            <span>밴드 위치 <small>확정공모가 기준 <RollNumber>{`${mixN}`}</RollNumber>곳</small></span>
            <b><em className={s.up}>상단 이상 <RollNumber>{share(mix.above + mix.top)}</RollNumber></em>, <em className={s.down}>하단 이하 <RollNumber>{share(mix.bottom + mix.below)}</RollNumber></em></b>
          </div>
          <StackBar live parts={[
            { label: '상단 초과', value: mix.above, tone: 'up2' }, { label: '상단', value: mix.top, tone: 'up1' },
            { label: '밴드 내', value: mix.within, tone: 'mid' }, { label: '하단', value: mix.bottom, tone: 'down1' },
            { label: '하단 미만', value: mix.below, tone: 'down2' }]} />
        </div>
      )}

      </div>
      {rows.length === 0 ? <p className={s.empty}>조건에 맞는 상장 없음</p> : (
        <div data-box=""><TableBox className={s.scroll}>
          <table className={s.table}>
            <thead>
              <tr>
                <th className={s.idx} />
                <th className={s.nameH}>회사</th>
                {shown.map(c => (
                  <th key={c.key} data-col={c.key} className={c.numeric ? s.r : ''} aria-sort={sort.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                    <button type="button" className={s.sortBtn} onClick={() => onSort(c.key)}>
                      {c.label}{sort.key === c.key ? <i aria-hidden>{sort.dir === 'desc' ? '\u00a0↓' : '\u00a0↑'}</i> : null}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} data-testid="listing-row">
                  <td className={s.idx}>{i + 1}</td>
                  <td className={s.name}><Link href={`/company/${r.id}/`} title={r.name} {...(r.name.length > 9 ? { 'data-long': '' } : {})}>{r.name}</Link></td>
                  {shown.map(c => {
                    const v = fmt(c.key).value(r);
                    return <td key={c.key} data-col={c.key} className={`${c.numeric ? s.r : ''} ${c.tone === 'signed' && typeof v === 'number' ? (v > 0 ? s.up : v < 0 ? s.down : '') : ''}`}>{c.key === 'band' ? <BandGauge r={r} /> : c.key === 'market' ? <MarketTag market={r.market} /> : c.format(r)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableBox></div>
      )}
      </>}
      <PcNote>휴대폰에서는 공모금액·첫날·현재 수익률만 보여 줍니다. 전체 항목은 PC 화면에서 볼 수 있습니다.</PcNote>
      <p className={s.note}>수익률은 확정공모가 대비 종가 기준, 평균은 값이 있는 회사만</p>
      <nav className={s.years} aria-label="연도별 상장기업" data-testid="year-links"><b>연도별 상장기업</b>{years.map(y => <Link key={y} href={yearHref(y)} aria-current={(pageYear ?? (both ? 0 : thisYear)) === y ? 'page' : undefined} onClick={() => { if (both && y === thisYear) { setYear(y); window.scrollTo?.({ top: 0 }); } }}>{y}년</Link>)}</nav>
    </main>
  );
}

function tone(x: number | undefined, s: Record<string, string>) { return x == null ? '' : x > 0 ? s.up : x < 0 ? s.down : ''; }

const BAND_ORDER = ['below', 'bottom', 'within', 'top', 'above'] as const;
const LEGEND: [string, string][] = [['above', '상단 초과'], ['top', '상단'], ['within', '밴드 내'], ['bottom', '하단'], ['below', '하단 미만'], ['none', '밴드 없음']];
const bandTotal = (b: { above: number; top: number; within: number; bottom: number; below: number }) => b.above + b.top + b.within + b.bottom + b.below;
/** 월별 상장 건수 막대 (높이 = 건수, 색 = 밴드 위치), 아래 줄에 공모금액 */
function MonthlyChart({ rows, note }: { rows: IpoRecord[]; note?: string }) {
  const months = monthlyListings(rows);
  const max = Math.max(1, ...months.map(m => m.count));
  const eokTxt = (x: number) => `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`;
  return (
    <section data-box="" className={s.monthly} data-testid="monthly" aria-label="월별 상장">
      <div className={s.monthlyHead}><span>월별 상장{note && ` (${note})`}</span><small>막대 높이는 상장 건수, 색은 확정공모가의 밴드 위치, 아래는 공모금액과 상단 이상 비율</small>
        <span className={s.legend}>{LEGEND.map(([k, l]) => <span key={k}><i className={s[`seg_${k}`]} />{l}</span>)}</span></div>
      <div className={s.bars}>
        {months.map(m => (
          <div key={m.month} className={s.barCol} data-testid={`m-${m.month}`}
            title={`${m.month}월 ${m.count}곳${m.count ? `, ${eokTxt(m.amount)}` : ''}`}>
            <b><RollNumber>{m.count ? `${m.count}` : ''}</RollNumber></b>
            <span className={s.bar} data-anim="" style={{ height: `${(m.count / max) * 100}%` }}>
              {/* 아래부터 하단 미만 → 상단 초과, 밴드·확정가가 없는 회사는 맨 위 회색 */}
              {[...BAND_ORDER.map(k => [k, m.band[k]] as const), ['none', m.count - bandTotal(m.band)] as const].map(([k, n]) => <i key={k} data-anim="" data-part={n > 0 ? k : undefined} data-n={n > 0 ? n : undefined} className={s[`seg_${k}`]} style={{ flexGrow: Math.max(0, n) }} />)}
            </span>
            <em>{m.month}월</em>
            <small>{m.amount ? eokTxt(m.amount) : ''}</small>
            <small className={s.topShare}>{bandTotal(m.band) ? `상단↑${Math.round(((m.band.above + m.band.top) / bandTotal(m.band)) * 100)}%` : ''}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

const KIND_CLASS: Record<ReviewRow['kind'], string> = { rejected: 'kRejected', withdrawn: 'kWithdrawn', offerWithdrawn: 'kWithdrawn' };

const day = (d?: string) => (d ? fmtYMD(d) : DASH);
/** 미승인·철회 보기의 표 */
function ReviewTable({ rows }: { rows: ReviewRow[] }) {
  if (rows.length === 0) return <p className={s.empty}>조건에 맞는 미승인·철회 없음</p>;
  return (
    <div data-box=""><TableBox className={s.scroll}>
      <table className={s.table}>
        <thead>
          <tr>
            <th className={s.idx} /><th className={s.nameH}>회사</th><th>시장</th><th>업종</th><th>결과</th>
            <th>청구일</th><th>결과일</th><th className={s.r}>심사 기간</th><th>대표주관</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ r, kind, days }, i) => (
            <tr key={r.id} data-testid="review-row" className={s.reviewRow}>
              <td className={s.idx}>{i + 1}</td>
              <td className={s.name}><Link href={`/company/${r.id}/`} title={r.name} {...(r.name.length > 9 ? { 'data-long': '' } : {})}>{r.name}</Link></td>
              <td><MarketTag market={r.market} /></td>
              <td className={s.ind}>{r.financials?.industry ?? DASH}</td>
              <td><span className={`${s.kind} ${s[KIND_CLASS[kind]]}`}>{REVIEW_KIND_LABEL[kind]}</span>{kind === 'offerWithdrawn' && r.withdrawals?.length ? <small className={s.why} data-testid="review-why">{withdrawWhy(r.withdrawals[0].text).why}</small> : null}</td>
              <td>{day(r.dates.preReviewFiled)}</td>
              <td>{day(kind === 'offerWithdrawn' ? r.withdrawals?.[0]?.date : r.dates.reviewResult)}</td>
              <td className={s.r}>{days != null && kind !== 'offerWithdrawn' ? `${days}일` : DASH}</td>
              <td>{leadBrokers(r).join(', ') || DASH}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableBox></div>
  );
}
