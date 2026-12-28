'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { subscriptionMonths } from '@/lib/guide';
import { leadBrokers } from '@/lib/brokers';
import { MARKET_LABEL, TYPE_LABEL, fmtYMD } from '@/lib/format';
import { FitLine } from './FitLine';
import { useKstToday } from './useKstToday';
import { useUrlState } from '@/lib/url-state';
import s from './subscriptions.module.css';
import { XlsxButton } from './XlsxButton';

const day = (d?: string) => (d ? fmtYMD(d) : '미정');
const span = (a: string, b?: string) => { const x = fmtYMD(a); if (!b || b === a) return x; const y = fmtYMD(b); return `${x}~${a.slice(0, 7) === b.slice(0, 7) ? y.split('.')[2] : y.slice(3)}`; };
const week = (d: string) => '일월화수목금토'[new Date(`${d}T00:00:00Z`).getUTCDay()];
const won = (n: number) => n.toLocaleString('ko-KR');
/** [앞말, 값]: 확정공모가, 없으면 희망공모가. 스팩은 신고서에 공모가 하나만 적힌다 */
function price({ listingType, offer: o }: IpoRecord): [string, string] {
  if (o.finalPrice) return ['확정', `${won(o.finalPrice)}원`];
  if (o.priceBandLow && o.priceBandHigh) return ['희망', `${won(o.priceBandLow)}~${won(o.priceBandHigh)}원`];
  return ['', listingType === 'spac' && o.priceBandLow ? `${won(o.priceBandLow)}원` : '미정'];
}

/** 청약 한눈에 보기: 한 달에 청약하는 회사를 회사마다 한 줄로 */
export function SubscriptionBoard({ records, today: built, asOf = built }: { records: IpoRecord[]; today: string; asOf?: string }) {
  const today = useKstToday(built);
  const months = useMemo(() => subscriptionMonths(records), [records]);
  const now = today.slice(0, 7), next = [...months.values()].flat().find(r => (r.dates.subscriptionEnd ?? r.dates.subscriptionStart!) >= today);
  const [picked, setPicked] = useUrlState<string | undefined>('month', undefined, { ok: v => /^\d{4}-\d{2}$/.test(v ?? '') });
  const m = picked ?? now, rows = months.get(m) ?? [];
  const keys = [...new Set([...months.keys(), now, m])].sort(), i = keys.indexOf(m), label = (k: string) => `${+k.slice(0, 4)}년 ${+k.slice(5)}월`;
  const over = m === now && !rows.some(r => (r.dates.subscriptionEnd ?? r.dates.subscriptionStart!) >= today);   // 이번 달에 남은 청약이 없다
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>{label(m)} 청약 {rows.length}곳</FitLine>
        <div className={s.nav} role="group" aria-label="달 고르기">
          <button type="button" aria-label="이전 달" disabled={i <= 0} onClick={() => setPicked(keys[i - 1])}>‹</button>
          <b>{m.replace('-', '.')}</b>
          <button type="button" aria-label="다음 달" disabled={i >= keys.length - 1} onClick={() => setPicked(keys[i + 1])}>›</button>
        </div>
        {over && <p className={s.left} data-testid="sub-left">{+m.slice(5)}월에 남은 청약 일정이 없습니다.{next && <> 다음 청약은 <button type="button" onClick={() => setPicked(next.dates.subscriptionStart!.slice(0, 7))}>{fmtYMD(next.dates.subscriptionStart!)} {next.name}</button></>}</p>}
        <XlsxButton title="청약 한눈에 보기" asOf={asOf} note={[['고른 달', label(m)]]} sheets={async () => (await import('@/lib/page-sheets')).subscriptionSheets(rows, [...months.keys()].sort().flatMap(k => months.get(k)!))} />
      </header>
      {rows.length ? (
        <div data-box="" className={s.list}>
          <div className={`${s.row} ${s.top}`} aria-hidden="true"><span>회사</span><span>주관사</span><span>청약일</span><span>공모가</span><span>환불일</span><span>상장일</span></div>
          {rows.map(r => {
            const [kind, p] = price(r), a = r.dates.subscriptionStart!, b = r.dates.subscriptionEnd;
            return (
              <div key={r.id} className={s.row} data-testid="sub-row">
                <div className={s.name}><Link href={`/company/${r.id}/`}>{r.name}</Link><small>{MARKET_LABEL[r.market]}{r.listingType !== 'general' && <span>{TYPE_LABEL[r.listingType]}</span>}</small></div>
                <div className={s.broker}>{leadBrokers(r).join(', ') || '미정'}</div>
                <div className={s.sub}><i>청약</i><b>{span(a, b)}</b> <small>{week(a)}{b && b !== a ? week(b) : ''}</small></div>
                <div className={s.price}><i>공모가</i>{kind && <small>{kind} </small>}<b>{p}</b></div>
                <div className={s.refund}><i>환불</i>{day(r.dates.refund ?? r.dates.payment)}</div>
                <div className={s.listing}><i>상장</i>{day(r.dates.listing)}</div>
              </div>
            );
          })}
        </div>
      ) : !over && <p className={s.none}>이 달에 잡힌 청약이 없습니다.</p>}
      <p className={s.note}>희망공모가와 일정은 바뀔 수 있습니다. 확정공모가는 수요예측이 끝난 뒤 정해집니다.</p>
    </main>
  );
}
