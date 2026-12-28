'use client';
import { MetaLine } from './MetaLine';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { reviewQueue } from '@/lib/queue';
import { MARKET_LABEL, fmtYMD } from '@/lib/format';
import { useUrlState } from '@/lib/url-state';
import s from './queue.module.css';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';

const ymd = (d: string) => fmtYMD(d);

/** 예비심사 대기 순서판 */
export function QueueBoard({ records, today, asOf }: { records: IpoRecord[]; today: string; asOf: string }) {
  const [spac, setSpac] = useUrlState('spac', false);
  const q = useMemo(() => reviewQueue(records, today), [records, today]);
  const rows = q.rows.filter(r => spac || !r.spac);
  const late = rows.filter(r => (r.over ?? 0) > 0).length;
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>예비심사 대기 {rows.length}곳</FitLine>
        <FitLine as="p" min={11}>{`오래 기다린 순, 중간값보다 긴 곳 ${late}곳, ${fmtYMD(asOf)} 기준`}</FitLine>
        <p className={s.bench} data-testid="q-bench">최근 1년 승인까지 걸린 날 중간값: {q.benchmarks.map(b => `${b.key} ${b.median}일(${b.n}건)`).join(', ') || '기준 없음'}</p>
        <XlsxButton title="심사 대기" asOf={asOf} note={[['스팩', spac ? '포함' : '제외']]} sheets={async () => (await import('@/lib/page-sheets')).queueSheets(rows, q.benchmarks)} />
      </header>
      <label className={s.check}><input type="checkbox" checked={spac} onChange={e => setSpac(e.target.checked)} />스팩 포함</label>
      {rows.length ? (
        <ol data-box="" className={s.list}>{rows.map((r, i) => {
          const ratio = r.benchmark ? Math.min(r.days / r.benchmark, 1.6) : 0;
          return (
            <li key={r.id} data-testid="q-row" className={(r.over ?? 0) > 0 ? s.late : ''}>
              <em>{i + 1}</em>
              <div className={s.who}>
                <Link href={`/company/${r.id}/`}>{r.name}</Link>
                <small><MetaLine parts={[r.spac ? '스팩' : MARKET_LABEL[r.market], r.sponsors.join(', ')]} /></small>
              </div>
              <div className={s.when}><b>{r.days}일째</b><small>청구 {ymd(r.filed)}</small></div>
              <div className={s.bar}>
                <span className={s.fill} data-anim="w" style={{ width: `${(ratio / 1.6) * 100}%` }} />
                {r.benchmark && <i className={s.mark} style={{ left: `${(1 / 1.6) * 100}%` }} title={`중간값 ${r.benchmark}일`} />}
              </div>
              <div className={s.cmp}>{r.over == null ? <span>기준 없음</span>
                : r.over > 0 ? <b>중간값보다 {r.over}일 더</b>
                : <span>중간값까지 {-r.over}일 남음<small>△ {ymd(r.expected!)} 무렵</small></span>}</div>
            </li>
          );
        })}</ol>
      ) : <p className={s.none}>결과를 기다리는 청구가 없습니다.</p>}
      <p className={s.note}>예비심사 결과가 아직 없는 청구만 모았습니다. 기준은 최근 1년 동안 승인된 청구가 결과를 받기까지 걸린 날의 중간값이며 시장별로, 스팩은 따로 계산합니다. 막대의 세로선이 중간값이고, 날짜는 중간값만큼 걸린다고 가정한 추정입니다. 실제 심사 기간은 회사·업종·보완 요청에 따라 크게 다릅니다.</p>
    </main>
  );
}
