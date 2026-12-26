'use client';
import { openYear } from '@/lib/dates';
import { useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { pricingGroups } from '@/lib/pricing';
import { leadBrokers } from '@/lib/brokers';
import { DASH, MARKET_LABEL, trackLabel, fmtComp, fmtPct, fmtSignedPct, fmtWon, fmtMD, bandPosition, returnOf } from '@/lib/format';
import { StackBar, StackLegend } from './StackBar';
import { SlideLine } from './SlideLine';
import s from './dashboard.module.css';
import { MarketTag } from './MarketTag';

type Unit = 'year' | 'quarter' | 'month';
const UNITS: [Unit, string][] = [['year', '연도별'], ['quarter', '분기별'], ['month', '월별']];

/** 확정공모가 위치와 첫날 수익률을 연도·분기·월별로. 줄을 누르면 회사 목록이 펼쳐진다 */
export function QuarterPricing({ rows, today }: { rows: IpoRecord[]; today: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [unit, setUnit] = useState<Unit>('quarter');
  const [year, setYear] = useState(openYear(today));
  const qs = pricingGroups(rows, today, unit, year);
  const [open, setOpen] = useState<string | null>(null);
  const years = Array.from({ length: thisYear - 2015 }, (_, i) => thisYear - i);
  return (
    <section className={s.pricing} data-testid="quarters">
      <h3>확정공모가와 첫날 수익률</h3>
      <p>상장일 기준, 일반 상장만, 줄을 누르면 회사 목록</p>
      <div className={s.pUnits}>
        {UNITS.map(([u, label]) => (
          <button key={u} type="button" aria-pressed={unit === u} className={unit === u ? s.on : ''} onClick={() => { setUnit(u); setOpen(null); }}>{label}</button>
        ))}
        <SlideLine pick />
        {unit !== 'year' && (
          <select aria-label="연도" value={year} onChange={e => { setYear(Number(e.target.value)); setOpen(null); }}>
            {years.map(y => <option key={y} value={y}>{y}년</option>)}
          </select>
        )}
      </div>
      <div className={s.pLegend}>
        <StackLegend items={[{ label: '상단 초과', tone: 'up2' }, { label: '상단', tone: 'up1' }, { label: '밴드 내', tone: 'mid' }, { label: '하단', tone: 'down1' }, { label: '하단 미만', tone: 'down2' }]} />
        <StackLegend items={[{ label: '100% 이상', tone: 'up2' }, { label: '50~100%', tone: 'up1' }, { label: '0~50%', tone: 'up0' }, { label: '공모가 하회', tone: 'down2' }]} />
      </div>
      {qs.length === 0 && <p className={s.pEmpty}>이 기간에 상장한 회사 없음</p>}
      <div className={s.pHead}><span>{unit === 'year' ? '연도' : unit === 'quarter' ? '분기' : '월'}</span><span className={s.r}>상장</span><span>확정가 위치</span><span className={s.r}>기관경쟁률 중간값</span><span>첫날 종가 수익률</span></div>
      {qs.map(q => (
        <div key={q.quarter} data-testid={`q-${q.quarter}`}>
        <div className={`${s.pRow} ${open === q.quarter ? s.pOpen : ''}`}>
          <button type="button" className={s.pBtn} aria-expanded={open === q.quarter} onClick={() => setOpen(open === q.quarter ? null : q.quarter)}>
            <b>{q.quarter}</b><i aria-hidden className={s.chev} />
          </button>
          <span className={s.r}><b>{q.listed}건</b></span>
          <StackBar live parts={[
            { label: '상단 초과', value: q.band.above, tone: 'up2' }, { label: '상단', value: q.band.top, tone: 'up1' },
            { label: '밴드 내', value: q.band.within, tone: 'mid' }, { label: '하단', value: q.band.bottom, tone: 'down1' },
            { label: '하단 미만', value: q.band.below, tone: 'down2' }]} />
          <span className={s.r}><b>{fmtComp(q.medianComp)}</b><small>{q.compCount}건</small></span>
          <StackBar live parts={[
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
        const p = r.offer.finalPrice, fd = returnOf(r, r.prices.firstDayClose);
        return (
          <li key={r.id}>
            <Link href={`/company/${r.id}/`} className={s.qItem}>
              <span className={s.nm}><b>{r.name}</b><span>{fmtMD(r.dates.listing)} 상장 <MarketTag market={r.market} /> {[trackLabel(r), leadBrokers(r).join(', ')].filter(Boolean).join(', ')}</span></span>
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

