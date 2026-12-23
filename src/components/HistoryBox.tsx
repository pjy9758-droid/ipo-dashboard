'use client';
import { useState } from 'react';
import s from './company.module.css';

const FIRST = 6;

/** 증권신고서 '회사의 연혁'에서 고른 주요 사건. 최근 것부터 여섯 건, 누르면 모두 */
export function HistoryBox({ events }: { events: [string, string][] }) {
  const [all, setAll] = useState(false);
  const list = [...events].reverse();
  return (
    <section className={s.history} data-testid="history">
      <h2>회사 연혁 <small className={s.unit}>증권신고서에서 고른 주요 사건, 최근 순</small></h2>
      <ol>{(all ? list : list.slice(0, FIRST)).map(([d, t]) => <li key={d + t}><time dateTime={d.replace('.', '-')}>{d}</time><span>{t}</span></li>)}</ol>
      {list.length > FIRST && <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? '접기' : `${list.length}건 모두 보기`}</button>}
    </section>
  );
}
