'use client';
import { openYear } from '@/lib/dates';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { sectorStats, themeStats } from '@/lib/sector';
import { THEME_GROUPS } from '@/lib/themes';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { benchmarkByYear, type IndexData } from '@/lib/benchmark';
import { ALL_TYPES, yearlyStats, pricingByPeriod, horizonReturns, HORIZONS, type YearStats, type PeriodUnit, type LongPrices } from '@/lib/yearly';
import { DASH, fmtComp, fmtPct, fmtSignedPct, TYPE_LABEL, fmtYMD } from '@/lib/format';

const TYPES_KEY = 'stats-types';
import { StackBar, StackLegend } from './StackBar';
import { QuarterPricing } from './QuarterPricing';
import { YearCompare } from './YearCompare';
import { PerformanceSection } from './PerformanceSection';
import { useUrlState } from '@/lib/url-state';
import { SlideLine } from './SlideLine';
import s from './stats.module.css';
import { PcNote } from './PcNote';
import { FitLine } from './FitLine';

const eok = (x: number) => (x >= 1e12 ? `${(x / 1e12).toFixed(1)}조` : `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`);
const signed = (x: number | null) => <b className={x == null ? '' : x >= 0 ? s.up : s.down}>{fmtSignedPct(x)}</b>;
/** 2016년 이후 연도별 IPO 시장 통계 */
export type StatsView = 'overview' | 'pricing' | 'after' | 'review' | 'sectors';

/** view를 주면 그 탭의 섹션만 (통계 탭마다 따로 페이지), 없으면 전부 */
export function StatsBoard({ records: all, today, asOf, index, industry = {}, themes = {}, long, view }: { records: IpoRecord[]; today: string; asOf: string; index?: IndexData; industry?: Record<string, string>; themes?: Record<string, string[]>; long?: LongPrices; view?: StatsView }) {
  const show = (v: StatsView) => !view || view === v;
  // 통계에 넣을 상장 유형: 기본은 전체. 사용자가 고르며, 통계 탭을 옮겨도 고른 것이 남는다
  const [types, setTypesState] = useState<IpoRecord['listingType'][]>(ALL_TYPES);
  useEffect(() => {
    try { const v = JSON.parse(sessionStorage.getItem(TYPES_KEY) ?? 'null'); if (Array.isArray(v)) setTypesState(v.filter(t => ALL_TYPES.includes(t))); } catch { /* 저장된 값이 없으면 기본값 */ }
  }, []);
  const setTypes = (v: IpoRecord['listingType'][]) => { setTypesState(v); try { sessionStorage.setItem(TYPES_KEY, JSON.stringify(v)); } catch { /* 저장 못 해도 화면은 바뀐다 */ } };
  const records = useMemo(() => all.filter(r => types.includes(r.listingType)), [all, types]);
  const years = useMemo(() => yearlyStats(records, today, types), [records, today, types]);
  const listedYears = years;
  const bench = useMemo(() => benchmarkByYear(records, index, today), [records, index, today]);
  const horizons = useMemo(() => horizonReturns(records, today, long), [records, today, long]);
  const [unit, setUnit] = useUrlState<PeriodUnit>('unit', 'year');
  const [pYear, setPYear] = useUrlState('year', openYear(today), { ok: y => y >= 2016 && y <= Number(today.slice(0, 4)) });
  const periods = useMemo(() => pricingByPeriod(records, today, unit, pYear), [records, today, unit, pYear]);
  const maxListed = Math.max(1, ...listedYears.map(y => y.listed));
  const maxFiled = Math.max(1, ...years.map(y => y.filed));
  const first = years.at(-1)!.year, last = years[0].year;

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>통계</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`${first}~${last}년 상장·수요예측·주가·예비심사, ${fmtYMD(asOf)} 기준`}</FitLine>
        <div className={s.typePick} role="group" aria-label="통계에 넣을 상장 유형" data-testid="stats-types">
          <span className={s.typeLab}>상장 유형</span>
          {ALL_TYPES.map(t => <button key={t} type="button" data-check="filter" aria-pressed={types.includes(t)}
            onClick={() => setTypes(types.includes(t) ? types.filter(x => x !== t) : [...types, t])}>{TYPE_LABEL[t]}</button>)}
        </div>
        {(show('pricing') || show('after')) && <p className={s.scope} data-testid="stats-types-note">수요예측·주가 성과는 고른 유형 중 일반 상장만 셉니다</p>}
      </header>
      <PcNote />

{show('overview') && <>
      <YearCompare records={records} years={years} today={today} />

      <section className={s.sec} data-testid="listed">
        <h2>연도별 상장 <small>오늘까지 상장한 회사</small></h2>
        <StackLegend items={[{ label: '코스피', tone: 'strong' }, { label: '코스닥', tone: 'mid' }, { label: '코넥스 등', tone: 'light' }]} />
        <ul className={s.bars}>
          {listedYears.map(y => (
            <li key={y.year} data-testid={`y-${y.year}`}>
              <Link className={s.yr} href={`/listings/?year=${y.year}${types.map(t => `&type=${t}`).join('')}`} title={`${y.year}년 상장 리스트 보기`}>{y.year}</Link>
              <StackBar live scale={y.listed / maxListed} caption={false} parts={[
                { label: '코스피', value: y.kospi, tone: 'strong' }, { label: '코스닥', value: y.kosdaq, tone: 'mid' },
                { label: '코넥스 등', value: y.listed - y.kospi - y.kosdaq, tone: 'light' }]} />
              <b>{y.listed}곳</b>
              <span className={s.muted}>코스피 {y.kospi}, 코스닥 {y.kosdaq}</span>
              <b className={s.amt}>{y.amount ? eok(y.amount) : DASH}</b>
            </li>
          ))}
        </ul>
      </section>

</>}

      {show('pricing') && <>
      <section className={s.sec} data-testid="pricing">
        <h2>수요예측 성과 <small>희망공모가 범위 안 확정공모가 위치</small></h2>
        <div className={s.filter} role="group" aria-label="기간 단위">
          {([['year', '연도별'], ['quarter', '분기별'], ['month', '월별']] as const).map(([u, label]) => (
            <button key={u} type="button" aria-pressed={unit === u} className={`${s.chip} ${unit === u ? s.on : ''}`} onClick={() => setUnit(u)}>{label}</button>
          ))}
          <SlideLine pick />
          {unit !== 'year' && (
            <select className={s.sel} aria-label="연도" value={pYear} onChange={e => setPYear(Number(e.target.value))}>
              {years.map(y => <option key={y.year} value={y.year}>{y.year}년</option>)}
            </select>
          )}
        </div>
        <StackLegend items={[{ label: '상단 초과', tone: 'up2' }, { label: '상단', tone: 'up1' }, { label: '밴드 내', tone: 'mid' }, { label: '하단', tone: 'down1' }, { label: '하단 미만', tone: 'down2' }]} />
        <table className={`${s.table} ${s.prT}`}>
          <thead><tr><th>{unit === 'year' ? '연도' : unit === 'quarter' ? '분기' : '월'}</th><th className={s.r}>일반 상장</th><th className={s.wideCol}>밴드 위치</th><th className={s.r}>상단 이상</th><th className={s.r}>기관경쟁률 중간값</th><th className={s.r}>확약 비율 평균</th><th className={s.r}>첫날 평균</th></tr></thead>
          <tbody>
            {periods.map(y => { const n = y.band.above + y.band.top + y.band.within + y.band.bottom + y.band.below; return (
              <tr key={y.key} data-testid={unit === 'year' ? `y-${y.key}` : `p-${y.key}`}>
                <td className={s.yr}>{y.label}</td>
                <td className={s.r}>{y.general || DASH}</td>
                <td className={s.wideCol}>{n ? <StackBar live parts={[
                  { label: '상단 초과', value: y.band.above, tone: 'up2' }, { label: '상단', value: y.band.top, tone: 'up1' },
                  { label: '밴드 내', value: y.band.within, tone: 'mid' }, { label: '하단', value: y.band.bottom, tone: 'down1' },
                  { label: '하단 미만', value: y.band.below, tone: 'down2' }]} /> : DASH}</td>
                <td className={s.r}><b>{n ? `상단 이상 ${Math.round(((y.band.above + y.band.top) / n) * 100)}%` : DASH}</b></td>
                <td className={s.r}>{fmtComp(y.medianInst)}</td>
                <td className={s.r}>{fmtPct(y.avgLockup, 1)}</td>
                <td className={s.r}>{signed(y.avgFirstDay)}</td>
              </tr>
            ); })}
          </tbody>
        </table>
      </section>

      <section className={s.sec} data-testid="qpricing"><QuarterPricing rows={records} today={today} /></section>

</>}

      {show('after') && <>
      <section className={s.sec} data-testid="after">
        <h2>상장 후 성과 <small>확정공모가 대비 평균 수익률, 1개월~3년은 그 기간이 지난 회사만</small></h2>
        <div className={s.scroll}>
        <table className={`${s.table} ${s.hz}`} data-testid="horizons">
          <thead><tr><th>연도</th><th className={s.r}>첫날</th>{HORIZONS.map(h => <th key={h.key} className={s.r}>{h.label}</th>)}<th className={s.r}>현재</th><th className={s.r}>현재 공모가 하회</th><th className={s.r} title="상장일 종가부터 최근 거래일까지 같은 시장(코스피·코스닥) 지수 수익률의 평균">같은 기간 지수</th><th className={s.r} title="공모가 대비 현재 수익률 평균 − 같은 기간 지수 수익률 평균 (둘 다 있는 회사만)">지수 대비</th></tr></thead>
          <tbody>
            {years.map(y => { const hz = horizons.find(h => h.year === y.year); const bm = bench.find(b => b.year === y.year); return (
              <tr key={y.year} data-testid={`y-${y.year}`}>
                <td className={s.yr}>{y.year}</td>
                <td className={s.r}>{signed(y.avgFirstDay)}{y.firstDayExcluded ? <small className={s.excl} title="첫날 가격 범위(공모가의 60~400%)를 벗어난 값은 이후 분할·병합으로 수정된 가격이라 뺌">{y.firstDayExcluded}곳 제외</small> : null}</td>
                {HORIZONS.map(h => { const c = hz?.cells.find(x => x.key === h.key); return (
                  <td key={h.key} className={s.r}>{c?.n ? <>{signed(c.avg)}<small className={s.excl} title="공모가보다 낮은 회사 수 / 그 기간이 지난 회사 수">하회 {c.below}/{c.n}</small></> : DASH}</td>
                ); })}
                <td className={s.r}>{signed(y.avgCurrent)}</td>
                <td className={s.r}>{y.withCurrent ? <>{y.belowOfferNow}/{y.withCurrent}<small className={s.excl}>{Math.round((y.belowOfferNow / y.withCurrent) * 100)}%</small></> : DASH}</td>
                <td className={s.r} data-col="index">{bm ? signed(bm.avgIndex) : DASH}</td>
                <td className={s.r} data-col="excess">{bm?.excess != null ? <b className={bm.excess >= 0 ? s.up : s.down}>{`${bm.excess >= 0 ? '+' : ''}${(bm.excess * 100).toFixed(1)}%p`}</b> : DASH}</td>
              </tr>
            ); })}
          </tbody>
        </table>
        </div>
        <p className={s.secNote}>같은 기간 지수는 상장일 종가 대비 최근 거래일{index?.latest ? `(${fmtYMD(index.latest)})` : ''} 종가 기준 코스피·코스닥 지수 수익률(KRX)입니다. 1개월~1년은 KIND 값이고, 2년·3년은 KRX 일별 종가로 계산했습니다(분할·무상증자는 상장주식수 변화로 맞춤). 상장폐지 등으로 그날 시세가 없는 회사는 빠집니다.</p>
      </section>

      <PerformanceSection records={records} today={today} long={long} />

</>}

      {show('sectors') && <>
      <SectorSection records={records} industry={industry} themes={themes} today={today} years={years.map(y => y.year)} />

</>}

      {show('review') && <>
      <section className={s.sec} data-testid="review">
        <h2>예비심사 <small>청구한 해 기준</small></h2>
        <StackLegend items={[{ label: '승인', tone: 'ok' }, { label: '미승인', tone: 'alert' }, { label: '철회', tone: 'mid' }, { label: '대기', tone: 'light' }]} />
        <table className={`${s.table} ${s.rvT}`}>
          <thead><tr><th>연도</th><th className={s.r}>청구</th><th className={s.wideCol}>심사 결과</th><th className={s.r}>승인률</th><th className={s.r}>평균 심사 기간</th></tr></thead>
          <tbody>
            {years.map(y => { const decided = y.approved + y.rejected + y.withdrawn; return (
              <tr key={y.year} data-testid={`y-${y.year}`}>
                <td className={s.yr}>{y.year}</td>
                <td className={s.r}>{y.filed || DASH}</td>
                <td className={s.wideCol}>{y.filed ? <StackBar live scale={y.filed / maxFiled} parts={[
                  { label: '승인', value: y.approved, tone: 'ok' }, { label: '미승인', value: y.rejected, tone: 'alert' },
                  { label: '철회', value: y.withdrawn, tone: 'mid' }, { label: '대기', value: y.filed - decided, tone: 'light' }]} /> : DASH}</td>
                <td className={s.r}>{decided ? fmtPct(y.approved / decided, 0) : DASH}</td>
                <td className={s.r}>{y.avgReviewDays != null ? `${Math.round(y.avgReviewDays)}일` : DASH}</td>
              </tr>
            ); })}
          </tbody>
        </table>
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

/** 섹터별 상장 (DART 기업개황의 표준산업분류 코드를 섹터로 묶음) 또는 테마별 상장 (증권신고서 사업 내용). 줄을 누르면 회사 목록 */
function SectorSection({ records, industry, themes, today, years }: { records: IpoRecord[]; industry: Record<string, string>; themes: Record<string, string[]>; today: string; years: number[] }) {
  const [year, setYear] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [by, setBy] = useState<'sector' | 'theme'>('sector');
  const [group, setGroup] = useState('전체');
  const sectors = useMemo(() => sectorStats(records, industry, year, today), [records, industry, year, today]);
  const theme = useMemo(() => themeStats(records, themes, year, today), [records, themes, year, today]);
  const rows: { key: string; label: string; sub?: string; count: number; amount: number; medianInst: number | null; avgFirstDay: number | null; avgCurrent: number | null; companies: IpoRecord[] }[] =
    by === 'sector' ? sectors.map(r => ({ ...r, key: r.sector, label: r.sector }))
      : theme.rows.filter(r => group === '전체' || r.group === group).map(r => ({ ...r, key: r.theme, label: r.theme, sub: r.group }));
  const max = Math.max(1, ...rows.map(r => r.count));
  return (
    <section className={s.sec} data-testid="sectors">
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
          <thead><tr><th>{by === 'sector' ? '섹터' : '테마'}</th><th className={s.r}>상장</th><th className={s.wideCol} /><th className={s.r}>공모금액</th><th className={s.r}>기관경쟁률 중간값</th><th className={s.r}>첫날 평균</th><th className={s.r}>현재 평균</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <Fragment key={r.key}>
                <tr data-testid="sector-row" className={s.clickRow} onClick={() => setOpen(open === r.key ? null : r.key)} aria-expanded={open === r.key}>
                  <td><b>{r.label}</b>{r.sub && <small className={s.rowSub}>{r.sub}</small>}</td>
                  <td className={s.r}>{r.count}곳</td>
                  <td className={s.wideCol}><span className={s.sectorBar} data-anim="" style={{ width: `${(r.count / max) * 100}%` }} /></td>
                  <td className={s.r}>{Math.round(r.amount / 1e8).toLocaleString('ko-KR')}억</td>
                  <td className={s.r}>{fmtComp(r.medianInst)}</td>
                  <td className={s.r}>{signed(r.avgFirstDay)}</td>
                  <td className={s.r}>{signed(r.avgCurrent)}</td>
                </tr>
                {open === r.key && <tr><td colSpan={7} className={s.sectorList}>
                  {r.companies.map(c => <Link key={c.id} href={`/company/${c.id}/`}>{c.name}<small>{c.dates.listing!.slice(2, 7).replace('-', '.')}</small></Link>)}
                </td></tr>}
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

