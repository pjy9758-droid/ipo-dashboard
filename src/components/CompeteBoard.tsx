'use client';
import { useMemo, useState } from 'react';
import type { IpoRecord } from '@/lib/types';
import { approvalRates, durations, sectorExpertise, sizeShare } from '@/lib/compete';
import { DASH } from '@/lib/format';
import s from './stats.module.css';

const FIRST = 2016;
const FEW = 5;
type View = 'sector' | 'sizes' | 'approval' | 'durations';
const VIEWS: { key: View; label: string }[] = [
  { key: 'sector', label: '업종 전문성' }, { key: 'sizes', label: '규모별 점유율' },
  { key: 'approval', label: '예비심사 승인율' }, { key: 'durations', label: '청구→상장 기간' },
];
const pct = (x: number | null) => (x == null ? DASH : `${(x * 100).toFixed(0)}%`);
const days = (x: number | null) => (x == null ? DASH : `${Math.round(x)}일`);

/** 주관사 경쟁력: 업종 전문성 · 공모 규모별 점유율 · 예비심사 승인율 · 청구부터 상장까지 걸린 기간 */
export function CompeteBoard({ records, codes, today, asOf }: { records: IpoRecord[]; codes: Record<string, string>; today: string; asOf: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [from, setFrom] = useState(thisYear - 2);
  const [to, setTo] = useState(thisYear);
  const [view, setView] = useState<View>('sector');
  const range = useMemo(() => ({ from, to }), [from, to]);
  const sector = useMemo(() => sectorExpertise(records, codes, range), [records, codes, range]);
  const sizes = useMemo(() => sizeShare(records, range), [records, range]);
  const approval = useMemo(() => approvalRates(records, range), [records, range]);
  const dur = useMemo(() => durations(records, range), [records, range]);
  const years = Array.from({ length: thisYear - FIRST + 1 }, (_, i) => thisYear - i);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <h1>주관사 경쟁력</h1>
        <p className={s.sub}>일반 상장 기준 · 공동주관은 증권사마다 1건 · 기준 {asOf}</p>
      </header>
      <section className={s.sec}>
      <div className={s.perfBar} data-testid="compete-tabs">
        {VIEWS.map(v => <button key={v.key} type="button" className={`${s.chip} ${v.key === view ? s.on : ''}`} aria-pressed={v.key === view} onClick={() => setView(v.key)}>{v.label}</button>)}
        <span className={s.perfSep} />
        <select aria-label="시작 연도" className={s.perfSel} value={from} onChange={e => setFrom(Math.min(Number(e.target.value), to))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
        <span className={s.perfTo}>~</span>
        <select aria-label="끝 연도" className={s.perfSel} value={to} onChange={e => setTo(Math.max(Number(e.target.value), from))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
        <span className={s.perfTo}>5건 미만은 흐리게</span>
      </div>
      {view === 'sector' && (
        <div data-testid="sector">
          <p className={s.panelCap}>대표주관한 상장을 섹터로 나눈 건수 · 가장 많은 섹터 표시</p>
        <div className={s.scroll}>
          <table className={s.table}>
            <thead><tr><th>증권사</th><th className={s.r}>상장</th><th>주력 섹터</th>{sector.sectors.map(x => <th key={x} className={s.r}>{x}</th>)}</tr></thead>
            <tbody>{sector.rows.map(r => (
              <tr key={r.broker} data-few={r.total < FEW} className={r.total < FEW ? s.few : ''}>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.total}</td><td>{r.top ?? DASH}</td>
                {sector.sectors.map(x => <td key={x} className={s.r}>{r.cells[x] ? <>{r.cells[x]}<small className={s.excl}>{pct(r.cells[x] / r.total)}</small></> : <span className={s.zero}>·</span>}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
        </div>
      )}
      {view === 'sizes' && (
        <div data-testid="sizes">
          <p className={s.panelCap}>딜 건수 기준 상위 5곳</p>
        <div className={s.sizeGrid}>
          {sizes.map(b => (
            <div key={b.key}>
              <h3>{b.label} <small>{b.deals}건</small></h3>
              {b.ranks.length ? <ol>{b.ranks.slice(0, 5).map(x => (
                <li key={x.broker}><span>{x.broker}</span><i style={{ width: `${x.share * 100}%` }} /><b>{x.n}건 · {pct(x.share)}</b></li>
              ))}</ol> : <p className={s.secNote}>딜 없음</p>}
            </div>
          ))}
        </div>
        </div>
      )}
      {view === 'approval' && (
        <div data-testid="approval">
          <p className={s.panelCap}>상장주선인 기준, 결과가 나온 해 · 승인율은 철회를 뺀 승인 ÷ (승인 + 미승인)</p>
        <div className={s.scroll}>
          <table className={s.table}>
            <thead><tr><th>증권사</th><th className={s.r}>결과</th><th className={s.r}>승인</th><th className={s.r}>미승인</th><th className={s.r}>철회</th><th className={s.r}>승인율</th><th className={s.r}>철회율</th></tr></thead>
            <tbody>{approval.map(r => (
              <tr key={r.broker} data-few={r.total < FEW} className={r.total < FEW ? s.few : ''}>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.total}</td><td className={s.r}>{r.approved}</td>
                <td className={s.r}>{r.rejected ? <b className={s.down}>{r.rejected}</b> : 0}</td><td className={s.r}>{r.withdrawn}</td>
                <td className={s.r}><b>{pct(r.approvalRate)}</b></td><td className={s.r}>{pct(r.withdrawalRate)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className={s.secNote}>철회는 회사 사정(시장 상황, 실적 변화)인 경우가 많아 승인율에서 뺍니다.</p>
        </div>
      )}
      {view === 'durations' && (
        <div data-testid="durations">
          <p className={s.panelCap}>상장한 해 기준, 단계별 걸린 날의 중간값</p>
        <div className={s.scroll}>
          <table className={s.table}>
            <thead><tr><th>증권사</th><th className={s.r}>상장</th><th className={s.r}>청구 → 심사 결과</th><th className={s.r}>결과 → 신고서</th><th className={s.r}>신고서 → 상장</th><th className={s.r}>청구 → 상장</th></tr></thead>
            <tbody>{dur.map(r => (
              <tr key={r.broker} data-few={r.broker !== '전체' && r.n < FEW} className={`${r.broker === '전체' ? s.allRow : ''} ${r.broker !== '전체' && r.n < FEW ? s.few : ''}`}>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.n}</td><td className={s.r}>{days(r.review)}</td>
                <td className={s.r}>{days(r.toFiling)}</td><td className={s.r}>{days(r.toListing)}</td><td className={s.r}><b>{days(r.total)}</b></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className={s.secNote}>중간값이라 일부 오래 걸린 딜에 덜 끌려갑니다. 날짜가 빠진 단계는 그 회사만 뺍니다.</p>
        </div>
      )}
      </section>
    </main>
  );
}
