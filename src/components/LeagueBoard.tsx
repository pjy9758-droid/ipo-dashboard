'use client';
import { toggle } from '@/lib/pick';
import { PickAll } from './PickAll';
import { openYear } from '@/lib/dates';
import { MetaLine } from './MetaLine';
import { Fragment, useEffect, useState } from 'react';
import { LeagueHistory, ROLE_LABEL, eok } from './LeagueHistory';
import h from './brokerhistory.module.css';
import { DEFAULT_FOCUS, sortBrokerNames } from '@/lib/brokers';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';
import { TableBox } from './TableBox';
import { leagueSheets, typesText } from '@/lib/work-sheets';
import Link from 'next/link';
import type { IpoRecord, ListingType } from '@/lib/types';
import { ALL_TYPES } from '@/lib/yearly';
import { TYPE_LABEL, fmtYMD } from '@/lib/format';
import { leagueTable, type LeagueKey } from '@/lib/league';
import { StackBar, StackLegend } from './StackBar';
import { useUrlState } from '@/lib/url-state';
import { SlideLine } from './SlideLine';
import s from './league.module.css';
import { FilterBar, FilterGroup } from './FilterGroup';
import { PcNote } from './PcNote';
import { Roll } from './RollNumber';

const FIRST_YEAR = 2016;
const KEYS: { key: LeagueKey; label: string }[] = [
  { key: 'amount', label: '인수금액' }, { key: 'lead', label: '대표주관 건수' }, { key: 'fee', label: '인수수수료' },
];
const pct = (x: number) => `${(x * 100).toFixed(x >= 0.1 ? 1 : 2)}%`;
const dot = (d: string) => fmtYMD(d);

/** 주관사 리그테이블: 상장 연도별 인수금액 순위 */
export function LeagueBoard({ records, today, asOf }: { records: IpoRecord[]; today: string; asOf: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useUrlState<number | null>('year', openYear(today), { ok: y => y === null || (y >= FIRST_YEAR && y <= thisYear) });
  const [key, setKey] = useUrlState<LeagueKey>('sort', 'amount', { keep: true, ok: v => KEYS.some(k => k.key === v) });
  const [open, setOpen] = useState<string | null>(null), [hist, setHist] = useState<string | null>(null);   // 건수 목록과 증권사 이력은 하나만 펼친다
  useEffect(() => {
    if (!open && !hist) return;
    const close = (e: MouseEvent) => { if (!(e.target as Element).closest?.('a, button, select, input, label, [data-detail]') && !window.getSelection()?.toString()) { setOpen(null); setHist(null); } };
    document.addEventListener('click', close); return () => document.removeEventListener('click', close);
  }, [open, hist]);
  const [types, setTypes] = useUrlState<ListingType[]>('type', ALL_TYPES, { ok: v => v.every(t => ALL_TYPES.includes(t)) });
  const t = leagueTable(records, year, key, today, types);
  const top = t.rows[0];
  // 막대는 고른 순위 기준을 따른다. 건수는 대표주관만 순위에 들어 한 가지 색
  const barOf = (r: (typeof t.rows)[number]) => (key === 'fee' ? r.feeByRole : key === 'lead' ? { lead: r.deals.lead, co: 0, under: 0 } : r.byRole);
  const sizeOf = (r: (typeof t.rows)[number]) => (key === 'fee' ? r.fee : key === 'lead' ? r.deals.lead : r.amount), maxV = Math.max(...t.rows.map(sizeOf), 1);
  const [focus, setFocus] = useUrlState('focus', DEFAULT_FOCUS);
  const homeIdx = focus ? t.rows.findIndex(r => r.broker === focus) : -1;
  const home = t.rows[homeIdx];
  const label = year === null ? `${FIRST_YEAR}년 이후` : `${year}년`;
  const keyLabel = KEYS.find(k => k.key === key)!.label;
  const hit = (k: LeagueKey) => (key === k ? '' : undefined);   // 순위 기준으로 고른 칸에 옅은 붉은 음영
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>{top ? <>{label} {keyLabel} 1위는 {top.broker}, {key === 'lead' ? `대표주관 ${top.deals.lead}건` : eok(key === 'fee' ? top.fee : top.amount)}</> : <>{label} 리그테이블</>}</FitLine>
        <p className={s.sub}>
          <Roll>{label} 상장 {t.deals}건, 증권사 {t.rows.length}곳, 인수 총액 {eok(t.total)}
          {home && <>, <b data-testid="home-rank" className={s.homeTxt}>{focus} {homeIdx + 1}위, {eok(home.amount)}</b></>}</Roll>
        </p>
        <XlsxButton title="리그테이블" asOf={asOf} note={[['상장 연도', label], ['순위 기준', keyLabel], ['상장 유형', typesText(types)]]} sheets={() => leagueSheets(t.rows)} />
      </header>
      <PcNote>휴대폰에서는 대표 딜 평균·최근 딜을 뺍니다. PC 화면에서 볼 수 있습니다.</PcNote>

      <FilterBar>
        <FilterGroup label="연도" aria="상장 연도 고르기">
        <select aria-label="상장 연도" className={s.year} value={year ?? 'all'} onChange={e => setYear(e.target.value === 'all' ? null : Number(e.target.value))}>
          <option value="all">전체</option>
          {years.map(y => <option key={y} value={y}>{y}년</option>)}
        </select>
        </FilterGroup>
        <FilterGroup label="강조" aria="강조할 증권사 고르기">
        <select aria-label="강조할 증권사" className={s.year} value={focus} onChange={e => setFocus(e.target.value)}>
          <option value="">강조 안 함</option>
          {sortBrokerNames(t.rows.map(r => r.broker)).map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        </FilterGroup>
        <FilterGroup label="기준" aria="순위 기준">
        {KEYS.map(k => (
          <button key={k.key} type="button" className={`${s.chip} ${key === k.key ? s.on : ''}`} aria-pressed={key === k.key} onClick={() => setKey(k.key)}>{k.label}</button>
        ))}
        <SlideLine pick />
        </FilterGroup>
        <FilterGroup label="유형" aria="셀 상장 유형">
          <span className={s.types} data-testid="types-pick"><PickAll label="유형" all={ALL_TYPES} cur={types} onPick={setTypes} />{ALL_TYPES.map(x => <button key={x} type="button" data-check="filter" aria-pressed={types.includes(x)}
            onClick={() => setTypes(toggle(ALL_TYPES, types, x))}>{TYPE_LABEL[x]}</button>)}</span>
        </FilterGroup>
      </FilterBar>

      <div data-box="">
      <div className={s.legendRow}>
        <StackLegend items={key === 'lead' ? [{ label: '대표주관', tone: 'strong' }] : [{ label: '대표주관', tone: 'strong' }, { label: '공동주관', tone: 'mid' }, { label: '인수단', tone: 'light' }]} />
      </div>

      {t.rows.length === 0 ? <p className={s.empty}>{types.length ? '이 해에 인수 정보가 있는 상장 없음' : '상장 유형을 하나 이상 고르면 순위가 나옵니다'}</p> : (
        <TableBox className={s.scroll}>
          <div className={s.list}>
            <div className={s.listhead} data-head="">
              <span /><span>증권사</span><span className={s.r}>인수금액</span><span className={s.r}>대표주관</span>
              <span className={s.r}>대표 딜 평균</span><span className={s.r}>인수수수료</span><span>최근 대표주관</span>
            </div>
            {t.rows.map((r, i) => (
              <Fragment key={r.broker}>
              <Roll><div data-testid={`league-${r.broker}`} className={`${s.row} ${r.broker === focus ? s.home : ''}`}>
                <span className={s.idx}>{i + 1}</span>
                <span className={s.name}>
                  <b><button type="button" className={h.name} aria-label={`${r.broker} 연도별 이력 보기`} aria-expanded={hist === r.broker} data-cursor="연도별 이력 보기" onClick={() => { setOpen(null); setHist(hist === r.broker ? null : r.broker); }}>{r.broker}</button></b>
                  <StackBar live caption={false} scale={sizeOf(r) / maxV} parts={[
                    { label: '대표', value: barOf(r).lead, tone: r.broker === focus ? 'home' : 'strong' },
                    { label: '공동', value: barOf(r).co, tone: 'mid' },
                    { label: '인수', value: barOf(r).under, tone: 'light' },
                  ]} />
                </span>
                <span className={s.r} data-hit={hit('amount')}><b>{eok(r.amount)}</b><small>점유율 {pct(r.share)}</small></span>
                <span className={s.r} data-hit={hit('lead')}><button type="button" className={`${s.countBtn} ${open === r.broker ? s.countOn : ''}`} aria-expanded={open === r.broker}
                  aria-label={`${r.broker} 상장 ${r.dealList.length}건 보기`} onClick={() => { setHist(null); setOpen(open === r.broker ? null : r.broker); }}><b>{r.deals.lead}건</b></button>{r.deals.co || r.deals.under ? <small className={s.roles} data-testid="roles">{([['공동', r.deals.co], ['인수', r.deals.under]] as const).filter(x => x[1]).map(([l, n]) => <Fragment key={l}><i>{l}</i><i>{n}</i></Fragment>)}</small> : <small>–</small>}</span>
                <span className={s.r}><b>{r.avgLeadDeal != null ? eok(r.avgLeadDeal) : '–'}</b><small>{r.largestLead ? `최대 ${eok(r.largestLead.amount)} ${r.largestLead.name}` : ''}</small></span>
                <span className={s.r} data-hit={hit('fee')}><b>{r.fee ? eok(r.fee) : '–'}</b><small>{r.feeRate != null ? `수수료율 ${pct(r.feeRate)}` : ''}</small></span>
                <span className={s.recent}>
                  {r.recentLead ? <><Link href={`/company/${r.recentLead.id}/`}>{r.recentLead.name}</Link><small>{dot(r.recentLead.date)}, {r.recentLead.amount ? eok(r.recentLead.amount) : '스팩합병'}</small></> : <small>–</small>}
                </span>
              </div></Roll>
              {hist === r.broker && <LeagueHistory records={records} broker={r.broker} types={types} from={FIRST_YEAR} to={thisYear} today={today} />}
              {open === r.broker && (
                <div className={s.dealsBox} data-detail="" data-testid={`deals-${r.broker}`}>
                  <p className={s.dealsHead}>{r.broker}, {label} 상장 참여 {r.dealList.length}건</p>
                  <ul className={s.deals}>
                    {[...r.dealList].reverse().map(d => (   /* 날짜 오름차순 */
                      <li key={d.id}>
                        <Link href={`/company/${d.id}/`}>{d.name}</Link>
                        <MetaLine parts={[dot(d.date), ROLE_LABEL[d.role], d.track, d.amount > 0 && `인수 ${eok(d.amount)}`]} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              </Fragment>
            ))}
          </div>
        </TableBox>
      )}
      </div>
      <p className={s.note}>
        DART 증권신고서 인수인정보 기준({fmtYMD(asOf)}), 상장일이 속한 해로 집계, 위에서 고른 상장 유형만 셈, 이름이 바뀐 증권사의 옛 이름은 지금 회사로 합산, 스팩합병은 공모가 없어 상장주선인의 대표주관 건수로만 셈, 인수금액은 인수인별 금액(없으면 인수주식수 × 확정공모가) ·
        대표 딜 평균은 대표주관을 맡은 공모의 전체 규모 평균{t.missing ? `, 인수 정보가 없는 상장 ${t.missing}건 제외` : ''}
      </p>
    </main>
  );
}
