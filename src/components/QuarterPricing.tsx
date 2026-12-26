'use client';
import { useMemo } from 'react';
import { openYear } from '@/lib/dates';
import type { IpoRecord } from '@/lib/types';
import { periodName } from '@/lib/pricing';
import { pricingByPeriod, type PeriodUnit } from '@/lib/yearly';
import { fmtComp, fmtPct, fmtSignedPct } from '@/lib/format';
import { useUrlState } from '@/lib/url-state';
import { PricingGroups } from './PricingGroups';
import { SlideLine } from './SlideLine';
import s from './dashboard.module.css';
import h from './homepricing.module.css';

const UNITS: [PeriodUnit, string][] = [['year', '연도별'], ['quarter', '분기별'], ['month', '월별']];

/** 통계: 확정공모가 위치, 첫날 수익률, 경쟁률, 확약을 연도·분기·월별로 (메인과 같은 양식). 줄을 누르면 회사 목록이 펼쳐진다 */
export function QuarterPricing({ rows, today }: { rows: IpoRecord[]; today: string }) {
  const thisYear = Number(today.slice(0, 4)), mm = today.slice(5, 7);
  const [unit, setUnit] = useUrlState<PeriodUnit>('unit', 'quarter', { ok: u => UNITS.some(([k]) => k === u) });
  const [year, setYear] = useUrlState('year', openYear(today), { ok: y => y >= 2016 && y <= thisYear });
  const items = useMemo(() => pricingByPeriod(rows, today, unit, year).sort((a, b) => a.key.localeCompare(b.key)).map(p => ({ ...p, name: periodName(p.key), listed: p.general })), [rows, today, unit, year]);
  const now = unit === 'year' ? `${thisYear}` : unit === 'quarter' ? `${thisYear}Q${Math.ceil(Number(mm) / 3)}` : `${thisYear}-${mm}`;
  return (
    <>
      <header className={h.head}><h2>확정공모가와 첫날 수익률</h2><small>상장일 기준, 줄을 누르면 회사 목록</small></header>
      <div className={s.pUnits} role="group" aria-label="기간 단위">
        {UNITS.map(([u, label]) => (
          <button key={u} type="button" aria-pressed={unit === u} className={unit === u ? s.on : ''} onClick={() => setUnit(u)}>{label}</button>
        ))}
        <SlideLine pick />
        {unit !== 'year' && (
          <select aria-label="연도" value={year} onChange={e => setYear(Number(e.target.value))}>
            {Array.from({ length: thisYear - 2015 }, (_, i) => thisYear - i).map(y => <option key={y} value={y}>{y}년</option>)}
          </select>
        )}
      </div>
      <PricingGroups key={`${unit}${year}`} items={items} now={now} bars={['band', 'first']} nums={[
        { id: 'comp', title: '경쟁률 중간값', cols: [{ label: '기관', get: p => fmtComp(p.medianInst) }, { label: '일반', get: p => fmtComp(p.medianRetail) }] },
        { id: 'avg', listed: true, title: '평균', cols: [{ label: '확약', get: p => fmtPct(p.avgLockup, 1) }, { label: '첫날', get: p => <b className={p.avgFirstDay == null ? '' : p.avgFirstDay >= 0 ? h.up : h.down}>{fmtSignedPct(p.avgFirstDay)}</b> }] },
      ]} />
    </>
  );
}
