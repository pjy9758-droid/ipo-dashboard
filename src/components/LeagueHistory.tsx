'use client';
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord, ListingType } from '@/lib/types';
import { leagueTable } from '@/lib/league';
import { fmtYMD } from '@/lib/format';
import { MetaLine } from './MetaLine';
import { StackBar } from './StackBar';
import { Roll } from './RollNumber';
import { useNarrow } from './usePhone';
import { useStay } from './useStay';
import b from './brokers.module.css';
import h from './brokerhistory.module.css';
import s from './league.module.css';

export const ROLE_LABEL = { lead: '대표', co: '공동', under: '인수' } as const;
export const eok = (x: number) => (x >= 1e12 ? `${(x / 1e12).toFixed(2)}조` : `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`);
type Role = keyof typeof ROLE_LABEL;
const FIRST = 24;

/** 증권사 한 곳의 연도별 인수금액과 순위, 참여한 상장. 순위는 위에서 고른 상장 유형 안에서 매긴 인수금액 순위다 */
export function LeagueHistory({ records, broker, types, from, to, today }: { records: IpoRecord[]; broker: string; types: ListingType[]; from: number; to: number; today: string }) {
  const years = useMemo(() => Array.from({ length: to - from + 1 }, (_, i) => to - i).map(year => {
    const rows = leagueTable(records, year, 'amount', today, types).rows, i = rows.findIndex(r => r.broker === broker);
    return { year, row: rows[i], rank: rows[i]?.amount ? i + 1 : null };
  }), [records, broker, types, from, to, today]);
  const [year, setYear] = useState<number | null>(null), [role, setRole] = useState<Role | null>(null), [n, setN] = useState(FIRST);
  // 날짜 오름차순: 모든 연도도, 한 해를 골라도 (사용자 요청, 2026-12-29)
  const all = years.flatMap(y => y.row?.dealList ?? []).reverse(), inYear = year == null ? all : [...years.find(y => y.year === year)?.row?.dealList ?? []].reverse(), list = inYear.filter(d => !role || d.role === role);
  const max = Math.max(1, ...years.map(y => y.row?.amount ?? 0)), pick = (r: Role | null) => { setRole(r); setN(FIRST); };
  // 폰은 두 칸이 위아래로 쌓인다: 회사를 누른 연도 바로 밑에 넣는다
  const narrow = useNarrow(), under = narrow && year != null, stay = useStay(year, year != null);
  const detail = (
    <div className={under ? h.under : undefined}>
      <div className={h.res} role="group" aria-label="맡은 역할">
        {([[null, year && !under ? `${year}년 전체` : '전체'], ...Object.entries(ROLE_LABEL)] as [Role | null, string][]).map(([k, l]) => { const c = k ? inYear.filter(d => d.role === k).length : inYear.length; return <button key={k ?? 'all'} type="button" aria-label={`${l} ${c}`} aria-pressed={role === k} disabled={!!k && !c} onClick={() => pick(k)}>{l} <small><Roll>{c}</Roll></small></button>; })}
        {year != null && !under && <button type="button" data-check="" className={h.every} onClick={() => { setYear(null); pick(null); }}>모든 연도 보기</button>}
      </div>
      <ul className={`${b.picks} ${h.list}`}>{list.slice(0, n).map(d => (
        <li key={d.id}><Link href={`/company/${d.id}/`}>{d.name}</Link><MetaLine parts={[fmtYMD(d.date), ROLE_LABEL[d.role], d.track, d.amount > 0 && `인수 ${eok(d.amount)}`]} /></li>))}</ul>
      {list.length > n && <button type="button" className={b.more} onClick={() => setN(n + 60)}>더 보기 ({list.length - n}곳 남음)</button>}
    </div>
  );
  return (
    <div className={s.dealsBox} data-testid={`history-${broker}`} data-detail="">
      <p className={s.dealsHead}><Roll>{broker}, {from}년 이후 인수금액 {eok(years.reduce((a, y) => a + (y.row?.amount ?? 0), 0))}, 상장 {all.length}건</Roll></p>
      <div className={h.two}>
        <div className={`${h.years} ${s.hYears}`}>{years.map(({ year: y, row, rank }) => (
          <Fragment key={y}><button type="button" disabled={!row} aria-label={row ? `${y}년 ${eok(row.amount)}${rank ? ` ${rank}위` : ''} ${row.dealList.length}건 보기` : `${y}년 없음`} aria-expanded={year === y} onClick={e => { if (narrow) stay(e.currentTarget); setYear(year === y ? null : y); pick(null); }}>
            <b>{y}</b><span>{row?.amount ? eok(row.amount) : '–'}</span>
            <StackBar caption={false} scale={(row?.amount ?? 0) / max} parts={[{ label: '대표', value: row?.byRole.lead ?? 0, tone: 'strong' }, { label: '공동', value: row?.byRole.co ?? 0, tone: 'mid' }, { label: '인수', value: row?.byRole.under ?? 0, tone: 'light' }]} />
            <em>{rank ? `${rank}위` : '–'}</em>
          </button>{under && year === y && detail}</Fragment>))}</div>
        {!under && detail}
      </div>
    </div>
  );
}
