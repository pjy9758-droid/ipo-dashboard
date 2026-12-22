'use client';
import { MetaLine } from './MetaLine';
import { Fragment, useState } from 'react';
import { DEFAULT_FOCUS, sortBrokerNames } from '@/lib/brokers';
import { FitLine } from './FitLine';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { leagueTable, type LeagueKey } from '@/lib/league';
import { StackBar, StackLegend } from './StackBar';
import s from './league.module.css';
import { FilterBar, FilterGroup } from './FilterGroup';
import { PcNote } from './PcNote';

const ROLE_LABEL = { lead: '대표', co: '공동', under: '인수' } as const;

const FIRST_YEAR = 2016;
const KEYS: { key: LeagueKey; label: string }[] = [
  { key: 'amount', label: '인수금액' }, { key: 'lead', label: '대표주관 건수' }, { key: 'fee', label: '인수수수료' },
];
const n0 = new Intl.NumberFormat('ko-KR');
const eok = (x: number) => (x >= 1e12 ? `${(x / 1e12).toFixed(2)}조` : `${n0.format(Math.round(x / 1e8))}억`);
const pct = (x: number) => `${(x * 100).toFixed(x >= 0.1 ? 1 : 2)}%`;
const dot = (d: string) => d.replaceAll('-', '.');

/** 주관사 리그테이블: 상장 연도별 인수금액 순위 */
export function LeagueBoard({ records, today, asOf }: { records: IpoRecord[]; today: string; asOf: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState<number | null>(thisYear);
  const [key, setKey] = useState<LeagueKey>('amount');
  const [open, setOpen] = useState<string | null>(null);
  const t = leagueTable(records, year, key, today);
  const top = t.rows[0];
  const maxV = Math.max(...t.rows.map(r => r.amount), 1);
  const [focus, setFocus] = useState(DEFAULT_FOCUS);
  const homeIdx = focus ? t.rows.findIndex(r => r.broker === focus) : -1;
  const home = t.rows[homeIdx];
  const label = year === null ? `${FIRST_YEAR}년 이후` : `${year}년`;
  const keyLabel = KEYS.find(k => k.key === key)!.label;
  const hit = (k: LeagueKey) => (key === k ? '' : undefined);   // 순위 기준으로 고른 칸에 옅은 붉은 음영
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>{top ? <>{label} {keyLabel} 1위는 {top.broker}, {key === 'lead' ? `대표주관 ${top.deals.lead}건` : eok(key === 'fee' ? top.fee : top.amount)}</> : <>{label} 리그테이블</>}</FitLine>
        <p className={s.sub}>
          {label} 상장 {t.deals}건, 증권사 {t.rows.length}곳, 인수 총액 {eok(t.total)}
          {home && <>, <b data-testid="home-rank" className={s.homeTxt}>{focus} {homeIdx + 1}위, {eok(home.amount)}</b></>}
        </p>
      </header>
      <PcNote>휴대폰에서는 인수금액·대표주관 건수만 보여 줍니다. 인수수수료는 기준에서 고르면 나오고, 대표 딜 평균·최근 딜은 PC 화면에서 볼 수 있습니다.</PcNote>

      <FilterBar>
        <FilterGroup label="연도" aria="상장 연도 고르기">
        <select aria-label="상장 연도" className={s.year} value={year ?? 'all'} onChange={e => setYear(e.target.value === 'all' ? null : Number(e.target.value))}>
          <option value="all">전체</option>
          {years.map(y => <option key={y} value={y}>{y}년</option>)}
        </select>
        </FilterGroup>
        <FilterGroup label="강조" aria="강조할 증권사 고르기">
        <select aria-label="강조할 증권사" className={s.year} value={focus} onChange={e => setFocus(e.target.value)}>
          <option value="">강조 안 함</option>
          {sortBrokerNames(t.rows.map(r => r.broker)).map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        </FilterGroup>
        <FilterGroup label="기준" aria="순위 기준">
        {KEYS.map(k => (
          <button key={k.key} type="button" className={`${s.chip} ${key === k.key ? s.on : ''}`} aria-pressed={key === k.key} onClick={() => setKey(k.key)}>{k.label}</button>
        ))}
        </FilterGroup>
      </FilterBar>

      <div className={s.legendRow}>
        <StackLegend items={[{ label: '대표주관 몫', tone: 'strong' }, { label: '공동주관 몫', tone: 'mid' }, { label: '인수단 몫', tone: 'light' }]} />
        <span className={s.legendNote}>막대 길이는 1위 대비 인수금액</span>
      </div>

      {t.rows.length === 0 ? <p className={s.empty}>이 해에 인수 정보가 있는 상장 없음</p> : (
        <div className={s.scroll}>
          <div className={s.list} data-key={key}>
            <div className={s.listhead}>
              <span /><span>증권사</span><span className={s.r}>인수금액</span><span className={s.r}>대표주관</span>
              <span className={s.r}>대표 딜 평균</span><span className={s.r}>인수수수료</span><span>최근 대표주관</span>
            </div>
            {t.rows.map((r, i) => (
              <Fragment key={r.broker}>
              <div data-testid={`league-${r.broker}`} className={`${s.row} ${r.broker === focus ? s.home : ''}`}>
                <span className={s.idx}>{i + 1}</span>
                <span className={s.name}>
                  <b>{r.broker}</b>
                  <StackBar caption={false} scale={r.amount / maxV} parts={[
                    { label: '대표', value: r.byRole.lead, tone: r.broker === focus ? 'home' : 'strong' },
                    { label: '공동', value: r.byRole.co, tone: 'mid' },
                    { label: '인수', value: r.byRole.under, tone: 'light' },
                  ]} />
                </span>
                <span className={s.r} data-hit={hit('amount')}><b>{eok(r.amount)}</b><small>점유율 {pct(r.share)}</small></span>
                <span className={s.r} data-hit={hit('lead')}><button type="button" className={`${s.countBtn} ${open === r.broker ? s.countOn : ''}`} aria-expanded={open === r.broker}
                  aria-label={`${r.broker} 상장 ${r.dealList.length}건 보기`} onClick={() => setOpen(o => (o === r.broker ? null : r.broker))}><b>{r.deals.lead}건</b></button><small>{[r.deals.co && `공동 ${r.deals.co}`, r.deals.under && `인수 ${r.deals.under}`].filter(Boolean).join(', ') || '–'}</small></span>
                <span className={s.r}><b>{r.avgLeadDeal != null ? eok(r.avgLeadDeal) : '–'}</b><small>{r.largestLead ? `최대 ${eok(r.largestLead.amount)} ${r.largestLead.name}` : ''}</small></span>
                <span className={s.r} data-hit={hit('fee')}><b>{r.fee ? eok(r.fee) : '–'}</b><small>{r.feeRate != null ? `수수료율 ${pct(r.feeRate)}` : ''}</small></span>
                <span className={s.recent}>
                  {r.recentLead ? <><Link href={`/company/${r.recentLead.id}/`}>{r.recentLead.name}</Link><small>{dot(r.recentLead.date)}, {eok(r.recentLead.amount)}</small></> : <small>–</small>}
                </span>
              </div>
              {open === r.broker && (
                <div className={s.dealsBox} data-testid={`deals-${r.broker}`}>
                  <p className={s.dealsHead}>{r.broker}, {label} 상장 참여 {r.dealList.length}건</p>
                  <ul className={s.deals}>
                    {r.dealList.map(d => (
                      <li key={d.id}>
                        <Link href={`/company/${d.id}/`}>{d.name}</Link>
                        <MetaLine parts={[dot(d.date), ROLE_LABEL[d.role], d.track, `인수 ${eok(d.amount)}`]} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              </Fragment>
            ))}
          </div>
        </div>
      )}
      <p className={s.note}>
        DART 증권신고서 인수인정보 기준({asOf}), 상장일이 속한 해로 집계, 스팩 제외, 인수금액은 인수인별 금액(없으면 인수주식수 × 확정공모가) ·
        대표 딜 평균은 대표주관을 맡은 공모의 전체 규모 평균{t.missing ? `, 인수 정보가 없는 상장 ${t.missing}건 제외` : ''}
      </p>
    </main>
  );
}
