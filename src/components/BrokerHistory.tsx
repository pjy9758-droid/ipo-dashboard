'use client';
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord, ListingType } from '@/lib/types';
import { brokerHistory, type Bucket } from '@/lib/brokers';
import { fmtYMD } from '@/lib/format';
import { MetaLine } from './MetaLine';
import { StackBar } from './StackBar';
import { Roll } from './RollNumber';
import { useNarrow } from './usePhone';
import { useStay } from './useStay';
import b from './brokers.module.css';
import s from './brokerhistory.module.css';

const RESULTS: [Bucket, string][] = [['approved', '승인'], ['rejected', '미승인'], ['withdrawn', '철회'], ['pending', '대기']];
/** 승인과 승인받지 못한 곳을 나눠 보인다 */
const GROUPS: [string, Bucket[]][] = [['승인', ['approved']], ['미승인, 철회', ['rejected', 'withdrawn']], ['대기', ['pending']]];
const FIRST = 24;

/** 증권사 한 곳의 2016년 이후 심사 결과: 왼쪽 연도별, 오른쪽 회사. 연도와 결과를 누르면 회사가 좁혀진다 */
export function BrokerHistory({ records, broker, types, from, to }: { records: IpoRecord[]; broker: string; types: ListingType[]; from: number; to: number }) {
  const { years, total } = useMemo(() => brokerHistory(records, broker, from, to, types), [records, broker, from, to, types]);
  const [year, setYear] = useState<number | null>(null), [res, setRes] = useState<Bucket | null>(null), [more, setMore] = useState<Record<string, number>>({});
  // 모든 연도는 최신순, 한 해를 고르면 1월부터
  const inYear = year == null ? years.flatMap(y => y.companies) : [...years.find(y => y.year === year)?.companies ?? []].reverse(), list = inYear.filter(c => !res || c.bucket === res);
  const max = Math.max(1, ...years.map(y => y.filed)), rate = (x: number | null) => (x == null ? '–' : `${Math.round(x * 100)}%`);
  const pick = (r: Bucket | null) => { setRes(r); setMore({}); };
  // 폰은 두 칸이 위아래로 쌓인다: 회사를 누른 연도 바로 밑에 넣는다
  const narrow = useNarrow(), under = narrow && year != null, stay = useStay(year, year != null);
  const detail = (
    <div className={under ? s.under : undefined}>
      <div className={s.res} role="group" aria-label="심사 결과">
{([[null, year && !under ? `${year}년 전체` : '전체'], ...RESULTS] as [Bucket | null, string][]).map(([k, l]) => { const c = k ? inYear.filter(x => x.bucket === k).length : inYear.length; return <button key={k ?? 'all'} type="button" aria-label={`${l} ${c}`} aria-pressed={res === k} disabled={!!k && !c} onClick={() => pick(k)}>{l} <small><Roll>{c}</Roll></small></button>; })}
        {year != null && !under && <button type="button" data-check="" className={s.every} onClick={() => { setYear(null); pick(null); }}>모든 연도 보기</button>}
      </div>
      {GROUPS.map(([title, of]) => { const g = list.filter(c => of.includes(c.bucket)), n = more[title] ?? FIRST; return g.length > 0 && (
        <section key={title} className={s.group} data-testid="history-group">
          {!res && <h4>{title}</h4>}
          <ul className={`${b.picks} ${s.list}`}>{g.slice(0, n).map(c => (
            <li key={c.id}><Link href={`/company/${c.id}/`}>{c.name}</Link><MetaLine parts={[`${fmtYMD(c.filed)} 청구`, c.track, <em key="b" className={b[`b_${c.bucket}`]}>{RESULTS.find(([k]) => k === c.bucket)![1]}</em>]} /></li>))}</ul>
          {g.length > n && <button type="button" className={b.more} onClick={() => setMore({ ...more, [title]: n + 60 })}>더 보기 ({g.length - n}곳 남음)</button>}
        </section>); })}
    </div>
  );
  return (
    <div className={s.box} data-testid={`history-${broker}`}>
      <p className={b.picksHead}><Roll>{broker}, {from}년 이후 청구{'\u00a0'}{total.filed}건, {RESULTS.filter(([k]) => total[k]).map(([k, l]) => `${l}\u00a0${total[k]}`).join(', ')}{total.approvalRate != null && `, 승인율\u00a0${rate(total.approvalRate)}`}</Roll></p>
      <div className={s.two}>
        <div className={s.years}>{years.map(y => (
          <Fragment key={y.year}><button type="button" aria-label={`${y.year}년 ${y.filed}건 보기`} aria-expanded={year === y.year} onClick={e => { if (narrow) stay(e.currentTarget); setYear(year === y.year ? null : y.year); pick(null); }}>
            <b>{y.year}</b><span>{y.filed}건</span>
            <StackBar scale={y.filed / max} parts={[{ label: '승인', value: y.approved, tone: 'ok' }, { label: '미승인', value: y.rejected, tone: 'alert' }, { label: '철회', value: y.withdrawn, tone: 'mid' }, { label: '대기', value: y.pending, tone: 'light' }]} />
            <em>{rate(y.approvalRate)}</em>
          </button>{under && year === y.year && detail}</Fragment>))}</div>
        {!under && detail}
      </div>
    </div>
  );
}
