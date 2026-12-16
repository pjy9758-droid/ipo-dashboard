'use client';
import { useState } from "react";
import type { YearStats } from '@/lib/yearly';
import { DASH, fmtComp, fmtPct, fmtSignedPct } from '@/lib/format';
import s from './stats.module.css';

type Kind = 'count' | 'money' | 'share' | 'ratio' | 'comp' | 'days';
interface Metric { key: string; label: string; kind: Kind; get: (y: YearStats) => number | null }

const bandN = (y: YearStats) => y.band.above + y.band.top + y.band.within + y.band.bottom + y.band.below;
const METRICS: Metric[] = [
  { key: 'listed', label: '상장', kind: 'count', get: y => y.listed },
  { key: 'amount', label: '공모금액', kind: 'money', get: y => y.amount },
  { key: 'topShare', label: '밴드 상단 이상', kind: 'share', get: y => (bandN(y) ? (y.band.above + y.band.top) / bandN(y) : null) },
  { key: 'medianInst', label: '기관경쟁률 중앙값', kind: 'comp', get: y => y.medianInst },
  { key: 'lockup', label: '확약 비율 평균', kind: 'share', get: y => y.avgLockup },
  { key: 'firstDay', label: '첫날 수익률 평균', kind: 'ratio', get: y => y.avgFirstDay },
  { key: 'current', label: '현재 수익률 평균', kind: 'ratio', get: y => y.avgCurrent },
  { key: 'filed', label: '예비심사 청구', kind: 'count', get: y => y.filed },
  { key: 'approved', label: '예비심사 승인', kind: 'count', get: y => y.approved },
  { key: 'reviewDays', label: '평균 심사 기간', kind: 'days', get: y => y.avgReviewDays },
];

const eok = (x: number) => `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`;
function value(kind: Kind, x: number | null): string {
  if (x == null) return DASH;
  switch (kind) {
    case 'count': return `${x}곳`;
    case 'money': return x ? eok(x) : DASH;
    case 'share': return fmtPct(x, 1);
    case 'ratio': return fmtSignedPct(x);
    case 'comp': return fmtComp(x);
    case 'days': return `${Math.round(x)}일`;
  }
}
/** 변화: 건수·금액은 차이와 증감률, 비율은 %p, 경쟁률·일수는 차이 */
function delta(kind: Kind, a: number | null, b: number | null): { txt: string; sign: number } {
  if (a == null || b == null || (kind === 'money' && (!a || !b))) return { txt: DASH, sign: 0 };
  const d = b - a, sign = Math.sign(d), sg = d > 0 ? '+' : d < 0 ? '-' : '±';
  const rate = a ? ` (${d >= 0 ? '+' : '-'}${Math.round(Math.abs(d / a) * 100)}%)` : '';
  switch (kind) {
    case 'count': return { txt: `${sg}${Math.abs(d)}곳${rate}`, sign };
    case 'money': return { txt: `${sg}${eok(Math.abs(d))}${rate}`, sign };
    case 'share': case 'ratio': return { txt: `${sg}${(Math.abs(d) * 100).toFixed(1)}%p`, sign };
    case 'comp': return { txt: `${sg}${Math.abs(d).toFixed(1)}`, sign };
    case 'days': return { txt: `${sg}${Math.round(Math.abs(d))}일`, sign };
  }
}

/** 두 해를 골라 핵심 지표를 나란히 비교 (기본: 작년 → 올해) */
export function YearCompare({ years, today }: { years: YearStats[]; today: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [a, setA] = useState(thisYear - 1);
  const [b, setB] = useState(thisYear);
  const ya = years.find(y => y.year === a), yb = years.find(y => y.year === b);
  const until = `${Number(today.slice(5, 7))}.${Number(today.slice(8, 10))}까지`;
  const pick = (label: string, v: number, set: (n: number) => void) => (
    <select aria-label={label} className={s.sel} value={v} onChange={e => set(Number(e.target.value))}>
      {years.map(y => <option key={y.year} value={y.year}>{y.year}년{y.year === thisYear ? ` (${until})` : ''}</option>)}
    </select>
  );
  return (
    <section className={s.sec} data-testid="compare">
      <h2>연도 비교 <small>수요예측·수익률은 일반 상장 기준, 상장 건수·공모금액은 전체, 심사 지표는 청구 연도 기준</small></h2>
      <div className={s.cmpPick}>{pick('기준 연도', a, setA)}<span>→</span>{pick('비교 연도', b, setB)}</div>
      <ul className={s.cards}>
        {METRICS.map(m => {
          const va = ya ? m.get(ya) : null, vb = yb ? m.get(yb) : null;
          const d = delta(m.kind, va, vb);
          return (
            <li key={m.key} data-testid={`cmp-${m.key}`}>
              <span className={s.cardLab}>{m.label}</span>
              <div className={s.cardVals}><span>{value(m.kind, va)}</span><b>{value(m.kind, vb)}</b></div>
              <em data-testid="delta" className={d.sign > 0 ? s.up : d.sign < 0 ? s.down : ''}>{d.txt}</em>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
