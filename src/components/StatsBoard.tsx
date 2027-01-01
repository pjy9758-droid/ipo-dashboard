'use client';
import { toggle } from '@/lib/pick';
import { PickAll } from './PickAll';
import { openYear } from '@/lib/dates';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { sectorStats, themeStats } from '@/lib/sector';
import { THEME_GROUPS } from '@/lib/themes';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { benchmarkByYear, type IndexData } from '@/lib/benchmark';
import { ALL_TYPES, reviewByBroker, yearlyStats, horizonReturns, HORIZONS, type YearStats, type LongPrices } from '@/lib/yearly';
import { DASH, fmtComp, fmtPct, fmtSignedPct, TYPE_LABEL, fmtYMD, returnOf } from '@/lib/format';

const TYPES_KEY = 'stats-types';
import { SectorPhone, nextSort, sortCos, type CoSort } from './SectorPhone';
import { usePhone } from './usePhone';
import { StackBar, StackLegend } from './StackBar';
import { QuarterPricing } from './QuarterPricing';
import { YearCompare } from './YearCompare';
import { PerformanceSection } from './PerformanceSection';
import { useUrlState } from '@/lib/url-state';
import { SlideLine } from './SlideLine';
import s from './stats.module.css';
import { PcNote } from './PcNote';
import { MarketTag } from './MarketTag';
import { FitLine } from './FitLine';
import { Roll, RollNumber } from './RollNumber';
import { XlsxButton } from './XlsxButton';

const eokOf = (x: number) => `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`;
const SHOWN = 20;   // 섹터를 눌러 펼칠 때 처음 보이는 회사 수
const eok = (x: number) => (x >= 1e12 ? `${(x / 1e12).toFixed(1)}조` : `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`);
const signed = (x: number | null) => <b className={x == null ? '' : x >= 0 ? s.up : s.down}><RollNumber>{fmtSignedPct(x)}</RollNumber></b>;
/** 2016년 이후 연도별 IPO 시장 통계 */
export type StatsView = 'overview' | 'pricing' | 'after' | 'review' | 'sectors';

/** view를 주면 그 탭의 섹션만 (통계 탭마다 따로 페이지), 없으면 전부 */
export function StatsBoard({ records: all, today, asOf, index, industry = {}, themes = {}, long, view }: { records: IpoRecord[]; today: string; asOf: string; index?: IndexData; industry?: Record<string, string>; themes?: Record<string, string[]>; long?: LongPrices; view?: StatsView }) {
  const show = (v: StatsView) => !view || view === v;
  // 통계에 넣을 상장 유형: 기본은 전체. 사용자가 고르며, 통계 탭을 옮겨도 고른 것이 남는다
  const [types, setTypesState] = useState<IpoRecord['listingType'][]>(ALL_TYPES);
  useEffect(() => {
    try { const v = JSON.parse(sessionStorage.getItem(TYPES_KEY) ?? 'null'); if (Array.isArray(v)) { const ok = ALL_TYPES.filter(t => v.includes(t)); setTypesState(ok.length ? ok : ALL_TYPES); } } catch { /* 저장된 값이 없으면 기본값 */ }
  }, []);
  const setTypes = (v: IpoRecord['listingType'][]) => { setTypesState(v); try { sessionStorage.setItem(TYPES_KEY, JSON.stringify(v)); } catch { /* 저장 못 해도 화면은 바뀐다 */ } };
  const records = useMemo(() => all.filter(r => types.includes(r.listingType)), [all, types]);
  const years = useMemo(() => yearlyStats(records, today, types), [records, today, types]);
  const listedYears = years;
  const bench = useMemo(() => benchmarkByYear(records, index, today), [records, index, today]);
  const horizons = useMemo(() => horizonReturns(records, today, long), [records, today, long]);
  const maxListed = Math.max(1, ...listedYears.map(y => y.listed));
  const maxFiled = Math.max(1, ...years.map(y => y.filed));
  // 예비심사: 누른 연도를 증권사별로 펼친다. 표 밖을 누르면 접힌다
  const [rvYear, setRvYear] = useUrlState('filed', 0, { ok: y => y >= 2016 });
  useEffect(() => {
    if (!rvYear) return;
    const close = (e: MouseEvent) => { if (!(e.target as Element).closest?.('a, button, select, input, label, [data-detail]') && !window.getSelection()?.toString()) setRvYear(0); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [rvYear, setRvYear]);
  const first = years.at(-1)!.year, last = years[0].year;

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>통계</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`${first}~${last}년 상장·수요예측·주가·예비심사, ${fmtYMD(asOf)} 기준`}</FitLine>
        <div className={s.typePick} role="group" aria-label="통계에 넣을 상장 유형" data-testid="stats-types">
          <span className={s.typeLab}>상장 유형</span>
          <PickAll label="유형" all={ALL_TYPES} cur={types} onPick={setTypes} />{ALL_TYPES.map(t => <button key={t} type="button" data-check="filter" aria-pressed={types.includes(t)}
            onClick={() => setTypes(toggle(ALL_TYPES, types, t))}>{TYPE_LABEL[t]}</button>)}
        </div>
        {(show('pricing') || show('after')) && <p className={s.scope} data-testid="stats-types-note">수요예측·주가 성과는 고른 유형 중 일반 상장만 셉니다</p>}
        <XlsxButton title={{ overview: '통계 연도별', pricing: '통계 수요예측', after: '통계 주가 성과', sectors: '통계 업종·테마', review: '통계 예비심사' }[view ?? 'overview']} asOf={asOf} note={[['상장 유형', types.map(t => TYPE_LABEL[t]).join(', ') || '없음'], ['수요예측·주가 성과', '고른 유형 중 일반 상장만']]} sheets={async () => (await import('@/lib/page-sheets')).statsSheets({ view, records, today, years, bench, horizons, long, industry, themes })} />
      </header>
      {view !== 'pricing' && <PcNote />}

{show('overview') && <>
      <YearCompare records={records} years={years} today={today} />

      <section data-box="" className={s.sec} data-testid="listed">
        <h2>연도별 상장 <small>오늘까지 상장한 회사</small></h2>
        <StackLegend items={[{ label: '코스피', tone: 'strong' }, { label: '코스닥', tone: 'mid' }, { label: '코넥스 등', tone: 'light' }]} />
        <ul className={s.bars}>
          {listedYears.map(y => (
            <li key={y.year} data-testid={`y-${y.year}`}>
              <Link className={s.yr} href={`/listings/?year=${y.year}${types.map(t => `&type=${t}`).join('')}`} title={`${y.year}년 상장 리스트 보기`}>{y.year}</Link>
              <StackBar live scale={y.listed / maxListed} caption={false} parts={[
                { label: '코스피', value: y.kospi, tone: 'strong' }, { label: '코스닥', value: y.kosdaq, tone: 'mid' },
                { label: '코넥스 등', value: y.listed - y.kospi - y.kosdaq, tone: 'light' }]} />
              <Roll><b>{y.listed}곳</b>
              <span className={s.muted}>코스피 {y.kospi}, 코스닥 {y.kosdaq}</span>
              <b className={s.amt}>{y.amount ? eok(y.amount) : DASH}</b></Roll>
            </li>
          ))}
        </ul>
      </section>

</>}

      {show('pricing') && <>
      <section data-box="" className={s.sec} data-testid="pricing"><QuarterPricing rows={records} today={today} /></section>

</>}

      {show('after') && <>
      <section data-box="" className={s.sec} data-testid="after">
        <h2>상장 후 성과 <small>확정공모가 대비 평균 수익률과 중간값, 1개월~3년은 그 기간이 지난 회사만</small></h2>
        <div className={s.scroll}>
        <table className={`${s.table} ${s.hz}`} data-testid="horizons">
          <thead><tr><th>연도</th><th className={s.r}>첫날</th>{HORIZONS.map(h => <th key={h.key} className={s.r}>{h.label}</th>)}<th className={s.r}>현재</th><th className={s.r}>현재 공모가 하회</th><th className={s.r} title="상장일 종가부터 최근 거래일까지 같은 시장(코스피·코스닥) 지수 수익률의 평균">같은 기간 지수</th><th className={s.r} title="공모가 대비 현재 수익률 평균 − 같은 기간 지수 수익률 평균 (둘 다 있는 회사만)">지수 대비</th></tr></thead>
          <tbody><Roll>
            {years.map(y => { const hz = horizons.find(h => h.year === y.year); const bm = bench.find(b => b.year === y.year); return (
              <tr key={y.year} data-testid={`y-${y.year}`}>
                <td className={s.yr}>{y.year}</td>
                <td className={s.r}>{signed(y.avgFirstDay)}<Mid v={y.medFirstDay} />{y.firstDayExcluded ? <small className={s.excl} title="첫날 가격 범위(공모가의 60~400%)를 벗어난 값은 이후 분할·병합으로 수정된 가격이라 뺌">{y.firstDayExcluded}곳 제외</small> : null}</td>
                {HORIZONS.map(h => { const c = hz?.cells.find(x => x.key === h.key); return (
                  <td key={h.key} className={s.r}>{c?.n ? <>{signed(c.avg)}<Mid v={c.med} /><small className={s.excl} title="공모가보다 낮은 회사 수 / 그 기간이 지난 회사 수">하회 {c.below}/{c.n}</small></> : DASH}</td>
                ); })}
                <td className={s.r}>{signed(y.avgCurrent)}<Mid v={y.medCurrent} /></td>
                <td className={s.r}>{y.withCurrent ? <>{y.belowOfferNow}/{y.withCurrent}<small className={s.excl}>{Math.round((y.belowOfferNow / y.withCurrent) * 100)}%</small></> : DASH}</td>
                <td className={s.r} data-col="index">{bm ? signed(bm.avgIndex) : DASH}</td>
                <td className={s.r} data-col="excess">{bm?.excess != null ? <b className={bm.excess >= 0 ? s.up : s.down}>{`${bm.excess >= 0 ? '+' : ''}${(bm.excess * 100).toFixed(1)}%p`}</b> : DASH}</td>
              </tr>
            ); })}
          </Roll></tbody>
        </table>
        </div>
        <p className={s.secNote}>같은 기간 지수는 상장일 종가 대비 최근 거래일{index?.latest ? `(${fmtYMD(index.latest)})` : ''} 종가 기준 코스피·코스닥 지수 수익률(KRX)입니다. 1개월~1년은 KIND 값이고, 2년·3년은 KRX 일별 종가로 계산했습니다(분할·무상증자는 상장주식수 변화로 맞춤). 상장폐지 등으로 그날 시세가 없는 회사는 빠집니다.</p>
      </section>

      <PerformanceSection records={records} today={today} long={long} industry={industry} themes={themes} />

</>}

      {show('sectors') && <>
      <SectorSection records={records} industry={industry} themes={themes} today={today} years={years.map(y => y.year)} />

</>}

      {show('review') && <>
      <section data-box="" className={s.sec} data-testid="review">
        <h2>예비심사 <small>청구한 해 기준</small></h2>
        <StackLegend items={[{ label: '승인', tone: 'ok' }, { label: '미승인', tone: 'alert' }, { label: '철회', tone: 'mid' }, { label: '대기', tone: 'light' }]} />
        <table className={`${s.table} ${s.rvT}`}>
          <thead><tr><th>연도</th><th className={s.r}>청구</th><th className={s.wideCol}>심사 결과</th><th className={s.r}>승인율<small className={s.base}>청구 기준</small></th><th className={s.r}>평균 심사 기간<small className={s.base}>청구 기준</small></th></tr></thead>
          <tbody><Roll>
            {years.map(y => <Fragment key={y.year}>
              <tr data-testid={`y-${y.year}`} data-detail="" className={y.filed ? s.clickRow : undefined} onClick={() => y.filed && setRvYear(rvYear === y.year ? 0 : y.year)}>
                <td className={s.yr}>{y.filed ? <button type="button" className={s.yearBtn} aria-label={`${y.year}년 증권사별 보기`} aria-expanded={rvYear === y.year} data-cursor={rvYear === y.year ? '접기' : '증권사별 보기'}>{y.year}</button> : y.year}</td>
                <ReviewCells v={y} max={maxFiled} />
              </tr>
              {rvYear === y.year && reviewByBroker(records, y.year, today).map((b, i, all) => (
                <tr key={b.broker} data-testid="review-broker" data-detail="" className={s.subRow}>
                  <td><Link href={`/brokers/?y2=${y.year}&broker=${encodeURIComponent(b.broker)}`} data-cursor="심사 이력 보기">{b.broker}</Link></td>
                  <ReviewCells v={b} max={all[0].filed} />
                </tr>
              ))}
            </Fragment>)}
          </Roll></tbody>
        </table>
        <p className={s.secNote}>연도를 누르면 증권사별로 펼칩니다. 공동주관은 증권사마다 한 건씩 세어, 더하면 그해 청구 건수보다 많습니다.</p>
      </section>
      </>}


      <p className={s.note}>
        출처: KIND 상장·예비심사 자료, DART 증권신고서·투자설명서. 수익률은 확정공모가 대비이며 평균은 값이 있는 회사만으로 계산함.
        KIND는 오래된 상장사의 첫날 종가를 이후 액면분할·병합에 맞춰 고친 값으로 주는 경우가 있어, 상장 첫날 가격 범위(공모가의 60~400%)를 벗어난 값은 평균에서 뺌.
        현재가도 그사이 분할·병합·무상증자가 있었다면 공모가와 기준이 달라 실제보다 낮거나 높게 나올 수 있음.
        상장 트랙은 증권신고서 문구로 판단해 일부 회사는 빠지거나 틀릴 수 있음.
      </p>
    </main>
  );
}

/** 평균 아래의 중간값: 크게 오른 한두 곳이 평균을 끌어올린 해를 알아보게 */
const Mid = ({ v }: { v: number | null }) => (v == null ? null : <small className={s.mid}>중간 <RollNumber>{fmtSignedPct(v)}</RollNumber></small>);

/** 예비심사 표의 청구, 심사 결과 막대, 승인율, 평균 심사 기간 칸. 연도 줄과 증권사 줄이 같이 쓴다 */
function ReviewCells({ v, max }: { v: Pick<YearStats, 'filed' | 'approved' | 'rejected' | 'withdrawn' | 'avgReviewDays'>; max: number }) {
  const decided = v.approved + v.rejected + v.withdrawn;
  return <>
    <td className={s.r}>{v.filed || DASH}</td>
    <td className={s.wideCol}>{v.filed ? <StackBar live scale={v.filed / max} parts={[
      { label: '승인', value: v.approved, tone: 'ok' }, { label: '미승인', value: v.rejected, tone: 'alert' },
      { label: '철회', value: v.withdrawn, tone: 'mid' }, { label: '대기', value: v.filed - decided, tone: 'light' }]} /> : DASH}</td>
    <td className={s.r}>{decided ? fmtPct(v.approved / decided, 0) : DASH}</td>
    <td className={s.r}>{v.avgReviewDays != null ? `${Math.round(v.avgReviewDays)}일` : DASH}</td>
  </>;
}

/** 섹터별 상장 (DART 기업개황의 표준산업분류 코드를 섹터로 묶음) 또는 테마별 상장 (증권신고서 사업 내용). 줄을 누르면 회사 목록 */
function SectorSection({ records, industry, themes, today, years }: { records: IpoRecord[]; industry: Record<string, string>; themes: Record<string, string[]>; today: string; years: number[] }) {
  const [year, setYear] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [by, setBy] = useState<'sector' | 'theme'>('sector');
  const [all, setAll] = useState(false);   // 펼친 회사를 모두 볼지
  const phone = usePhone(), [coSort, setCoSort] = useState<CoSort>({ key: 'amount', desc: true });   // 고른 순서는 다른 섹터를 열어도 이어진다
  const [group, setGroup] = useState('전체');
  const sectors = useMemo(() => sectorStats(records, industry, year, today), [records, industry, year, today]);
  const theme = useMemo(() => themeStats(records, themes, year, today), [records, themes, year, today]);
  const rows: { key: string; label: string; sub?: string; count: number; amount: number; medianInst: number | null; avgFirstDay: number | null; avgCurrent: number | null; medFirstDay: number | null; medCurrent: number | null; companies: IpoRecord[] }[] =
    by === 'sector' ? sectors.map(r => ({ ...r, key: r.sector, label: r.sector }))
      : theme.rows.filter(r => group === '전체' || r.group === group).map(r => ({ ...r, key: r.theme, label: r.theme, sub: r.group }));
  const max = Math.max(1, ...rows.map(r => r.count));
  // 표 머리: 회사 목록을 펼쳤을 때만 누를 수 있고, 펼친 회사의 순서를 바꾼다 (섹터 순서는 그대로)
  const head = (label: string, key: CoSort['key']) => { const on = coSort.key === key, live = open != null && !phone; return (
    <th className={s.r} aria-sort={live && on ? (coSort.desc ? 'descending' : 'ascending') : undefined}>{live
      ? <button type="button" className={s.headSort} data-cursor="정렬하기" title="펼친 회사 정렬" onClick={() => setCoSort(nextSort(coSort, key))}>{label}<i aria-hidden>{on ? (coSort.desc ? '▼' : '▲') : '↕'}</i></button> : <span className={s.headSort}>{label}<i aria-hidden /></span>}</th>); };
  return (
    <section data-box="" className={s.sec} data-testid="sectors">
      <h2>{by === 'sector' ? '섹터별 상장' : '테마별 상장'} <small>{by === 'sector' ? '표준산업분류(DART 기업개황)를 섹터로 묶음' : '증권신고서 사업 내용으로 나눈 테마, 회사마다 대표 테마 하나'}, 줄을 누르면 회사 목록</small></h2>
      <div className={s.subBar}>
        {(['sector', 'theme'] as const).map(k => <button key={k} type="button" className={`${s.chip} ${by === k ? s.on : ''}`} aria-pressed={by === k} onClick={() => { setBy(k); setOpen(null); }}>{k === 'sector' ? '섹터별' : '테마별'}</button>)}
        <SlideLine pick />
      </div>
      <div className={s.pickRow}>
        <select aria-label="섹터 통계 연도" className={s.sel} value={year ?? 'all'} onChange={e => { setYear(e.target.value === 'all' ? null : Number(e.target.value)); setOpen(null); }}>
          <option value="all">{years.at(-1)}년 이후 전체</option>
          {years.map(y => <option key={y} value={y}>{y}년</option>)}
        </select>
      </div>
      {by === 'theme' && (
        <div className={s.groupBar}>
          {['전체', ...THEME_GROUPS.map(g => g.group)].map(g => <button key={g} type="button" className={`${s.chip} ${s.small} ${group === g ? s.on : ''}`} aria-pressed={group === g} onClick={() => { setGroup(g); setOpen(null); }}>{g}</button>)}
          <SlideLine pick />
        </div>
      )}
      {by === 'theme' && !theme.covered ? <p className={s.secNote}>테마 수집 중입니다. 수집이 끝나면 테마별 상장이 채워집니다.</p> : (
      <div className={s.scroll}>
        <table className={`${s.table} ${s.secT}`}>
          <thead><tr><th>{by === 'sector' ? '섹터' : '테마'}</th><th className={s.r}>상장</th><th className={s.wideCol} />{head('상장일', 'date')}{head('공모금액', 'amount')}<th className={s.r}>기관경쟁률 중간값</th><th className={s.r}>첫날 평균</th>{head('현재 평균', 'ret')}</tr></thead>
          <tbody>
            {!rows.length && <tr><td colSpan={8} data-testid="sector-none">{year ? `${year}년에 상장한 회사 없음` : '조건에 맞는 회사 없음'}</td></tr>}
            {rows.map(r => (
              <Fragment key={r.key}>
                <Roll><tr data-testid="sector-row" className={s.clickRow} onClick={() => { setOpen(open === r.key ? null : r.key); setAll(false); }} aria-expanded={open === r.key}>
                  <td><button type="button" className={s.rowBtn} aria-expanded={open === r.key} aria-label={`${r.label} 회사 목록 보기`}>{r.label}</button>{r.sub && <small className={s.rowSub}>{r.sub}</small>}</td>
                  <td className={s.r}>{r.count}곳</td>
                  <td className={s.wideCol}><span className={s.sectorBar} data-anim="w" style={{ width: `${(r.count / max) * 100}%` }} /></td>
                  <td className={s.r} />
                  <td className={s.r}>{Math.round(r.amount / 1e8).toLocaleString('ko-KR')}억</td>
                  <td className={s.r}>{fmtComp(r.medianInst)}</td>
                  <td className={s.r}>{signed(r.avgFirstDay)}<Mid v={r.medFirstDay} /></td>
                  <td className={s.r}>{signed(r.avgCurrent)}<Mid v={r.medCurrent} /></td>
                </tr></Roll>
                {open === r.key && phone && <tr className={s.subRow}><td colSpan={8}><SectorPhone list={r.companies} sort={coSort} onSort={setCoSort} /></td></tr>}
                {open === r.key && !phone && sortCos(r.companies, coSort).slice(0, all ? undefined : SHOWN).map(c => (
                  <tr key={c.id} data-testid="sector-co" className={s.subRow}>
                    <td colSpan={3}><Link href={`/company/${c.id}/`}>{c.name}</Link><small className={s.subMeta}><MarketTag market={c.market} /></small></td>
                    <td className={s.r}>{fmtYMD(c.dates.listing)}</td>
                    <td className={s.r}>{c.offer.amountKrw ? eokOf(c.offer.amountKrw) : DASH}</td>
                    <td className={s.r}>{fmtComp(c.results.institutionalCompetition)}</td>
                    <td className={s.r}>{signed(returnOf(c, c.prices.firstDayClose) ?? null)}</td>
                    <td className={s.r}>{signed(returnOf(c, c.prices.latest) ?? null)}</td>
                  </tr>
                ))}
                {open === r.key && !phone && !all && r.companies.length > SHOWN && <tr className={s.subRow}><td colSpan={8} className={s.moreCell}><button type="button" className={s.moreBtn} onClick={() => setAll(true)}>더 보기 ({r.companies.length - SHOWN}곳 더)</button></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      )}
      <p className={s.secNote}>{by === 'sector'
        ? '섹터 묶음은 이 사이트 기준입니다 (예: 자연과학·공학 연구개발업은 바이오·헬스케어, 반도체 제조용 기계는 반도체). 미분류는 DART 업종 코드를 아직 받지 못한 회사입니다. 수요예측·수익률은 일반 상장만.'
        : `테마는 첫 증권신고서의 사업의 개요·주요 제품에 나온 낱말로 정합니다. 테마 확인 ${theme.covered}곳 / 상장 ${theme.listed}곳. 수요예측·수익률은 일반 상장만.`}</p>
    </section>
  );
}

