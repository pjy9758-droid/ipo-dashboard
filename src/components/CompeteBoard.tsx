'use client';
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { approvalRates, durations, sectorExpertise, sizeShare, themeMatrix } from '@/lib/compete';
import { THEME_GROUPS } from '@/lib/themes';
import { DASH } from '@/lib/format';
import s from './stats.module.css';
import { FitLine } from './FitLine';

const FIRST = 2016;
type View = 'sector' | 'sizes' | 'approval' | 'durations';
const VIEWS: { key: View; label: string }[] = [
  { key: 'sector', label: '업종 전문성' }, { key: 'sizes', label: '규모별 점유율' },
  { key: 'approval', label: '예비심사 승인율' }, { key: 'durations', label: '청구→상장 기간' },
];
const pct = (x: number | null) => (x == null ? DASH : `${(x * 100).toFixed(0)}%`);
/** 비율이 클수록 진한 빨강 (글씨가 읽히게 최대 0.55) */
const heat = (share: number) => `rgba(200, 40, 62, ${Math.min(0.55, 0.06 + share * 0.9).toFixed(3)})`;
const eok = (x: number) => `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`;
const days = (x: number | null) => (x == null ? DASH : `${Math.round(x)}일`);

/** 주관사 경쟁력: 업종 전문성 · 공모 규모별 점유율 · 예비심사 승인율 · 청구부터 상장까지 걸린 기간 */
export function CompeteBoard({ records, codes, themes = {}, today, asOf }: { records: IpoRecord[]; codes: Record<string, string>; themes?: Record<string, string[]>; today: string; asOf: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [from, setFrom] = useState(thisYear - 2);
  const [to, setTo] = useState(thisYear);
  const [view, setView] = useState<View>('sector');
  const range = useMemo(() => ({ from, to }), [from, to]);
  const sector = useMemo(() => sectorExpertise(records, codes, range), [records, codes, range]);
  const [by, setBy] = useState<'sector' | 'theme'>('sector');
  const [group, setGroup] = useState<string>('전체');
  const [tPick, setTPick] = useState<{ theme: string; broker: string } | null>(null);
  const tm = useMemo(() => themeMatrix(records, themes, range, group), [records, themes, range, group]);
  const sizes = useMemo(() => sizeShare(records, range), [records, range]);
  const [sizeBy, setSizeBy] = useState<'n' | 'amount'>('n');
  const approval = useMemo(() => approvalRates(records, range), [records, range]);
  const dur = useMemo(() => durations(records, range), [records, range]);
  const years = Array.from({ length: thisYear - FIRST + 1 }, (_, i) => thisYear - i);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>주관사 경쟁력</FitLine>
        <FitLine as="p" className={s.sub} min={11} testId="compete-sub">{`일반 상장 · 공동주관 딜은 각 증권사에 1건씩 · ${asOf.slice(5).replace('-', '.')} 기준`}</FitLine>
      </header>
      <section className={s.sec}>
      <div className={s.perfBar} data-testid="compete-tabs">
        {VIEWS.map(v => <button key={v.key} type="button" className={`${s.chip} ${v.key === view ? s.on : ''}`} aria-pressed={v.key === view} onClick={() => setView(v.key)}>{v.label}</button>)}
        <span className={s.perfSep} />
        <select aria-label="시작 연도" className={s.perfSel} value={from} onChange={e => setFrom(Math.min(Number(e.target.value), to))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
        <span className={s.perfTo}>~</span>
        <select aria-label="끝 연도" className={s.perfSel} value={to} onChange={e => setTo(Math.max(Number(e.target.value), from))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
      </div>
      {view === 'sector' && (
        <div className={s.subBar}>
          {(['sector', 'theme'] as const).map(k => <button key={k} type="button" className={`${s.chip} ${by === k ? s.on : ''}`} aria-pressed={by === k} onClick={() => setBy(k)}>{k === 'sector' ? '섹터별' : '테마별'}</button>)}
        </div>
      )}
      {view === 'sector' && by === 'sector' && (
        <div data-testid="sector">
          <p className={s.panelCap}>대표주관한 상장을 섹터로 나눈 건수 · 칸 색은 그 증권사 딜 중 비율 (진할수록 높음) · 가장 많은 섹터 표시<span className={s.swipe}> · 옆으로 밀면 섹터 전체</span></p>
        <div className={s.scroll}>
          <table className={`${s.table} ${s.fixed}`}>
            {/* 섹터 칸은 모두 같은 너비 */}
            <colgroup><col style={{ width: 96 }} /><col style={{ width: 56 }} /><col style={{ width: 146 }} />{sector.sectors.map(x => <col key={x} data-sector="" style={{ width: `calc((100% - 298px) / ${sector.sectors.length})` }} />)}</colgroup>
            <thead><tr><th>증권사</th><th className={s.r}>상장</th><th>주력 섹터</th>{sector.sectors.map(x => <th key={x} className={`${s.r} ${s.secTh}`}>{x}</th>)}</tr></thead>
            <tbody>
              <tr className={s.allRow} data-testid="sector-total">
                <td className={s.yr}>전체</td><td className={s.r}>{sector.totals.total}</td><td>{sector.sectors[0] ?? DASH}</td>
                {sector.sectors.map(x => { const n = sector.totals.cells[x] ?? 0, share = sector.totals.total ? n / sector.totals.total : 0;
                  return <td key={x} className={`${s.r} ${s.heat}`} data-share={String(Math.round(share * 1000) / 1000)} style={{ backgroundColor: heat(share) }}>{n}<small className={s.excl}>{pct(share)}</small></td>; })}
              </tr>
              {sector.rows.map(r => (
              <tr key={r.broker}>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.total}</td><td>{r.top ?? DASH}</td>
                {sector.sectors.map(x => {
                  const share = r.cells[x] ? r.cells[x] / r.total : 0;
                  return <td key={x} className={`${s.r} ${s.heat}`} {...(share ? { 'data-share': String(Math.round(share * 1000) / 1000), style: { backgroundColor: heat(share) } } : {})}>
                    {r.cells[x] ? <>{r.cells[x]}<small className={s.excl}>{pct(share)}</small></> : <span className={s.zero}>·</span>}</td>;
                })}
              </tr>
            ))}
            </tbody>
          </table>
        </div>
        </div>
      )}
      {view === 'sector' && by === 'theme' && (
        <div data-testid="themes">
          <div className={s.groupBar}>
            {['전체', ...THEME_GROUPS.map(g => g.group)].map(g => <button key={g} type="button" className={`${s.chip} ${s.small} ${group === g ? s.on : ''}`} aria-pressed={group === g} onClick={() => { setGroup(g); setTPick(null); }}>{g}</button>)}
          </div>
          <p className={s.panelCap}>증권신고서 사업 내용으로 나눈 테마 · 한 회사가 여러 테마에 들어감 · 칸을 누르면 회사 · 확인 {tm.covered}곳 / 상장 {tm.listed}곳<span className={s.swipe}> · 옆으로 밀면 전체</span></p>
          {tm.rows.length ? (
        <div className={s.scroll}>
          <table className={`${s.table} ${s.fixed}`}>
            <colgroup><col style={{ width: 96 }} /><col style={{ width: 56 }} /><col style={{ width: 146 }} />{tm.cols.map(x => <col key={x} style={{ width: `calc((100% - 298px) / ${tm.cols.length})` }} />)}</colgroup>
            <thead><tr><th>증권사</th><th className={s.r}>상장</th><th>{group === '전체' ? '주력 분야' : '주력 테마'}</th>{tm.cols.map(x => <th key={x} className={`${s.r} ${s.secTh}`}>{x}</th>)}</tr></thead>
            <tbody>
              <tr className={s.allRow} data-testid="theme-total">
                <td className={s.yr}>전체</td><td className={s.r}>{tm.totals.total}</td><td>{tm.cols[0] ?? DASH}</td>
                {tm.cols.map(x => { const n = tm.totals.cells[x] ?? 0, share = tm.totals.total ? n / tm.totals.total : 0;
                  return <td key={x} className={`${s.r} ${s.heat}`} data-share={String(Math.round(share * 1000) / 1000)} style={{ backgroundColor: heat(share) }}>{n}<small className={s.excl}>{pct(share)}</small></td>; })}
              </tr>
              {tm.rows.map(r => (
              <Fragment key={r.broker}>
              <tr>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.total}</td><td>{r.top ?? DASH}</td>
                {tm.cols.map(x => {
                  const list = r.cells[x] ?? [];
                  const share = list.length / r.total;
                  const on = tPick?.theme === x && tPick.broker === r.broker;
                  return <td key={x} className={`${s.r} ${s.heat}`} {...(list.length ? { 'data-share': String(Math.round(share * 1000) / 1000), style: { backgroundColor: heat(share) } } : {})}>
                    {list.length ? <button type="button" className={s.cellBtn} aria-expanded={on} aria-label={`${r.broker} ${x} ${list.length}곳`}
                      onClick={() => setTPick(on ? null : { theme: x, broker: r.broker })}>{list.length}<small className={s.excl}>{pct(share)}</small></button> : <span className={s.zero}>·</span>}</td>;
                })}
              </tr>
              {tPick?.broker === r.broker && r.cells[tPick.theme] && (
                <tr className={s.pickRow}><td colSpan={3 + tm.cols.length} data-testid="theme-picks"><b>{r.broker}</b> · {tPick.theme} {r.cells[tPick.theme].length}곳 {r.cells[tPick.theme].map(c => <Link key={c.id} href={`/company/${c.id}/`}>{c.name}</Link>)}</td></tr>
              )}
              </Fragment>
            ))}
            </tbody>
          </table>
        </div>
          ) : <p className={s.secNote}>{tm.covered ? '이 분야 상장 없음' : '테마 수집 중 (몇 번의 수집에 걸쳐 채워짐)'}</p>}
        </div>
      )}
      {view === 'sizes' && (
        <div data-testid="sizes">
          <div className={s.subBar}>
            {(['n', 'amount'] as const).map(k => <button key={k} type="button" className={`${s.chip} ${sizeBy === k ? s.on : ''}`} aria-pressed={sizeBy === k} onClick={() => setSizeBy(k)}>{k === 'n' ? '딜 건수' : '공모금액'}</button>)}
          </div>
          <p className={s.panelCap}>{sizeBy === 'n' ? '딜 건수 기준 상위 10곳 · 공동주관은 각자 1건' : '공모금액 기준 상위 10곳 · 공동주관은 금액을 똑같이 나눔'}</p>
        <div className={s.sizeGrid}>
          {sizes.map(b => {
            const ranked = [...b.ranks].sort((x, y) => (sizeBy === 'n' ? y.n - x.n : y.amount - x.amount));
            const list = ranked.slice(0, 10);
            const max = Math.max(...list.map(x => (sizeBy === 'n' ? x.share : x.amountShare)), 0.0001);
            return (
              <div key={b.key} data-testid={`band-${b.key}`}>
                <h3>{b.label} <small>{b.deals}건 · {eok(b.amount)}</small></h3>
                <p className={s.bandSub}>공모금액 중간값 {b.median == null ? DASH : eok(b.median)}</p>
                {list.length ? <ol>{list.map(x => {
                  const v = sizeBy === 'n' ? x.share : x.amountShare;
                  return (
                    <li key={x.broker}>
                      <em>{ranked.indexOf(x) + 1}</em><span>{x.broker}</span><i style={{ width: `${(v / max) * 100}%` }} />
                      <b>{sizeBy === 'n' ? `${x.n}건` : eok(x.amount)} · {pct(v)}</b>
                    </li>
                  );
                })}</ol> : <p className={s.secNote}>딜 없음</p>}
              </div>
            );
          })}
        </div>
        </div>
      )}
      {view === 'approval' && (
        <div data-testid="approval">
          <p className={s.panelCap}>상장주선인 기준, 결과가 나온 해 · 승인율은 철회를 뺀 승인 ÷ (승인 + 미승인)</p>
        <div className={s.scroll}>
          <table className={`${s.table} ${s.rateT}`}>
            <thead><tr><th>증권사</th><th className={s.r}>결과</th><th className={s.r}>승인</th><th className={s.r}>미승인</th><th className={s.r}>철회</th><th className={s.r}>승인율</th><th className={s.r}>철회율</th></tr></thead>
            <tbody>{approval.map(r => (
              <tr key={r.broker}>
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
          <table className={`${s.table} ${s.durT}`}>
            <thead><tr><th>증권사</th><th className={s.r}>상장</th><th className={s.r}>청구 → 심사 결과</th><th className={s.r}>결과 → 신고서</th><th className={s.r}>신고서 → 상장</th><th className={s.r}>청구 → 상장</th></tr></thead>
            <tbody>{dur.map(r => (
              <tr key={r.broker} className={r.broker === '전체' ? s.allRow : ''}>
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
