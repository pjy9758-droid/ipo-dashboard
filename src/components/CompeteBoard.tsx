'use client';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { approvalRates, durations, sectorExpertise, sizeShare, themeMatrix, type PickCo } from '@/lib/compete';
import { MarketTag } from './MarketTag';
import { DASH, fmtYMD } from '@/lib/format';
import { useUrlState } from '@/lib/url-state';
import { SlideLine } from './SlideLine';
import s from './stats.module.css';
import { HScroll } from './HScroll';
import { FilterBar, FilterGroup } from './FilterGroup';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';
import { Roll } from './RollNumber';
import { competeSheets } from '@/lib/work-sheets';

const FIRST = 2016;
type View = 'sector' | 'sizes' | 'approval' | 'durations';
/** 폰에서는 앞뒤 말(pre, post)을 빼 네 단추를 한 줄에 둔다 */
const VIEWS: { key: View; pre?: string; label: string; post?: string }[] = [
  { key: 'sector', label: '업종', post: ' 전문성' }, { key: 'sizes', label: '규모별', post: ' 점유율' },
  { key: 'approval', pre: '예비', label: '심사 승인율' }, { key: 'durations', label: '청구→상장', post: ' 기간' },
];
const pct = (x: number | null) => (x == null ? DASH : `${(x * 100).toFixed(0)}%`);
/** 비율이 클수록 진한 빨강 (글씨가 읽히게 최대 0.55) */
const heat = (share: number) => `rgba(200, 40, 62, ${Math.min(0.55, 0.06 + share * 0.9).toFixed(3)})`;
/** 전체 줄은 회색 (증권사 줄과 구분) */
const heatGrey = (share: number) => `rgba(100, 110, 125, ${Math.min(0.45, 0.12 + share * 0.8).toFixed(3)})`;
const eok = (x: number) => `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`;
const days = (x: number | null) => (x == null ? DASH : `${Math.round(x)}일`);

/** 주관사 경쟁력: 업종 전문성 · 공모 규모별 점유율 · 예비심사 승인율 · 청구부터 상장까지 걸린 기간 */
export function CompeteBoard({ records: all, codes, themes = {}, today, asOf }: { records: IpoRecord[]; codes: Record<string, string>; themes?: Record<string, string[]>; today: string; asOf: string }) {
  const thisYear = Number(today.slice(0, 4));
  // 상장 예정일만 잡힌 회사는 아직 상장 건수에 넣지 않는다
  const records = useMemo(() => all.map(r => (r.dates.listing && r.dates.listing > today ? { ...r, dates: { ...r.dates, listing: undefined } } : r)), [all, today]);
  const [from, setFrom] = useUrlState('y1', thisYear - 2, { ok: y => y >= FIRST && y <= thisYear });
  const [to, setTo] = useUrlState('y2', thisYear, { ok: y => y >= FIRST && y <= thisYear });
  const [view, setView] = useUrlState<View>('view', 'sector', { keep: true });
  const range = useMemo(() => ({ from, to }), [from, to]);
  const sector = useMemo(() => sectorExpertise(records, codes, range), [records, codes, range]);
  const [by, setBy] = useUrlState<'sector' | 'theme'>('by', 'theme', { keep: true, ok: v => v === 'sector' || v === 'theme' });
  const [pick, setPick] = useState<{ t: 'sector' | 'theme'; row: string; col: string } | null>(null);
  const tm = useMemo(() => themeMatrix(records, themes, range), [records, themes, range]);
  const sizes = useMemo(() => sizeShare(records, range), [records, range]);
  const [sizeBy, setSizeBy] = useUrlState<'n' | 'amount'>('size', 'n', { keep: true, ok: v => v === 'n' || v === 'amount' });
  const approval = useMemo(() => approvalRates(records, range), [records, range]);
  const dur = useMemo(() => durations(records, range), [records, range]);
  const years = Array.from({ length: thisYear - FIRST + 1 }, (_, i) => thisYear - i);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>주관사 업종별 강점</FitLine>
        <FitLine as="p" className={s.sub} min={11} testId="compete-sub">{`일반 상장, 공동주관 딜은 각 증권사에 1건씩, ${fmtYMD(asOf)} 기준`}</FitLine>
        <XlsxButton title="업종별 강점" asOf={asOf} note={[['기간', `${from}년 ~ ${to}년`]]} sheets={() => competeSheets({ sector, theme: tm, sizes, approval, dur })} />
      </header>
      <section className={s.sec}>
      <FilterBar>
      <FilterGroup label="보기" aria="경쟁력 보기" testId="compete-tabs">
        {VIEWS.map(v => <button key={v.key} type="button" className={`${s.chip} ${v.key === view ? s.on : ''}`} aria-label={`${v.pre ?? ''}${v.label}${v.post ?? ''}`} aria-pressed={v.key === view} onClick={() => setView(v.key)}>{v.pre && <span className={s.part}>{v.pre}</span>}{v.label}{v.post && <span className={s.part}>{v.post}</span>}</button>)}
        <SlideLine pick />
      </FilterGroup>
      <FilterGroup label="기간" aria="기간 고르기">
        <select aria-label="시작 연도" className={s.perfSel} value={from} onChange={e => setFrom(Math.min(Number(e.target.value), to))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
        <span className={s.perfTo}>~</span>
        <select aria-label="끝 연도" className={s.perfSel} value={to} onChange={e => setTo(Math.max(Number(e.target.value), from))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
      </FilterGroup>
      {view === 'sector' && (
        <FilterGroup label="분류" aria="업종 분류" newLine>
          {(['theme', 'sector'] as const).map(k => <button key={k} type="button" className={`${s.chip} ${by === k ? s.on : ''}`} aria-pressed={by === k} onClick={() => setBy(k)}>{k === 'sector' ? '섹터별' : '테마별'}</button>)}
          <SlideLine pick />
        </FilterGroup>
      )}
      </FilterBar>
      {view === 'sector' && by === 'sector' && (
        <div data-box="" data-testid="sector">
          <p className={s.panelCap}>대표주관한 상장을 섹터로 나눈 건수, 칸 색은 그 증권사 딜 중 비율 (진할수록 높음), 가장 많은 섹터 표시<span className={s.swipe}>, 옆으로 밀면 섹터 전체</span></p>
        <HScroll className={s.scroll}>
          <table className={`${s.table} ${s.fixed} ${s.narrow} ${s.fill}`}>
            {/* 섹터 칸은 남은 너비를 똑같이 나눠 화면을 꽉 채운다 */}
            <colgroup><col style={{ width: 72 }} /><col style={{ width: 48 }} /><col style={{ width: 116 }} />{sector.sectors.map(x => <col key={x} data-sector="" />)}</colgroup>
            <thead><tr><th>증권사</th><th className={s.r}>상장</th><th>주력 섹터</th>{sector.sectors.map(x => <th key={x} className={`${s.r} ${s.secTh}`}>{x}</th>)}</tr></thead>
            <tbody><Roll>
              {[{ broker: '전체', total: sector.totals.total, top: sector.sectors[0], companies: sector.totals.companies }, ...sector.rows].map(r => (
              <Fragment key={r.broker}>
              <tr className={r.broker === '전체' ? s.allRow : undefined} data-testid={r.broker === '전체' ? 'sector-total' : undefined}>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.total}</td><td>{r.top ?? DASH}</td>
                {sector.sectors.map(x => <CountCell key={x} list={r.companies[x]} total={r.total} label={`${r.broker} ${x}`} grey={r.broker === '전체'}
                  on={pick?.t === 'sector' && pick.row === r.broker && pick.col === x} onPick={on => setPick(on ? null : { t: 'sector', row: r.broker, col: x })} />)}
              </tr>
              {pick?.t === 'sector' && pick.row === r.broker && r.companies[pick.col] && (
                <PickRow span={2 + sector.sectors.length} testId="sector-picks" broker={r.broker} title={pick.col} list={r.companies[pick.col]} />
              )}
              </Fragment>
            ))}
            </Roll></tbody>
          </table>
        </HScroll>
        </div>
      )}
      {view === 'sector' && by === 'theme' && (
        <div data-box="" data-testid="themes">
          <p className={s.panelCap}>증권신고서 사업 내용으로 나눈 테마이고 회사마다 대표 테마 하나만 셉니다. 칸을 누르면 회사가 나오고, 옆으로 밀면 테마 전체가 보입니다. 테마를 확인한 {tm.covered}곳만 세고, 나머지 상장 {tm.listed - tm.covered}곳은 뺐습니다.</p>
          {tm.rows.length ? (
        <HScroll className={s.scroll}>
          <table className={`${s.table} ${s.fixed} ${s.wide} ${s.narrow}`}>
            <colgroup><col style={{ width: 72 }} /><col style={{ width: 48 }} /><col style={{ width: 116 }} />{tm.cols.map(x => <col key={x} style={{ width: 70 }} />)}</colgroup>
            <thead><tr><th>증권사</th><th className={s.r}>테마<br />확인</th><th>주력 테마</th>{tm.cols.map(x => <th key={x} className={`${s.r} ${s.secTh}`}>{x}</th>)}</tr></thead>
            <tbody><Roll>
              {[{ broker: '전체', total: tm.totals.total, top: tm.cols[0], cells: tm.totals.companies }, ...tm.rows].map(r => (
              <Fragment key={r.broker}>
              <tr className={r.broker === '전체' ? s.allRow : undefined} data-testid={r.broker === '전체' ? 'theme-total' : undefined}>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.total}</td><td>{r.top ?? DASH}</td>
                {tm.cols.map(x => <CountCell key={x} list={r.cells[x]} total={r.total} label={`${r.broker} ${x}`} grey={r.broker === '전체'}
                  on={pick?.t === 'theme' && pick.row === r.broker && pick.col === x} onPick={on => setPick(on ? null : { t: 'theme', row: r.broker, col: x })} />)}
              </tr>
              {pick?.t === 'theme' && pick.row === r.broker && r.cells[pick.col] && (
                <PickRow span={2 + tm.cols.length} testId="theme-picks" broker={r.broker} title={pick.col} list={r.cells[pick.col]} />
              )}
              </Fragment>
            ))}
            </Roll></tbody>
          </table>
        </HScroll>
          ) : <p className={s.secNote}>{tm.covered ? '이 분야 상장 없음' : '테마 수집 중 (몇 번의 수집에 걸쳐 채워짐)'}</p>}
        </div>
      )}
      {view === 'sizes' && (
        <div data-box="" data-testid="sizes">
          <div className={s.subBar}>
            {(['n', 'amount'] as const).map(k => <button key={k} type="button" className={`${s.chip} ${sizeBy === k ? s.on : ''}`} aria-pressed={sizeBy === k} onClick={() => setSizeBy(k)}>{k === 'n' ? '딜 건수' : '공모금액'}</button>)}
            <SlideLine pick />
          </div>
          <p className={s.panelCap}>{sizeBy === 'n' ? '딜 건수 기준 상위 10곳, 공동주관은 각자 1건' : '공모금액 기준 상위 10곳, 공동주관은 금액을 똑같이 나눔'}</p>
        <div className={s.sizeGrid}>
          {sizes.map(b => {
            const ranked = [...b.ranks].sort((x, y) => (sizeBy === 'n' ? y.n - x.n : y.amount - x.amount));
            const list = ranked.slice(0, 10);
            const max = Math.max(...list.map(x => (sizeBy === 'n' ? x.share : x.amountShare)), 0.0001);
            return (
              <div key={b.key} data-testid={`band-${b.key}`}>
                <h3>{b.label} <small><Roll>{b.deals}건, {eok(b.amount)}</Roll></small></h3>
                <p className={s.bandSub}>공모금액 중간값 {b.median == null ? DASH : eok(b.median)}</p>
                {list.length ? <ol>{list.map(x => {
                  const v = sizeBy === 'n' ? x.share : x.amountShare;
                  return (
                    <li key={x.broker}>
                      <em>{ranked.indexOf(x) + 1}</em><span>{x.broker}</span><i data-anim="w" style={{ width: `${(v / max) * 100}%` }} />
                      <b><Roll>{sizeBy === 'n' ? `${x.n}건` : eok(x.amount)}, {pct(v)}</Roll></b>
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
        <div data-box="" data-testid="approval">
          <p className={s.panelCap}>상장주선인 기준, 결과가 나온 해, 승인율은 승인 ÷ (승인 + 미승인 + 철회)</p>
        <div className={s.scroll}>
          <table className={`${s.table} ${s.rateT} ${s.rateNarrow}`}>
            <thead><tr><th>증권사</th><th className={s.r}>결과</th><th className={s.r}>승인</th><th className={s.r}>미승인</th><th className={s.r}>철회</th><th className={s.mixTh}>구성 <small className={s.mixKey}><i className={s.mixOk} />승인 <i className={s.mixNo} />미승인 <i className={s.mixOut} />철회</small></th><th className={s.r}>승인율<small className={s.base}>결과 기준</small></th><th className={s.r}>철회율<small className={s.base}>결과 기준</small></th></tr></thead>
            <tbody><Roll>{approval.map(r => (
              <tr key={r.broker}>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.total}</td><td className={s.r}>{r.approved}</td>
                <td className={s.r}>{r.rejected ? <b className={s.down}>{r.rejected}</b> : 0}</td><td className={s.r}>{r.withdrawn}</td>
                <td><span className={s.mix} data-testid="mix" aria-label={`승인 ${r.approved}, 미승인 ${r.rejected}, 철회 ${r.withdrawn}`} title={`승인 ${r.approved}, 미승인 ${r.rejected}, 철회 ${r.withdrawn}`}>
                  <i data-anim="" className={s.mixOk} style={{ flexGrow: r.approved }} /><i data-anim="" className={s.mixNo} style={{ flexGrow: r.rejected }} /><i data-anim="" className={s.mixOut} style={{ flexGrow: r.withdrawn }} /></span></td>
                <td className={s.r}><b>{pct(r.approvalRate)}</b></td><td className={s.r}>{pct(r.withdrawalRate)}</td>
              </tr>
            ))}</Roll></tbody>
          </table>
        </div>
        </div>
      )}
      {view === 'durations' && (
        <div data-box="" data-testid="durations">
          <p className={s.panelCap}>상장한 해 기준, 단계별 걸린 날의 중간값</p>
        <div className={s.scroll}>
          <table className={`${s.table} ${s.durT}`}>
            <thead><tr><th>증권사</th><th className={s.r}>상장</th><th className={s.r}>청구 → 심사 결과</th><th className={s.r}>결과 → 신고서</th><th className={s.r}>신고서 → 상장</th><th className={s.r}>청구 → 상장</th></tr></thead>
            <tbody><Roll>{dur.map(r => (
              <tr key={r.broker} className={r.broker === '전체' ? s.allRow : ''}>
                <td className={s.yr}>{r.broker}</td><td className={s.r}>{r.n}</td><td className={s.r}>{days(r.review)}</td>
                <td className={s.r}>{days(r.toFiling)}</td><td className={s.r}>{days(r.toListing)}</td><td className={s.r}><b>{days(r.total)}</b></td>
              </tr>
            ))}</Roll></tbody>
          </table>
        </div>
        <p className={s.secNote}>중간값이라 일부 오래 걸린 딜에 덜 끌려갑니다. 날짜가 빠진 단계는 그 회사만 뺍니다.</p>
        </div>
      )}
      </section>
    </main>
  );
}

/** 건수 칸: 색은 그 줄 딜 중 비율, 누르면 회사 목록 */
function CountCell({ list, total, label, on, onPick, grey = false }: { list?: PickCo[]; total: number; label: string; on: boolean; onPick: (on: boolean) => void; grey?: boolean }) {
  const n = list?.length ?? 0, share = total ? n / total : 0;
  if (!n) return <td className={`${s.r} ${s.heat}`}><span className={s.zero}>·</span></td>;
  return <td className={`${s.r} ${s.heat}`} data-share={String(Math.round(share * 1000) / 1000)} style={{ backgroundColor: (grey ? heatGrey : heat)(share) }}>
    <button type="button" className={s.cellBtn} aria-expanded={on} aria-label={`${label} ${n}곳`} onClick={() => onPick(on)}><Roll>{n}<small className={s.excl}>{pct(share)}</small></Roll></button></td>;
}

/** 누른 칸의 회사: 이름(상세 링크) · 시장 · 대표주관 */
function PickRow({ span, testId, broker, title, list }: { span: number; testId: string; broker: string; title: string; list: PickCo[] }) {
  // 표를 옆으로 밀어도 목록은 보이는 자리에 머물게 (표 칸 안에서는 sticky가 듣지 않음)
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current, box = el?.closest('[data-hscroll]') as HTMLElement | null;
    if (!el || !box) return;
    // 목록 칸은 증권사 칸 바로 오른쪽에서 시작: 민 만큼 따라가고, 보이는 폭만큼만 쓴다
    const place = () => {
      const left = (el.closest('table')?.querySelector('th') as HTMLElement | null)?.offsetWidth ?? 0;
      el.style.transform = `translateX(${box.scrollLeft}px)`;
      el.style.width = `${Math.max(160, box.clientWidth - left - 16)}px`;
    };
    place();
    box.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => { box.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
  }, []);
  return (
    <tr className={s.pickRow}><td className={s.yr}>{broker}</td><td colSpan={span} data-testid={testId}><div ref={ref} className={s.pickInner}>
      <b>{title}</b> {list.length}곳
      <ul className={s.pickList}>{list.map(c => (
        <li key={c.id} data-testid="pick-co"><Link href={`/company/${c.id}/`}>{c.name}</Link><MarketTag market={c.market} />{c.brokers && <span className={s.pickUw}>{c.brokers}</span>}</li>
      ))}</ul>
    </div></td></tr>
  );
}

