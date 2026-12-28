'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { fmtSignedPct, fmtYMD, returnOf } from '@/lib/format';
import { StackBar } from './StackBar';
import { SlideLine } from './SlideLine';
import s from './sectorphone.module.css';

export interface CoSort { key: 'amount' | 'ret' | 'date'; desc: boolean }
const KEYS: { key: CoSort['key']; label: string }[] = [{ key: 'amount', label: '공모금액순' }, { key: 'ret', label: '수익률순' }, { key: 'date', label: '최신순' }];
const now = (r: IpoRecord) => returnOf(r, r.prices.latest) ?? null;
const valueOf = (r: IpoRecord, k: CoSort['key']): number | string | null => (k === 'amount' ? r.offer.amountKrw ?? null : k === 'ret' ? now(r) : r.dates.listing ?? null);

/** 회사를 고른 순서로. 값이 없는 곳은 어느 방향이든 맨 뒤 */
export const sortCos = (list: IpoRecord[], sort: CoSort): IpoRecord[] => list.map(r => ({ r, v: valueOf(r, sort.key) }))
  .sort((a, b) => (a.v == null || b.v == null ? Number(a.v == null) - Number(b.v == null) : (a.v < b.v ? 1 : a.v > b.v ? -1 : 0) * (sort.desc ? 1 : -1))).map(x => x.r);
/** 고른 것을 한 번 더 누르면 뒤집는다 */
export const nextSort = (now: CoSort, key: CoSort['key']): CoSort => ({ key, desc: now.key === key ? !now.desc : true });

/** 휴대폰에서 섹터·테마를 눌렀을 때: 오른 곳과 내린 곳, 그 아래 한 줄짜리 회사 목록. 순서는 전체를 세운 뒤 앞에서부터 보인다 */
export function SectorPhone({ list, sort, onSort }: { list: IpoRecord[]; sort: CoSort; onSort: (x: CoSort) => void }) {
  const [n, setN] = useState(10);
  const rets = list.map(now), count = (f: (x: number) => boolean) => rets.filter(x => x != null && f(x)).length;
  const rows = sortCos(list, sort);
  return (
    <div className={s.box} data-testid="sector-phone">
      <StackBar parts={[{ label: '공모가보다 오른 곳', value: count(x => x > 0), tone: 'up1' }, { label: '내린 곳', value: count(x => x < 0), tone: 'down1' }, { label: '같은 곳', value: count(x => x === 0), tone: 'mid' }, { label: '미확인', value: rets.filter(x => x == null).length, tone: 'light' }]} />
      <div className={s.sort}>
        {KEYS.map(k => { const on = sort.key === k.key; return <button key={k.key} type="button" aria-pressed={on} onClick={() => onSort(nextSort(sort, k.key))}>{k.label}<i aria-hidden>{on ? (sort.desc ? '▼' : '▲') : ''}</i></button>; })}
        <SlideLine pick />
        <span>공모가 대비</span>
      </div>
      <ul>{rows.slice(0, n).map(r => { const v = now(r); return (
        <li key={r.id} data-testid="sector-mini"><Link href={`/company/${r.id}/`}><b>{r.name}</b>
          <span>{sort.key === 'amount' ? (r.offer.amountKrw ? `${Math.round(r.offer.amountKrw / 1e8).toLocaleString('ko-KR')}억` : '미확인') : fmtYMD(r.dates.listing)}</span>
          <em data-dir={v == null ? undefined : v > 0 ? 'up' : v < 0 ? 'down' : undefined}>{v == null ? '미확인' : fmtSignedPct(v)}</em></Link></li>); })}</ul>
      {rows.length > n && <button type="button" className={s.more} onClick={() => setN(n + 20)}>더 보기 ({rows.length - n}곳 남음)</button>}
    </div>
  );
}
