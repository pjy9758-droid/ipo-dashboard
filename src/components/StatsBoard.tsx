'use client';
import { useMemo, useState } from 'react';
import type { IpoRecord, ListingTrack } from '@/lib/types';
import { yearlyStats, trackStats, pricingByPeriod, TRACK_ORDER, type YearStats, type PeriodUnit } from '@/lib/yearly';
import { DASH, TRACK_LABEL, fmtComp, fmtPct, fmtSignedPct } from '@/lib/format';
import { StackBar, StackLegend } from './StackBar';
import { QuarterPricing } from './QuarterPricing';
import { YearCompare } from './YearCompare';
import s from './stats.module.css';

const eok = (x: number) => (x >= 1e12 ? `${(x / 1e12).toFixed(1)}조` : `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`);
const signed = (x: number | null) => <b className={x == null ? '' : x >= 0 ? s.up : s.down}>{fmtSignedPct(x)}</b>;
const mixText = (y: YearStats) => {
  const parts = TRACK_ORDER.filter(t => y.trackMix[t]).map(t => `${TRACK_LABEL[t]} ${y.trackMix[t]}`);
  if (y.trackMix.unknown) parts.push(`미확인 ${y.trackMix.unknown}`);
  return parts.join(' · ') || ' ';
};

/** 2016년 이후 연도별 IPO 시장 통계 */
export function StatsBoard({ records: all, today, asOf }: { records: IpoRecord[]; today: string; asOf: string }) {
  const [track, setTrack] = useState<ListingTrack | 'all'>('all');
  // 트랙을 고르면 모든 섹션이 그 트랙 회사만 센다. 예비심사 중인 회사는 기사로 짐작한 트랙도 쓴다
  const records = useMemo(() => (track === 'all' ? all : all.filter(r => (r.track ?? r.trackHint) === track)), [all, track]);
  const years = useMemo(() => yearlyStats(records, today), [records, today]);
  const tracks = useMemo(() => trackStats(all, today), [all, today]);
  const [unit, setUnit] = useState<PeriodUnit>('year');
  const [pYear, setPYear] = useState(Number(today.slice(0, 4)));
  const periods = useMemo(() => pricingByPeriod(records, today, unit, pYear), [records, today, unit, pYear]);
  const maxListed = Math.max(1, ...years.map(y => y.listed));
  const maxFiled = Math.max(1, ...years.map(y => y.filed));
  const first = years.at(-1)!.year, last = years[0].year;

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <h1>통계</h1>
        <p className={s.sub}>{first}~{last}년 상장·수요예측·상장 후 주가·예비심사 · 기준 {asOf}</p>
        <div className={s.filter} role="group" aria-label="상장 트랙">
          <span className={s.lab}>상장 트랙</span>
          {(['all', ...TRACK_ORDER] as const).map(t => (
            <button key={t} type="button" aria-pressed={track === t} className={`${s.chip} ${track === t ? s.on : ''}`} onClick={() => setTrack(t)}>{t === 'all' ? '전체' : TRACK_LABEL[t]}</button>
          ))}
          {track !== 'all' && <span className={s.muted}>트랙을 확인한 회사만 셈 (증권신고서 문구, 예비심사 중인 회사는 기사 제목으로 짐작)</span>}
        </div>
      </header>

      <YearCompare records={records} years={years} today={today} />

      <section className={s.sec} data-testid="listed">
        <h2>연도별 상장 <small>스팩·리츠·이전상장 포함, 오늘까지 상장한 회사</small></h2>
        <StackLegend items={[{ label: '코스피', tone: 'strong' }, { label: '코스닥', tone: 'mid' }, { label: '코넥스 등', tone: 'light' }]} />
        <ul className={s.bars}>
          {years.map(y => (
            <li key={y.year} data-testid={`y-${y.year}`}>
              <span className={s.yr}>{y.year}</span>
              <StackBar scale={y.listed / maxListed} caption={false} parts={[
                { label: '코스피', value: y.kospi, tone: 'strong' }, { label: '코스닥', value: y.kosdaq, tone: 'mid' },
                { label: '코넥스 등', value: y.listed - y.kospi - y.kosdaq, tone: 'light' }]} />
              <b>{y.listed}곳</b>
              <span className={s.muted}>코스피 {y.kospi} · 코스닥 {y.kosdaq}<small className={s.mix} data-testid="track-mix">{mixText(y)}</small></span>
              <b className={s.amt}>{y.amount ? eok(y.amount) : DASH}</b>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.sec} data-testid="pricing">
        <h2>수요예측 성과 <small>일반 상장 기준, 확정공모가의 희망밴드 안 위치</small></h2>
        <div className={s.filter} role="group" aria-label="기간 단위">
          {([['year', '연도별'], ['quarter', '분기별'], ['month', '월별']] as const).map(([u, label]) => (
            <button key={u} type="button" aria-pressed={unit === u} className={`${s.chip} ${unit === u ? s.on : ''}`} onClick={() => setUnit(u)}>{label}</button>
          ))}
          {unit !== 'year' && (
            <select className={s.sel} aria-label="연도" value={pYear} onChange={e => setPYear(Number(e.target.value))}>
              {years.map(y => <option key={y.year} value={y.year}>{y.year}년</option>)}
            </select>
          )}
        </div>
        <StackLegend items={[{ label: '상단 초과', tone: 'up2' }, { label: '상단', tone: 'up1' }, { label: '밴드 내', tone: 'mid' }, { label: '하단', tone: 'down1' }, { label: '하단 미만', tone: 'down2' }]} />
        <table className={s.table}>
          <thead><tr><th>{unit === 'year' ? '연도' : unit === 'quarter' ? '분기' : '월'}</th><th className={s.r}>일반 상장</th><th className={s.wideCol}>밴드 위치</th><th className={s.r}>상단 이상</th><th className={s.r}>기관경쟁률 중앙값</th><th className={s.r}>확약 비율 평균</th><th className={s.r}>첫날 평균</th></tr></thead>
          <tbody>
            {periods.map(y => { const n = y.band.above + y.band.top + y.band.within + y.band.bottom + y.band.below; return (
              <tr key={y.key} data-testid={unit === 'year' ? `y-${y.key}` : `p-${y.key}`}>
                <td className={s.yr}>{y.label}</td>
                <td className={s.r}>{y.general || DASH}</td>
                <td className={s.wideCol}>{n ? <StackBar parts={[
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

      <section className={s.sec}><QuarterPricing rows={records} today={today} /></section>

      <section className={s.sec} data-testid="after">
        <h2>상장 후 성과 <small>일반 상장 기준, 확정공모가 대비 평균 수익률</small></h2>
        <table className={s.table}>
          <thead><tr><th>연도</th><th className={s.r}>첫날 종가</th><th className={s.r}>현재가</th><th className={s.r}>현재 공모가 하회</th></tr></thead>
          <tbody>
            {years.map(y => (
              <tr key={y.year} data-testid={`y-${y.year}`}>
                <td className={s.yr}>{y.year}</td>
                <td className={s.r}>{signed(y.avgFirstDay)}{y.firstDayExcluded ? <small className={s.excl} title="첫날 가격 범위(공모가의 60~400%)를 벗어난 값은 이후 분할·병합으로 수정된 가격이라 뺌">{y.firstDayExcluded}곳 제외</small> : null}</td>
                <td className={s.r}>{signed(y.avgCurrent)}</td>
                <td className={s.r}>{y.withCurrent ? `${y.belowOfferNow}곳 / ${y.withCurrent}곳 (${Math.round((y.belowOfferNow / y.withCurrent) * 100)}%)` : DASH}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={s.sec} data-testid="review">
        <h2>예비심사 <small>청구한 해 기준</small></h2>
        <StackLegend items={[{ label: '승인', tone: 'ok' }, { label: '미승인', tone: 'alert' }, { label: '철회', tone: 'mid' }, { label: '대기', tone: 'light' }]} />
        <table className={s.table}>
          <thead><tr><th>연도</th><th className={s.r}>청구</th><th className={s.wideCol}>심사 결과</th><th className={s.r}>승인률</th><th className={s.r}>평균 심사 기간</th></tr></thead>
          <tbody>
            {years.map(y => { const decided = y.approved + y.rejected + y.withdrawn; return (
              <tr key={y.year} data-testid={`y-${y.year}`}>
                <td className={s.yr}>{y.year}</td>
                <td className={s.r}>{y.filed || DASH}</td>
                <td className={s.wideCol}>{y.filed ? <StackBar scale={y.filed / maxFiled} parts={[
                  { label: '승인', value: y.approved, tone: 'ok' }, { label: '미승인', value: y.rejected, tone: 'alert' },
                  { label: '철회', value: y.withdrawn, tone: 'mid' }, { label: '대기', value: y.filed - decided, tone: 'light' }]} /> : DASH}</td>
                <td className={s.r}>{decided ? fmtPct(y.approved / decided, 0) : DASH}</td>
                <td className={s.r}>{y.avgReviewDays != null ? `${Math.round(y.avgReviewDays)}일` : DASH}</td>
              </tr>
            ); })}
          </tbody>
        </table>
      </section>

      <section className={s.sec} data-testid="tracks">
        <h2>상장 트랙별 성과 <small>{first}년 이후 일반 상장, 트랙을 확인한 회사만</small></h2>
        {tracks.length === 0 ? <p className={s.muted}>트랙을 확인한 회사가 아직 없음</p> : (
          <table className={s.table}>
            <thead><tr><th>트랙</th><th className={s.r}>회사 수</th><th className={s.r}>기관경쟁률 중앙값</th><th className={s.r}>첫날 평균</th><th className={s.r}>첫날 공모가 하회</th><th className={s.r}>현재 평균</th></tr></thead>
            <tbody>
              {tracks.map(t => (
                <tr key={t.track}>
                  <td className={s.yr}>{TRACK_LABEL[t.track]}</td>
                  <td className={s.r}>{t.n}곳</td>
                  <td className={s.r}>{fmtComp(t.medianInst)}</td>
                  <td className={s.r}>{signed(t.avgFirstDay)}</td>
                  <td className={s.r}>{t.belowOfferFirstDay}곳 ({Math.round((t.belowOfferFirstDay / t.n) * 100)}%)</td>
                  <td className={s.r}>{signed(t.avgCurrent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className={s.note}>
        출처: KIND 상장·예비심사 자료, DART 증권신고서·투자설명서. 수익률은 확정공모가 대비이며 평균은 값이 있는 회사만으로 계산함.
        KIND는 오래된 상장사의 첫날 종가를 이후 액면분할·병합에 맞춰 고친 값으로 주는 경우가 있어, 상장 첫날 가격 범위(공모가의 60~400%)를 벗어난 값은 평균에서 뺌.
        현재가도 그사이 분할·병합·무상증자가 있었다면 공모가와 기준이 달라 실제보다 낮거나 높게 나올 수 있음.
        상장 트랙은 증권신고서 문구로 판단해 일부 회사는 빠지거나 틀릴 수 있음.
      </p>
    </main>
  );
}
