'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import type { DayOneFloat } from '@/lib/float';
import { bandPosition, fmtYMD, trackLabel } from '@/lib/format';
import { leadBrokers } from '@/lib/brokers';
import { CompanyRows } from './CompanyRows';
import d from './dashboard.module.css';
import s from './homepricing.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
interface Year { records: IpoRecord[]; floats: Record<string, DayOneFloat> }
const got = new Map<string, Year>();   // 한 번 받은 해는 다시 받지 않는다

const TONE: Record<string, string> = { '상단 초과': 'up2', 상단: 'up1', 하단: 'down1', '하단 미만': 'down2' };
/** 휴대폰: 기업명, 상장일, 트랙, 주관사와 공모가 위치만. 나머지는 눌러서 기업 상세에서 본다 */
function MiniRows({ list }: { list: IpoRecord[] }) {
  const [n, setN] = useState(20);
  return (
    <>
      <ul className={s.mini}>{list.slice(0, n).map(r => {
        const pos = bandPosition(r)?.replace(/^밴드 (?!내)/, '');
        return <li key={r.id} data-testid="listed-mini"><Link href={`/company/${r.id}/`}><b>{r.name}</b><em data-tone={pos ? TONE[pos] ?? 'mid' : 'none'}>{pos ?? '위치 미확인'}</em>
          <p><span>{fmtYMD(r.dates.listing)} 상장</span><span>{trackLabel(r) ?? '트랙 미확인'}</span><span>{leadBrokers(r).join(', ') || '주관사 미확인'}</span></p></Link></li>; })}</ul>
      {list.length > n && <button type="button" className={d.more} onClick={() => setN(n + 50)}>더 보기 ({list.length - n}곳 남음)</button>}
    </>
  );
}

const PHONE = '(max-width: 640px)';
/** 통계에서 펼친 기간의 회사 목록: PC는 메인의 상장 탭 양식, 휴대폰은 간단한 줄 */
export function PeriodRows({ year, list, today }: { year: string; list: IpoRecord[]; today: string }) {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE).matches);
  useEffect(() => { const m = window.matchMedia?.(PHONE); if (!m) return; const f = () => setPhone(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return phone ? <MiniRows list={list} /> : <ListedRows year={year} ids={list.map(r => r.id)} today={today} />;
}

/** 통계에서 펼친 기간의 회사 목록. 메인의 상장 탭과 같은 부품으로 그린다. 자세한 기록은 누른 해의 것만 그때 받는다 */
function ListedRows({ year, ids, today }: { year: string; ids: string[]; today: string }) {
  const [data, setData] = useState<Year | 'fail' | undefined>(got.get(year)), [tries, setTries] = useState(0), [limit, setLimit] = useState(10);
  useEffect(() => {
    if (got.has(year)) return;
    let on = true;
    fetch(`${BASE}/listed/${year}.json`).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<Year>; })
      .then(x => { got.set(year, x); if (on) setData(x); }, () => { if (on) setData('fail'); });
    return () => { on = false; };
  }, [year, tries]);
  if (data === 'fail') return <p className={s.wait}>회사 목록을 받지 못했습니다. <button type="button" className={d.more} onClick={() => { setData(undefined); setTries(tries + 1); }}>다시 받기</button></p>;
  if (!data) return <p className={s.wait} role="status">회사 {ids.length}곳을 불러오는 중</p>;
  const by = new Map(data.records.map(r => [r.id, r])), list = ids.flatMap(id => by.get(id) ?? []);
  const priceDay = list.reduce((a, r) => (r.prices.latest != null && (r.prices.latestDate ?? '') > a ? r.prices.latestDate! : a), '');
  return (
    <div className={d.plainRows}>
      {priceDay && <p className={d.basisPhone}>공모가 대비는 {fmtYMD(priceDay)} 종가 기준, 최대 1거래일 지연</p>}
      <CompanyRows list={list} limit={limit} tab="listed" vt="listed" today={today} priceDay={priceDay} floats={data.floats} />
      {list.length > limit && <button type="button" className={d.more} onClick={() => setLimit(limit === 10 ? 20 : limit + 50)}>더 보기 ({list.length - limit}곳 남음)</button>}
    </div>
  );
}
