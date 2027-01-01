'use client';
import { useTween } from './useTween';
import { Roll, RollNumber } from './RollNumber';
import { openYear } from '@/lib/dates';
import { useState } from "react";
import type { IpoRecord } from '@/lib/types';
import { ALL_TYPES, yearAsOf, cumulativeListings, type YearStats } from '@/lib/yearly';
import { DASH, fmtComp, fmtPct, fmtSignedPct } from '@/lib/format';
import { SlideLine } from './SlideLine';
import s from './stats.module.css';

type Kind = 'count' | 'money' | 'share' | 'ratio' | 'comp' | 'days';
interface Metric { key: string; label: string; kind: Kind; get: (y: YearStats) => number | null }

const bandN = (y: YearStats) => y.band.above + y.band.top + y.band.within + y.band.bottom + y.band.below;
const METRICS: Metric[] = [
  { key: 'listed', label: '상장', kind: 'count', get: y => y.listed },
  { key: 'amount', label: '공모금액', kind: 'money', get: y => y.amount },
  { key: 'topShare', label: '밴드 상단 이상', kind: 'share', get: y => (bandN(y) ? (y.band.above + y.band.top) / bandN(y) : null) },
  { key: 'medianInst', label: '기관경쟁률 중간값', kind: 'comp', get: y => y.medianInst },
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
export function YearCompare({ records, years, today }: { records: IpoRecord[]; years: YearStats[]; today: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [a, setA] = useState(openYear(today) - 1);
  const [b, setB] = useState(openYear(today));
  const [same, setSame] = useState(openYear(today) === thisYear);   // 1~3월은 끝난 두 해를 견주므로 연간 전체로 시작한다
  const mmdd = today.slice(5, 10);
  const md = `${Number(today.slice(5, 7))}.${Number(today.slice(8, 10))}`;
  const until = `${md}까지`;
  const ya = same ? yearAsOf(records, a, mmdd, ALL_TYPES) : years.find(y => y.year === a);
  const yb = same ? yearAsOf(records, b, mmdd, ALL_TYPES) : years.find(y => y.year === b);
  const pick = (label: string, v: number, set: (n: number) => void) => (
    <select aria-label={label} className={s.sel} value={v} onChange={e => set(Number(e.target.value))}>
      {years.map(y => <option key={y.year} value={y.year}>{y.year}년{y.year === thisYear ? ` (${until})` : ''}</option>)}
    </select>
  );
  return (
    <section data-box="" className={s.sec} data-testid="compare">
      <h2>연도 비교 <small>심사 지표는 청구 연도 기준</small></h2>
      <div className={s.cmpPick}>{pick('기준 연도', a, setA)}<span>→</span>{pick('비교 연도', b, setB)}
        <span className={s.seg} role="group" aria-label="비교 기간">
          <button type="button" aria-pressed={same} className={same ? s.on : ''} onClick={() => setSame(true)}>같은 시점 (1.1~{md})</button>
          <button type="button" aria-pressed={!same} className={!same ? s.on : ''} onClick={() => setSame(false)}>연간 전체</button>
          <SlideLine pick />
        </span></div>
      <ul className={s.cards}>
        {METRICS.map(m => {
          const va = ya ? m.get(ya) : null, vb = yb ? m.get(yb) : null;
          const d = delta(m.kind, va, vb);
          return (
            <li key={m.key} data-testid={`cmp-${m.key}`}>
              <span className={s.cardLab}>{m.label}</span>
              <div className={s.cardVals}><span><RollNumber>{value(m.kind, va)}</RollNumber></span><b><RollNumber>{value(m.kind, vb)}</RollNumber></b></div>
              <em data-testid="delta" className={d.sign > 0 ? s.up : d.sign < 0 ? s.down : ''}><Roll>{d.txt}</Roll></em>
            </li>
          );
        })}
      </ul>
      <Cumulative records={records} a={a} b={b} thisYear={thisYear} mmdd={mmdd} md={md} />
    </section>
  );
}

/** 두 해의 월별 누적 상장 건수 선 그래프. 올해 선은 오늘에서 멈춘다 */
function Cumulative({ records, a, b, thisYear, mmdd, md }: { records: IpoRecord[]; a: number; b: number; thisYear: number; mmdd: string; md: string }) {
  const line = (y: number) => cumulativeListings(records, y, y === thisYear ? mmdd : undefined, ALL_TYPES);
  const la = line(a), lb = line(b);
  const max = Math.max(1, ...[...la, ...lb].map(v => v ?? 0));
  const W = 1200, H = 200, X = (i: number) => 20 + (i * (W - 40)) / 11;
  const ys = useTween([...la, ...lb].map(v => (v == null ? null : H - 24 - (v / max) * (H - 44))));   // 연도를 바꾸면 선이 새 자리로 옮겨 간다
  const path = (vs: (number | null)[]) => vs.map((v, i) => (v == null ? '' : `${i && vs[i - 1] != null ? 'L' : 'M'}${X(i).toFixed(1)},${v.toFixed(1)}`)).join('');
  const last = (vs: (number | null)[]) => [...vs].reverse().find(v => v != null) ?? 0;
  const sameA = yearAsOf(records, a, mmdd, ALL_TYPES)?.listed ?? 0;
  return (
    <div className={s.cum} data-testid="cumulative">
      <div className={s.cumHead}>
        <span>누적 상장</span>
        <span className={s.cumB} data-testid={`end-${b}`}><Roll>{b} {last(lb)}곳</Roll></span>
        <span className={s.cumA} data-testid={`end-${a}`}><Roll>{a} {last(la)}곳</Roll></span>
        <span className={s.muted} data-testid={`same-${a}`}><Roll>{a}년 같은 시점 {md} {sameA}곳</Roll></span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${a}년과 ${b}년 월별 누적 상장`}>
        {Array.from({ length: 12 }, (_, i) => <text key={i} x={X(i)} y={H - 6} textAnchor="middle" className={s.cumTick}>{i + 1}월</text>)}
        <path d={path(ys.slice(0, 12))} data-year={a} className={s.cumLineA} />
        <path d={path(ys.slice(12))} data-year={b} className={s.cumLineB} />
      </svg>
    </div>
  );
}
