'use client';
import { useState } from 'react';
import type { IpoRecord } from '@/lib/types';
import { brokerTable, MAIN_BROKERS, HOME_BROKER, type BrokerRow } from '@/lib/brokers';
import { StackBar, StackLegend } from './StackBar';
import s from './brokers.module.css';

const n = (x: number) => (x ? String(x) : '–');
const rankText = (r: { rank: number; tied: boolean }) => `${r.tied ? '공동 ' : ''}${r.rank}위`;

function YearCells({ row, home, now }: { row?: BrokerRow; home: boolean; now: boolean }) {
  const r = row;
  const z = (x: number) => (x ? '' : s.zero);
  return (
    <>
      <td className={`${s.num} ${s.first} ${z(r?.filed ?? 0)}`}>{n(r?.filed ?? 0)}{home && r?.filed ? <small className={s.rank}>{rankText(r.filedRank)}</small> : null}</td>
      <td className={`${s.num} ${s.strong} ${z(r?.approved ?? 0)}`}>
        {n(r?.approved ?? 0)}
        {home && r?.approved ? <small className={s.rank}>{rankText(r.approvedRank)}</small> : null}
      </td>
      <td className={s.result}>
        <StackBar parts={[
          { label: '승인', value: r?.approved ?? 0, tone: 'ok' },
          { label: '미승인', value: r?.rejected ?? 0, tone: 'alert' },
          { label: '철회', value: r?.withdrawn ?? 0, tone: 'mid' },
          { label: '대기', value: r?.pending ?? 0, tone: 'light' },
        ]} />
      </td>
      <td className={`${s.rate} ${now ? s.now : ''}`}>
        {r?.approvalRate != null ? (
<b data-testid="rate">{Math.round(r.approvalRate * 100)}%</b>
        ) : <b data-testid="rate" className={s.zero}>–</b>}
      </td>
    </>
  );
}

const FIRST_YEAR = 2016;

/** 증권사별 예비심사 청구·결과. 기본은 전년 / 올해, 두 해를 골라 비교할 수 있다 */
export function BrokerBoard({ records, today, asOf }: { records: IpoRecord[]; today: string; asOf: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [yearA, setYearA] = useState(thisYear - 1);
  const [year, setYear] = useState(thisYear);
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);
  const prev = brokerTable(records, yearA).rows, cur = brokerTable(records, year).rows;
  const picker = (label: string, value: number, set: (y: number) => void) => (
    <select aria-label={label} className={s.year} value={value} onChange={e => set(Number(e.target.value))}>
      {years.map(y => <option key={y} value={y}>{y}년</option>)}
    </select>
  );
  const find = (rows: BrokerRow[], b: string) => rows.find(r => r.broker === b);
  // 왼쪽 연도 승인 건수 내림차순 → 왼쪽 청구 → 오른쪽 승인 → 오른쪽 청구 → 이름
  const v = (rows: BrokerRow[], b: string, k: 'approved' | 'filed') => find(rows, b)?.[k] ?? 0;
  const brokers = [...new Set([...MAIN_BROKERS, ...prev.map(r => r.broker), ...cur.map(r => r.broker)])]
    .sort((a, b) => v(prev, b, 'approved') - v(prev, a, 'approved') || v(prev, b, 'filed') - v(prev, a, 'filed')
      || v(cur, b, 'approved') - v(cur, a, 'approved') || v(cur, b, 'filed') - v(cur, a, 'filed') || a.localeCompare(b));
  const yy = (y: number) => String(y).slice(2);
  const home = find(cur, HOME_BROKER);
  const head = () => (
    <><th className={s.first}>청구</th><th>승인</th><th className={s.resultH}>심사 결과</th><th className={s.rateH}>승인율</th></>
  );
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <h1>{HOME_BROKER}투자증권
          {[yearA, year].map((y, k) => { const r = find(k === 0 ? prev : cur, HOME_BROKER); return (
            <span key={k} className={s.homeLine}>
              <span data-testid={k === 1 ? 'home-badge' : undefined}>{yy(y)}년 청구 {r?.filed ?? 0}건</span>
              {' '}· 승인 {r?.approved ?? 0}건{r?.approved ? ` (${rankText(r.approvedRank)})` : ''}
            </span>
          ); })}
        </h1>
        <p className={s.sub}>증권사별 예비심사 청구와 심사 결과. 왼쪽 연도 승인 건수 순</p>
      </header>
      <div className={s.pick}>
        {picker('비교 연도 1', yearA, setYearA)}<span>와</span>{picker('비교 연도 2', year, setYear)}<span>비교</span>
      </div>
      <div className={s.legendRow}>
        <StackLegend items={[{ label: '승인', tone: 'ok' }, { label: '미승인', tone: 'alert' }, { label: '철회', tone: 'mid' }, { label: '대기', tone: 'light' }]} />
      </div>
      <div className={s.scroll}>
        <table className={s.table}>
          <thead>
            <tr className={s.years}>
              <th rowSpan={2} className={s.idx} /><th rowSpan={2} className={s.broker}>증권사</th>
              <th colSpan={4} className={s.first}>{yy(yearA)}년 누적</th>
              <th colSpan={4} className={`${s.first} ${s.cur}`}>{yy(year)}년 누적</th>
            </tr>
            <tr className={s.cols}>{head()}{head()}</tr>
          </thead>
          <tbody>
            {brokers.map((b, i) => (
              <tr key={b} data-testid={`row-${b}`} className={b === HOME_BROKER ? s.home : ''}>
                <td className={s.idx}>{i + 1}</td>
                <th className={s.broker}>{b}</th>
                <YearCells row={find(prev, b)} home={b === HOME_BROKER} now={false} />
                <YearCells row={find(cur, b)} home={b === HOME_BROKER} now />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.note}>
        KIND 상장예비심사기업 기준({asOf}), 청구일이 속한 해로 집계 · 스팩 신규상장·재상장·이전상장 제외, 스팩합병(존속·소멸) 포함 ·
        공동주관은 각 증권사에 하나씩 · 공모철회·상장철회·승인효력기간만료는 심사 승인으로 셈 · “–”는 0건 · 승인율은 대기 제외
      </p>
    </main>
  );
}
