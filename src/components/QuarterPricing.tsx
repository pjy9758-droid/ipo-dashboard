'use client';
import { openYear } from '@/lib/dates';
import { useState } from 'react';
import type { IpoRecord } from '@/lib/types';
import { periodName, pricingGroups } from '@/lib/pricing';
import { fmtComp } from '@/lib/format';
import { PricingGroups } from './PricingGroups';
import { SlideLine } from './SlideLine';
import s from './dashboard.module.css';
import h from './homepricing.module.css';

type Unit = 'year' | 'quarter' | 'month';
const UNITS: [Unit, string][] = [['year', '연도별'], ['quarter', '분기별'], ['month', '월별']];

/** 확정공모가 위치와 첫날 수익률을 연도·분기·월별로. 줄을 누르면 회사 목록이 펼쳐진다 (메인과 같은 양식) */
export function QuarterPricing({ rows, today }: { rows: IpoRecord[]; today: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [unit, setUnit] = useState<Unit>('quarter');
  const [year, setYear] = useState(openYear(today));
  const items = pricingGroups(rows, today, unit, year).reverse().map(q => ({ ...q, key: q.quarter, name: periodName(q.quarter) }));
  const now = pricingGroups(rows, today, unit)[0]?.quarter;
  const years = Array.from({ length: thisYear - 2015 }, (_, i) => thisYear - i);
  return (
    <section data-testid="quarters">
      <header className={h.head}><h2>확정공모가와 첫날 수익률</h2><small>상장일 기준, 일반 상장만, 줄을 누르면 회사 목록</small></header>
      <div className={s.pUnits}>
        {UNITS.map(([u, label]) => (
          <button key={u} type="button" aria-pressed={unit === u} className={unit === u ? s.on : ''} onClick={() => setUnit(u)}>{label}</button>
        ))}
        <SlideLine pick />
        {unit !== 'year' && (
          <select aria-label="연도" value={year} onChange={e => setYear(Number(e.target.value))}>
            {years.map(y => <option key={y} value={y}>{y}년</option>)}
          </select>
        )}
      </div>
      {items.length === 0 ? <p className={s.pEmpty}>이 기간에 상장한 회사 없음</p> : (
        <PricingGroups key={`${unit}${year}`} items={items} now={now} bars={['band', 'first']}
          nums={{ title: '경쟁률 중간값', cols: [{ label: '기관', get: q => fmtComp(q.medianComp) }, { label: '일반', get: q => fmtComp(q.medianRetail) }] }} />
      )}
    </section>
  );
}
