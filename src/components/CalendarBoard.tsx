'use client';
import { MetaLine } from './MetaLine';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord, Market } from '@/lib/types';
import { MARKET_LABEL } from '@/lib/format';
import { addDays } from '@/lib/dates';
import { calendarEvents, monthWeeks, weekSegments, CAL_KINDS, CAL_SHORT, type CalKind } from '@/lib/calendar';
import { brokerShort } from '@/lib/brokers';
import s from './calendar.module.css';
import { FilterBar, FilterGroup } from './FilterGroup';
import { FitLine } from './FitLine';
import { useKstToday } from './useKstToday';

const LANES = 4;
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const MARKETS: Market[] = ['KOSPI', 'KOSDAQ'];

export function CalendarBoard({ records, today: buildToday }: { records: IpoRecord[]; today: string }) {
  const today = useKstToday(buildToday);
  const [ym, setYm] = useState({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) });
  const [kinds, setKinds] = useState<CalKind[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const flip = <T,>(l: T[], v: T) => l.includes(v) ? l.filter(x => x !== v) : [...l, v];
  const [q, setQ] = useState('');
  const [past, setPast] = useState(false);   // 휴대폰 목록: 이번 달의 지난 일정을 펼쳤는지
  const all = useMemo(() => calendarEvents(records), [records]);
  const events = all.filter(e => (!kinds.length || kinds.includes(e.kind)) && (!markets.length || markets.includes(e.market))
    && (!q.trim() || e.name.includes(q.trim()) || e.brokers.some(b => b.includes(q.trim()))));
  const weeks = monthWeeks(ym.y, ym.m);
  const mm = `${ym.y}-${String(ym.m).padStart(2, '0')}`;
  const inMonth = events.filter(e => e.start.slice(0, 7) <= mm && e.end.slice(0, 7) >= mm);
  const nowN = events.filter(e => e.start <= today && e.end >= today).length;
  const soon = addDays(today, 14);
  const nextN = events.filter(e => e.start > today && e.start <= soon).length;
  // 휴대폰 목록 (시작일 기준). 이번 달은 오늘부터 보이고 끝난 일정은 접는다. 다른 달이거나 검색 중이면 모두
  const listed = events.filter(e => e.start.slice(0, 7) === mm).sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  const fold = mm === today.slice(0, 7) && !q.trim();
  const over = fold ? listed.filter(e => e.end < today).length : 0;
  const phone = over && !past ? listed.filter(e => e.end >= today) : listed;
  const move = (d: number) => setYm(({ y, m }) => { const t = y * 12 + (m - 1) + d; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; });
  const chip = (on: boolean) => `${s.chip} ${on ? s.on : ''}`;

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>{ym.y}년 {ym.m}월 공모 일정 {inMonth.length}건</FitLine>
        <p className={s.sub}>
          <span data-testid="cal-now" className={s.now}>진행 중 <b>{nowN}</b></span>
          <span data-testid="cal-next" className={s.next}>2주 안에 시작 <b>{nextN}</b></span>
        </p>
      </header>
      <FilterBar>
        <FilterGroup label="월" aria="달 고르기">
          <button type="button" className={s.chip} aria-label="이전 달" onClick={() => move(-1)}>‹</button>
          <b className={s.month}>{ym.y}.{String(ym.m).padStart(2, '0')}</b>
          <button type="button" className={s.chip} aria-label="다음 달" onClick={() => move(1)}>›</button>
          <button type="button" className={s.reset} onClick={() => setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) })}>이번 달</button>
        </FilterGroup>
        <FilterGroup label="시장">
          {MARKETS.map(m => <button key={m} type="button" data-check="filter" aria-pressed={markets.includes(m)} onClick={() => setMarkets(flip(markets, m))}>{MARKET_LABEL[m]}</button>)}
        </FilterGroup>
        <FilterGroup label="구분" aria="일정 구분">
          {CAL_KINDS.map(k => (
            <button key={k.key} type="button" data-check="filter" aria-pressed={kinds.includes(k.key)} onClick={() => setKinds(flip(kinds, k.key))}>
              <i className={`${s.dot} ${s[k.key]}`} />{k.label}
            </button>
          ))}
        </FilterGroup>
        <FilterGroup label="검색">
          <input className={s.search} aria-label="회사명·주관사 검색" placeholder="회사명·주관사" value={q} onChange={e => setQ(e.target.value)} />
        </FilterGroup>
      </FilterBar>

      <div className={s.cal}>
        <div className={s.dow}>{DOW.map(d => <span key={d}>{d}</span>)}</div>
        {weeks.map(week => {
          const segs = weekSegments(events, week);
          const shown = segs.filter(g => g.lane < LANES);
          const hidden = (d: string) => segs.filter(g => g.lane >= LANES && g.event.start <= d && g.event.end >= d).length;
          return (
            <div key={week[0]} className={s.week}>
              {week.map((d, i) => (
                <div key={d} className={`${s.day} ${d.slice(0, 7) !== mm ? s.out : ''}`} style={{ gridColumn: i + 1 }}>
                  <span className={`${s.num} ${d === today ? s.today : ''}`} data-cal-today={d === today ? '' : undefined}>{Number(d.slice(8))}</span>
                </div>
              ))}
              {week.map((d, i) => hidden(d) > 0 && (
                <span key={`m${d}`} className={s.more} style={{ gridColumn: i + 1, gridRow: LANES + 2 }}>+{hidden(d)}</span>
              ))}
              {shown.map(g => (
                <Link key={`${g.event.id}-${g.event.kind}-${g.event.note ?? ''}`} href={`/company/${g.event.id}/`} data-testid="cal-bar"
                  title={`${g.event.name} ${CAL_KINDS.find(k => k.key === g.event.kind)!.label}${g.event.note ? ` ${g.event.note}` : ''} ${g.event.start}${g.event.end !== g.event.start ? ` ~ ${g.event.end}` : ''}`}
                  className={`${s.bar} ${s[g.event.kind]} ${g.continued ? s.cont : ''} ${g.continues ? s.goes : ''}`}
                  style={{ gridColumn: `${g.col} / span ${g.span}`, gridRow: g.lane + 2 }}>
                  <span>{CAL_SHORT[g.event.kind]}{g.event.note ? ` ${g.event.note}` : ''}</span>{g.event.name}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      {/* 휴대폰: 달력 대신 날짜별 목록 (시작일 기준) */}
      <ol data-testid="cal-list" className={s.list}>
        {over > 0 && <li className={s.pastRow}><button type="button" aria-expanded={past} onClick={() => setPast(!past)}>{past ? '지난 일정 접기' : `지난 일정 ${over}건 보기`}</button></li>}
        {over > 0 && !past && phone.length === 0 && <li className={s.pastRow}>이번 달 남은 일정 없음</li>}
        {phone.map(e => {
          const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;
          const on = e.start <= today && e.end >= today;
          return (
            <li key={`${e.id}-${e.kind}-${e.note ?? ''}`} data-testid="cal-item" data-today={on ? '' : undefined} className={on ? s.liOn : ''}>
              <span className={s.liDate}>{md(e.start)} {DOW[new Date(`${e.start}T00:00:00Z`).getUTCDay()]}</span>
              <b className={`${s.liKind} ${s[e.kind]}`}>{CAL_KINDS.find(k => k.key === e.kind)!.label}{e.note ? ` ${e.note}` : ''}</b>
              <Link href={`/company/${e.id}/`} className={s.liName}>{e.name}</Link>
              {e.end !== e.start && <small> ~{md(e.end)}</small>}
              <em className={s.liInfo}><MetaLine parts={[MARKET_LABEL[e.market], e.brokers[0] && brokerShort(e.brokers[0])]} /></em>
            </li>
          );
        })}
      </ol>
      <p className={s.note}>KIND 공모기업·DART 증권신고서 일정 기준, 확약 해제는 기관 확약이 있는 상장사의 상장일부터 15일·1·3·6개월 뒤, 승인 만료는 승인 후 신고서를 내지 않은 회사의 승인 6개월 뒤 (상장일·승인일로 계산한 날짜라 실제와 하루쯤 다를 수 있음), 막대를 누르면 기업 페이지, 한 칸에 {LANES}줄까지 보이고 나머지는 +N</p>
    </main>
  );
}
