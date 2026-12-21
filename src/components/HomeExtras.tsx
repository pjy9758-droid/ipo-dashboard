'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { marketTemperature } from '@/lib/temperature';
import { estimateAllotment } from '@/lib/allot-calc';
import { fmtSignedPct, fmtPct } from '@/lib/format';

const comp0 = (x: number) => `${Math.round(x).toLocaleString('ko-KR')}:1`;
import s from './homeextras.module.css';

const LEVEL = { hot: { text: '뜨거움', icon: '🔥' }, normal: { text: '보통', icon: '🌤' }, cold: { text: '차가움', icon: '🧊' } } as const;

/** IPO 온도계: 최근 10곳과 1년 평균 비교 */
/** 홈: 온도계와 계산기를 한 줄에 */
export function HomeExtras({ records, today }: { records: IpoRecord[]; today: string }) {
  return <div className={s.row}><TempCard records={records} today={today} /><AllotCalc records={records} today={today} /></div>;
}

export function TempCard({ records, today }: { records: IpoRecord[]; today: string }) {
  const t = useMemo(() => marketTemperature(records, today), [records, today]);
  if (!t) return null;
  const row = (label: string, a: string, b: string, up: boolean | null) => (
    <div className={s.m}><span>{label}</span><b>{a}{up != null && <i className={up ? s.up : s.down}>{up ? '▲' : '▼'}</i>}</b><small>1년 평균 {b}</small></div>
  );
  const cmp = (x: number | null, y: number | null) => (x == null || y == null || x === y ? null : x > y);
  const { recent: r, year: y } = t;
  return (
    <section className={s.card} data-testid="temp">
      <h3>IPO 온도계 <small>최근 10곳 vs 1년 평균</small></h3>
      <p className={`${s.level} ${s[t.level]}`} data-testid="temp-level"><span aria-hidden="true">{LEVEL[t.level].icon}</span> 공모시장 {LEVEL[t.level].text}</p>
      <div className={s.ms}>
        {row('기관경쟁률', comp0(r.competition), comp0(y.competition), cmp(r.competition, y.competition))}
        {row('확약 비율', r.lockup == null ? '–' : fmtPct(r.lockup), y.lockup == null ? '–' : fmtPct(y.lockup), cmp(r.lockup, y.lockup))}
        {row('첫날 수익률', fmtSignedPct(r.firstDay), fmtSignedPct(y.firstDay), cmp(r.firstDay, y.firstDay))}
      </div>
      <p className={s.note}>일반 상장 최근 10곳(스팩 제외)을 최근 1년 평균과 비교합니다. 셋 중 둘 이상 높으면 뜨거움, 둘 이상 낮으면 차가움.</p>
    </section>
  );
}

const sh = (x: number) => { const v = Math.round(x * 10) / 10; return `${v.toLocaleString('ko-KR')}주`; };
const retailOf = (r: IpoRecord) => r.offer.allotment?.retail?.shares[1] ?? (r.offer.shares ? Math.round(r.offer.shares * 0.25) : undefined);
const priceOf = (r: IpoRecord) => r.offer.finalPrice ?? r.offer.priceBandHigh;

/** 청약 배정 계산기: 증거금으로 균등·비례 배정 주수를 어림한다 */
export function AllotCalc({ records, today }: { records: IpoRecord[]; today: string }) {
  const cands = useMemo(() => records
    .filter(r => r.dates.subscriptionStart && (r.dates.subscriptionEnd ?? r.dates.subscriptionStart) >= today && (!r.dates.listing || r.dates.listing >= today) && priceOf(r) && retailOf(r))
    .sort((a, b) => a.dates.subscriptionStart!.localeCompare(b.dates.subscriptionStart!)), [records, today]);
  const [id, setId] = useState(cands[0]?.id ?? '');
  const co = cands.find(r => r.id === id);
  const [deposit, setDeposit] = useState('1000000');
  const [compIn, setCompIn] = useState<string>();
  const [accounts, setAccounts] = useState('');
  const comp = compIn ?? String(co?.results.retailCompetition ?? 1000);
  const price = co ? priceOf(co)! : 0, retail = co ? retailOf(co)! : 0;
  const e = co ? estimateAllotment({ price, retailShares: retail, competition: Number(comp) || 0, accounts: Number(accounts) || undefined, deposit: Number(deposit) || 0 }) : null;
  return (
    <section className={s.card} data-testid="allot">
      <h3>청약 배정 계산기 <small>예상치</small></h3>
      {!co ? <p className={s.note}>지금 청약을 앞둔 회사가 없습니다.</p> : <>
        <div className={s.form}>
          <label>회사<select value={id} onChange={ev => { setId(ev.target.value); setCompIn(undefined); }}>{cands.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label>증거금<input inputMode="numeric" aria-label="증거금" value={deposit ? Number(deposit).toLocaleString('ko-KR') : ''} onChange={ev => setDeposit(ev.target.value.replace(/\D/g, ''))} /><em>원</em></label>
          <label>경쟁률<input inputMode="decimal" aria-label="경쟁률" value={comp} onChange={ev => setCompIn(ev.target.value.replace(/[^\d.]/g, ''))} /><em>:1</em></label>
          <label>청약 건수<input inputMode="numeric" aria-label="청약 건수" placeholder="모르면 비움" value={accounts ? Number(accounts).toLocaleString('ko-KR') : ''} onChange={ev => setAccounts(ev.target.value.replace(/\D/g, ''))} /><em>건</em></label>
        </div>
        {e && <p className={s.result} data-testid="allot-result">
          {e.belowMin ? `${e.applied}주 청약: 최소 10주보다 적어 배정이 없습니다.`
            : <>{e.applied.toLocaleString('ko-KR')}주 청약 → <b>{e.equal == null ? `비례 ${sh(e.proRata)}` : `약 ${sh(e.total)}`}</b>{e.equal != null && ` (균등 ${sh(e.equal)} + 비례 ${sh(e.proRata)})`}</>}
        </p>}
        <p className={s.note}>
          <Link href={`/company/${co.id}/`}>{co.name}</Link> 공모가 {price.toLocaleString('ko-KR')}원{co.offer.finalPrice ? '' : '(희망 상단)'}, 일반 배정 {retail.toLocaleString('ko-KR')}주 기준. 증거금률 50%, 일반 물량의 절반 균등·절반 비례로 가정한 예상치입니다. 증권사마다 방식이 달라 실제와 다를 수 있습니다. 균등은 청약 건수를 넣어야 계산됩니다.
        </p>
      </>}
    </section>
  );
}
