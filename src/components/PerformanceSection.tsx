'use client';
import { useMemo, useState } from 'react';
import type { IpoRecord } from '@/lib/types';
import { FACTORS, METRICS, performanceBy, type Factor } from '@/lib/performance';
import type { LongPrices } from '@/lib/yearly';
import { DASH } from '@/lib/format';
import { SlideLine } from './SlideLine';
import s from './stats.module.css';
import { Roll } from './RollNumber';

const FIRST = 2016;
const signed = (x: number | null) => (x == null ? DASH : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`);

/** 요인(기관경쟁률·밴드 위치·확약 비율·공모 규모·할인율·대표주관·섹터·테마)별 상장 후 수익률 비교 */
export function PerformanceSection({ records, today, long, industry, themes }: { records: IpoRecord[]; today: string; long?: LongPrices; industry?: Record<string, string>; themes?: Record<string, string[]> }) {
  const thisYear = Number(today.slice(0, 4));
  const [factor, setFactor] = useState<Factor>('inst');
  const [stat, setStat] = useState<'avg' | 'median'>('avg');
  const [from, setFrom] = useState(FIRST);
  const [to, setTo] = useState(thisYear);
  const groups = useMemo(() => performanceBy(records, factor, { from, to, today, long, industry, themes }), [records, factor, from, to, today, long, industry, themes]);
  const f = FACTORS.find(x => x.key === factor)!;
  const years = Array.from({ length: thisYear - FIRST + 1 }, (_, i) => thisYear - i);
  return (
    <section data-box="" className={s.sec} data-testid="performance">
      <h2>딜 성과 분석 <small>{f.question}, 확정공모가 대비, 일반 상장</small></h2>
      <div className={s.perfBar}>
        {FACTORS.map(x => <button key={x.key} type="button" className={`${s.chip} ${x.key === factor ? s.on : ''}`} data-set="factor" aria-pressed={x.key === factor} onClick={() => setFactor(x.key)}>{x.label}</button>)}
        <SlideLine pick on='[data-set="factor"][aria-pressed="true"]' />
        <span className={s.perfSep} />
        {(['avg', 'median'] as const).map(k => <button key={k} type="button" className={`${s.chip} ${k === stat ? s.on : ''}`} data-set="stat" aria-pressed={k === stat} onClick={() => setStat(k)}>{k === 'avg' ? '평균' : '중간값'}</button>)}
        <SlideLine pick on='[data-set="stat"][aria-pressed="true"]' />
        <span className={s.perfSep} />
        <select aria-label="시작 연도" className={s.perfSel} value={from} onChange={e => setFrom(Math.min(Number(e.target.value), to))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
        <span className={s.perfTo}>~</span>
        <select aria-label="끝 연도" className={s.perfSel} value={to} onChange={e => setTo(Math.max(Number(e.target.value), from))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
      </div>
      <div className={s.scroll}>
        <table className={`${s.table} ${s.perfT}`} data-testid="perf-table">
          <thead><tr><th>구간</th><th className={s.r}>건수</th>{METRICS.map(m => <th key={m.key} className={s.r}>{m.label}</th>)}{factor === 'broker' && <th className={s.r}>평균 할인율</th>}</tr></thead>
          <tbody><Roll>
            {groups.map(g => (
              <tr key={g.key}>
                <td className={s.yr}>{g.label}</td>
                <td className={s.r}>{g.n}</td>
                {METRICS.map(m => { const c = g.metrics[m.key], v = c[stat]; return (
                  <td key={m.key} className={s.r}>{c.n ? <><b className={v != null && v >= 0 ? s.up : s.down}>{signed(v)}</b><small className={s.excl} title="공모가보다 높은 회사 수 / 값이 있는 회사 수">상회 {c.up}/{c.n}</small></> : DASH}</td>
                ); })}
                {factor === 'broker' && <td className={s.r}>{g.avgDiscount != null ? `${(g.avgDiscount * 100).toFixed(1)}%` : DASH}</td>}
              </tr>
            ))}
          </Roll></tbody>
        </table>
      </div>
      <p className={s.secNote}>1개월~3년은 그 기간이 지난 회사만 셉니다. 2·3년은 KRX 종가 기준입니다. 첫날 수익률이 공모가의 60~400% 밖이면 분할·병합으로 고친 값이라 뺍니다. 할인율은 1 − 확정공모가 ÷ 주당 평가가액.{factor === 'sector' ? ' 섹터는 표준산업분류(DART 기업개황)로 묶었고, 미분류는 업종 코드를 아직 받지 못한 회사입니다.' : factor === 'theme' ? ' 테마는 증권신고서 사업 내용으로 나눴고, 건수가 적은 테마는 한두 회사가 평균을 크게 움직입니다.' : ''}</p>
    </section>
  );
}
