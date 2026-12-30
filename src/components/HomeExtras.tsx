'use client';
import { RollNumber } from './RollNumber';
import { offeredShares } from '@/lib/clean';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { marketTemperature } from '@/lib/temperature';
import { usualAccounts, estimateAllotment, oddAccounts } from '@/lib/allot-calc';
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

/** 휴대폰 맨 위 오른쪽: 온도계 그림과 점수만. 누르면 온도계 카드가 바로 아래에 펼쳐진다 (PC는 아래쪽 카드 그대로) */
export function TempMini({ records, today }: { records: IpoRecord[]; today: string }) {
  const t = useMemo(() => marketTemperature(records, today), [records, today]);
  const [open, setOpen] = useState(false);
  if (!t) return null;
  return (
    <>
      <button type="button" className={`${s.mini} ${s[t.level]}`} data-testid="temp-mini" data-cursor="자세히 보기" aria-expanded={open} aria-label={`IPO 온도 ${t.score}점, ${LEVEL[t.level].text}, 자세히 보기`} onClick={() => setOpen(o => !o)}><ThermoIcon score={t.score} />{t.score}점</button>
      {open && <div className={s.miniCard}><TempCard records={records} today={today} /></div>}
    </>
  );
}

/** 1주보다 적으면 소수 둘째 자리까지 */
const sh = (x: number) => { const v = x < 1 ? Math.round(x * 100) / 100 : Math.round(x * 10) / 10; return `${v.toLocaleString('ko-KR')}주`; };
/** 일반 배정 주수. 범위면 적은 쪽(우리사주가 다 팔렸을 때) */
const retailOf = (r: IpoRecord) => r.offer.allotment?.retail?.shares[0] ?? (offeredShares(r) ? Math.round(offeredShares(r)! * 0.25) : undefined);
const priceOf = (r: IpoRecord) => r.offer.finalPrice ?? r.offer.priceBandHigh;

const CUSTOM = 'custom';

/** 청약 배정 계산기: 증거금으로 균등·비례 배정 주수를 어림한다 */
export function AllotCalc({ records, today }: { records: IpoRecord[]; today: string }) {
  const cands = useMemo(() => records
    .filter(r => r.dates.subscriptionStart && (r.dates.subscriptionEnd ?? r.dates.subscriptionStart) >= today && (!r.dates.listing || r.dates.listing >= today) && priceOf(r) && retailOf(r))
    .sort((a, b) => a.dates.subscriptionStart!.localeCompare(b.dates.subscriptionStart!, 'ko')), [records, today]);
  const [id, setId] = useState(cands[0]?.id ?? CUSTOM);
  const co = cands.find(r => r.id === id);
  const [deposit, setDeposit] = useState('1000000');
  const [compIn, setCompIn] = useState<string>();
  const [accounts, setAccounts] = useState('');
  const [own, setOwn] = useState({ price: '', retail: '', rate: '50' });
  const known = co?.results.retailCompetition, comp = compIn ?? String(known ?? 1000);
  const price = co ? priceOf(co)! : Number(own.price), retail = co ? retailOf(co)! : Number(own.retail), rate = co ? co.offer.depositRate?.retail ?? 50 : Number(own.rate);
  const usual = usualAccounts(Number(comp)), guess = !Number(accounts) && Number(comp) > 1 && retail > 0;   // 건수를 모르면 비슷한 경쟁률의 실제 건수로
  const input = { price, retailShares: retail, competition: Number(comp) || 0, accounts: Number(accounts) || (Number(comp) > 1 ? usual : undefined), deposit: Number(deposit) || 0, depositRate: rate / 100 };
  const e = price > 0 ? estimateAllotment(input) : null, odd = price > 0 && !guess ? oddAccounts(input) : null;
  const num = (label: string, v: string, set: (v: string) => void, unit: string, hint?: string) =>
    <label>{label}<input inputMode="numeric" aria-label={label} placeholder={hint} value={v ? Number(v).toLocaleString('ko-KR') : ''} onChange={ev => set(ev.target.value.replace(/\D/g, '').slice(0, 13))} /><em>{unit}</em></label>;
  const eqText = (x: number) => (x < 1 ? `균등 ${sh(x)}(${Math.round(x * 100)}% 확률로 1주)` : `균등 ${sh(x)}`);
  return (
    <section id="calc" className={s.card} data-testid="allot" style={{ scrollMarginTop: 84 }}>
      <h3>공모주 배정 계산기 <small>예상치</small></h3>
      <div className={s.form}>
        <label>회사<select aria-label="회사" value={co ? id : CUSTOM} onChange={ev => { setId(ev.target.value); setCompIn(undefined); }}>
          {cands.map(r => <option key={r.id} value={r.id}>{r.name} {`(청약 ${fmtMD(r.dates.subscriptionStart)}${r.dates.subscriptionEnd && r.dates.subscriptionEnd !== r.dates.subscriptionStart ? `~${fmtMD(r.dates.subscriptionEnd)}` : ''})`}</option>)}
          <option value={CUSTOM}>직접 입력</option></select></label>
        {!co && <>
          {num('공모가', own.price, v => setOwn({ ...own, price: v }), '원')}
          {num('일반 배정', own.retail, v => setOwn({ ...own, retail: v }), '주', '모르면 비움')}
          <label>증거금률<select aria-label="증거금률" value={own.rate} onChange={ev => setOwn({ ...own, rate: ev.target.value })}><option value="50">50%</option><option value="100">100%</option></select></label>
        </>}
        {num('증거금', deposit, setDeposit, '원')}
        <label>경쟁률<input inputMode="decimal" aria-label="경쟁률" value={comp} onChange={ev => setCompIn(ev.target.value.replace(/[^\d.]/g, ''))} /><em>:1</em></label>
        {num('청약 건수', accounts, setAccounts, '건', Number(comp) > 1 ? `비우면 ${usual / 10000}만` : '모르면 비움')}
      </div>
      <p className={s.result} data-testid="allot-result">
        {!e ? '공모가를 넣으면 계산합니다.'
          : e.belowMin ? `최소 청약은 10주입니다. 증거금이 ${Math.ceil(price * rate / 10).toLocaleString('ko-KR')}원 이상이어야 합니다.`
            : e.full ? <>증거금 {Number(deposit).toLocaleString('ko-KR')}원으로 {e.applied.toLocaleString('ko-KR')}주 청약 → <b><RollNumber>{sh(e.total)}</RollNumber></b> (미달이면 청약한 만큼 모두 배정)</>
              : e.equal == null && e.proRata == null ? '경쟁률을 넣으면 계산합니다.'
                : <>증거금 {Number(deposit).toLocaleString('ko-KR')}원으로 {e.applied.toLocaleString('ko-KR')}주 청약 → <b>약 <RollNumber>{sh(e.total)}</RollNumber></b><span className={s.parts}>({[e.equal != null && eqText(e.equal), e.proRata != null && `비례 ${sh(e.proRata)}`].filter(Boolean).join(' + ')})</span></>}
      </p>
      {odd && <p className={s.odd} role="status">
        두 값이 서로 맞지 않습니다. 경쟁률 {Number(comp).toLocaleString('ko-KR')}:1에 {Number(accounts).toLocaleString('ko-KR')}건이면 {'few' in odd
          ? `한 건당 평균 ${(Math.round(odd.few / 1e7) / 10).toLocaleString('ko-KR')}억원을 낸 셈입니다. 청약 건수를 확인하십시오.`
          : `한 건당 평균 ${Math.round(odd.many * 10) / 10}주로, 최소 청약인 10주보다 적습니다. 경쟁률이나 청약 건수를 확인하십시오.`}
      </p>}
      <p className={s.note}>
        {co && <><Link href={`/company/${co.id}/`}>{co.name}</Link> 공모가 {price.toLocaleString('ko-KR')}원{co.offer.finalPrice ? '' : '(희망 상단)'}, 일반 배정 {retail.toLocaleString('ko-KR')}주, 증거금률 {rate}% 기준. </>}
        일반 물량을 균등과 비례로 절반씩 나눈다고 본 예상치입니다. {compIn == null && known == null && '경쟁률 1,000:1은 예시 값입니다. '}{guess ? `청약 건수를 비우면 경쟁률이 비슷했던 2024년 이후 공모의 중간값 ${usual / 10000}만 건으로 셈합니다.` : !(retail > 0) ? '균등은 일반 배정 주수를 넣어야 계산됩니다.' : ''} 증권사가 여러 곳이면 청약할 증권사의 값을 넣어야 정확합니다. 증권사별 청약 한도는 반영하지 않습니다.
      </p>
    </section>
  );
}
