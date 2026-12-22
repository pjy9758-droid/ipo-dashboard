'use client';
import { offeredShares } from '@/lib/clean';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { marketTemperature } from '@/lib/temperature';
import { estimateAllotment } from '@/lib/allot-calc';
import { fmtMD, fmtSignedPct, fmtPct } from '@/lib/format';

const comp0 = (x: number) => `${Math.round(x).toLocaleString('ko-KR')}:1`;
import s from './homeextras.module.css';

const LEVEL = { hot: { text: '뜨거움' }, normal: { text: '보통' }, cold: { text: '차가움' } } as const;

/** 점수만큼 차오르는 온도계 그림 (색은 단계 색을 따름) */
function ThermoIcon({ score }: { score: number }) {
  const top = 3.5, bottom = 15.5, h = (bottom - top) * Math.max(0.08, Math.min(1, score / 100));
  return (
    <svg data-testid="temp-icon" viewBox="0 0 16 24" width="18" height="27" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M5.5 15.2V3.5a2.5 2.5 0 0 1 5 0v11.7a4.5 4.5 0 1 1-5 0z" fill="#fff" stroke="currentColor" strokeWidth="1.4" />
      <rect x="7" y={bottom - h} width="2" height={h + 2} rx="1" fill="currentColor" />
      <circle cx="8" cy="18.8" r="2.7" fill="currentColor" />
    </svg>
  );
}

/** IPO 온도계: 최근 10곳과 1년 평균 비교 */
/** 홈: 온도계와 계산기를 한 줄에 */
export function HomeExtras({ records, today }: { records: IpoRecord[]; today: string }) {
  return <div className={s.row}><TempCard records={records} today={today} /><AllotCalc records={records} today={today} /></div>;
}

const sign = (d: number, unit: string) => (d === 0 ? '평균과 같음' : `평균 ${d > 0 ? '+' : '-'}${unit === '%p' ? Math.abs(d).toFixed(1) : Math.abs(d)}${unit}`);
const gap = (x: number | null, avg: number | null) => (x == null || avg == null || avg <= 0 ? '' : sign(Math.round((x / avg - 1) * 100), '%'));
const gapP = (x: number, avg: number) => sign(Math.round((x - avg) * 1000) / 10, '%p');
const md = (d: string) => `${d.slice(5, 7)}.${d.slice(8, 10)}`;

export function TempCard({ records, today }: { records: IpoRecord[]; today: string }) {
  const t = useMemo(() => marketTemperature(records, today), [records, today]);
  const [open, setOpen] = useState(false);
  if (!t) return null;
  const ps = Object.fromEntries(t.parts.map(p => [p.key, p.score])) as Partial<Record<'competition' | 'lockup' | 'firstDay', number>>;
  const row = (label: string, a: string, b: string, up: boolean | null, score: number | undefined, why: string) => (
    <div className={s.m}>
      <span>{label}{score != null && <em>{score}점</em>}</span>
      <b>{a}{up != null && <i className={up ? s.up : s.down}>{up ? '▲' : '▼'}</i>}</b>
      <small>1년 평균 {b}</small>
      {why && <small className={s.why}>{why}</small>}
    </div>
  );
  const cmp = (x: number | null, y: number | null) => (x == null || y == null || x === y ? null : x > y);
  const { recent: r, year: y } = t;
  return (
    <section className={s.card} data-testid="temp">
      <h3>IPO 온도계 <small>최근 10곳 vs 1년 평균</small></h3>
      <div className={s.head}>
        <p className={`${s.level} ${s[t.level]}`} data-testid="temp-level"><ThermoIcon score={t.score} /> 공모시장 {LEVEL[t.level].text}</p>
        <b className={`${s.score} ${s[t.level]}`} data-testid="temp-score">{t.score}점</b>
      </div>
      <div className={s.gauge} role="meter" aria-label="IPO 온도" aria-valuemin={0} aria-valuemax={100} aria-valuenow={t.score}>
        <i style={{ left: `${t.score}%` }} />
      </div>
      <div className={s.scale} aria-hidden="true"><span>0 차가움</span><span>40</span><span>60</span><span>뜨거움 100</span></div>
      <div className={s.ms}>
        {row('기관경쟁률', comp0(r.competition), comp0(y.competition), cmp(r.competition, y.competition), ps.competition, gap(r.competition, y.competition))}
        {row('확약 비율', r.lockup == null ? '–' : fmtPct(r.lockup), y.lockup == null ? '–' : fmtPct(y.lockup), cmp(r.lockup, y.lockup), ps.lockup, gap(r.lockup, y.lockup))}
        {row('첫날 수익률', fmtSignedPct(r.firstDay), fmtSignedPct(y.firstDay), cmp(r.firstDay, y.firstDay), ps.firstDay, gapP(r.firstDay, y.firstDay))}
      </div>
      <button type="button" className={s.toggle} aria-expanded={open} onClick={() => setOpen(o => !o)}>계산에 쓴 10곳 {open ? '접기' : '보기'}</button>
      {open && (
        <table className={s.cos} data-testid="temp-companies">
          <thead><tr><th>회사</th><th>상장일</th><th>기관경쟁률</th><th>확약</th><th>첫날</th></tr></thead>
          <tbody>{t.companies.map(c => (
            <tr key={c.id}><td><Link href={`/company/${c.id}/`}>{c.name}</Link></td><td>{md(c.listing)}</td><td>{comp0(c.competition)}</td><td>{c.lockup == null ? '–' : fmtPct(c.lockup)}</td><td>{fmtSignedPct(c.firstDay)}</td></tr>
          ))}</tbody>
        </table>
      )}
      <p className={s.note}>일반 상장 최근 10곳(스팩 제외)을 최근 1년 평균과 비교한 점수입니다. 지표마다 평균과 같으면 50점, 경쟁률·확약은 평균의 2배면 100점, 첫날 수익률은 평균보다 50%p 높으면 100점이고, 세 점수의 평균이 온도입니다. 60점 이상 뜨거움, 40점 이하 차가움.</p>
    </section>
  );
}

const sh = (x: number) => { const v = Math.round(x * 10) / 10; return `${v.toLocaleString('ko-KR')}주`; };
const retailOf = (r: IpoRecord) => r.offer.allotment?.retail?.shares[1] ?? (offeredShares(r) ? Math.round(offeredShares(r)! * 0.25) : undefined);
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
          <label>회사<select value={id} onChange={ev => { setId(ev.target.value); setCompIn(undefined); }}>{cands.map(r => <option key={r.id} value={r.id}>{r.name} {`(청약 ${fmtMD(r.dates.subscriptionStart)}${r.dates.subscriptionEnd && r.dates.subscriptionEnd !== r.dates.subscriptionStart ? `~${fmtMD(r.dates.subscriptionEnd)}` : ''})`}</option>)}</select></label>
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
