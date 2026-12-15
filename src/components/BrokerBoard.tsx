'use client';
import { useState } from 'react';
import type { IpoRecord } from '@/lib/types';
import { brokerTable, MAIN_BROKERS, HOME_BROKER, type BrokerRow } from '@/lib/brokers';
import s from './brokers.module.css';

const n = (x: number) => (x ? String(x) : '–');
const rankText = (r: { rank: number; tied: boolean }) => `${r.tied ? '공동 ' : ''}${r.rank}위`;
const rateClass = (x: number) => (x >= 0.9 ? s.good : x >= 0.5 ? s.mid : s.bad);

function YearCells({ row, home, withRate }: { row?: BrokerRow; home: boolean; withRate: boolean }) {
  const r = row;
  return (
    <>
      <td className={s.num}>{n(r?.filed ?? 0)}{home && r?.filed ? <small className={s.rank}>{rankText(r.filedRank)}</small> : null}</td>
      <td className={`${s.num} ${s.ok}`}>
        {n(r?.approved ?? 0)}
        {home && r?.approved ? <small className={s.rank}>{rankText(r.approvedRank)}</small> : null}
      </td>
      <td className={`${s.num} ${s.ng}`}>{n(r?.rejected ?? 0)}</td>
      <td className={`${s.num} ${s.ng}`}>{n(r?.withdrawn ?? 0)}</td>
      <td className={s.num}>{n(r?.pending ?? 0)}</td>
      {withRate && (
        <td className={s.rate}>
          {r?.approvalRate != null ? (
            <><span className={s.bar}><i className={rateClass(r.approvalRate)} style={{ width: `${r.approvalRate * 100}%` }} /></span>
              <b data-testid="rate" className={rateClass(r.approvalRate)}>{Math.round(r.approvalRate * 100)}%</b></>
          ) : <b data-testid="rate">–</b>}
        </td>
      )}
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
  const head = (withRate: boolean, dark: boolean) => (
    <>
      <th className={dark ? s.dk : ''}>청구</th><th className={s.thOk}>승인</th><th className={s.thNg}>미승인</th><th className={s.thNg}>철회</th>
      <th className={dark ? s.dk : ''}>대기</th>{withRate && <th>승인율<small>대기 제외</small></th>}
    </>
  );
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <h1>주관사 동향</h1>
        <p>증권사별 예비심사 청구와 심사 결과 · {HOME_BROKER} <span data-testid="home-badge" className={s.badge}>{yy(year)}년 청구 {home?.filed ?? 0}건</span></p>
      </header>
      <div className={s.pick}>
        <span>비교</span>{picker('비교 연도 1', yearA, setYearA)}<span>vs</span>{picker('비교 연도 2', year, setYear)}
      </div>
      <div className={s.scroll}>
        <table className={s.table}>
          <thead>
            <tr><th rowSpan={2}>증권사</th><th colSpan={5}>{yy(yearA)}년 누적</th><th>{yy(yearA)} 승인율</th><th colSpan={5} className={s.dk}>{yy(year)}년 누적</th><th className={s.dk}>{yy(year)} 승인율</th></tr>
            <tr>{head(true, false)}{head(true, true)}</tr>
          </thead>
          <tbody>
            {brokers.map(b => (
              <tr key={b} data-testid={`row-${b}`} className={b === HOME_BROKER ? s.home : ''}>
                <th className={s.broker}>{b}</th>
                <YearCells row={find(prev, b)} home={b === HOME_BROKER} withRate />
                <YearCells row={find(cur, b)} home={b === HOME_BROKER} withRate />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.legend}>
        <span><i className={s.good} />승인율 90% 이상</span><span><i className={s.mid} />50~89%</span><span><i className={s.bad} />50% 미만</span>
      </p>
      <p className={s.note}>
        KIND 상장예비심사기업 기준({asOf}), 청구일이 속한 해로 집계 · 스팩 신규상장·재상장·이전상장 제외, 스팩합병(존속·소멸) 포함 ·
        공동주관은 각 증권사에 하나씩 · 공모철회·상장철회·승인효력기간만료는 심사 승인으로 셈 · “–”는 0건 · 왼쪽 연도 승인 건수 순
      </p>
    </main>
  );
}
