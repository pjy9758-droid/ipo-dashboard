'use client';
import { filterOf, solo, toggle } from '@/lib/pick';
import { PickAll } from './PickAll';
import { MetaLine } from './MetaLine';
import { Fragment, useMemo } from 'react';
import Link from 'next/link';
import type { IpoRecord, Market } from '@/lib/types';
import { MARKET_LABEL } from '@/lib/format';
import { addDays } from '@/lib/dates';
import { calendarEvents, monthWeeks, weekSegments, CAL_KINDS, CAL_SHORT, type CalKind } from '@/lib/calendar';
import { brokerShort } from '@/lib/brokers';
import { useUrlState } from '@/lib/url-state';
import s from './calendar.module.css';
import { FilterBar, FilterGroup } from './FilterGroup';
import { FitLine } from './FitLine';
import { useKstToday } from './useKstToday';
import { Roll } from './RollNumber';
import { XlsxButton } from './XlsxButton';

const LANES = 4;
/** 휴대폰 점과 그날 목록의 순서: 청약과 상장 먼저 */
const ORDER: CalKind[] = ['subscription', 'listing', 'demand', 'payment', 'filing', 'unlock', 'expiry'];
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const MARKETS: Market[] = ['KOSPI', 'KOSDAQ'];

export function CalendarBoard({ records, today: buildToday, asOf = buildToday }: { records: IpoRecord[]; today: string; asOf?: string }) {
  const today = useKstToday(buildToday);
  const [ym, setYm] = useUrlState('month', { y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }, { keep: true, write: v => `${v.y}-${String(v.m).padStart(2, '0')}`, read: raw => (/^20\d{2}-(0[1-9]|1[0-2])$/.test(raw) ? { y: Number(raw.slice(0, 4)), m: Number(raw.slice(5)) } : undefined) });
  const [kinds, setKinds] = useUrlState<CalKind[]>('kinds', ORDER, { ok: v => v.every(k => ORDER.includes(k)) });
  const [markets, setMarkets] = useUrlState<Market[]>('markets', MARKETS, { ok: v => v.every(m => MARKETS.includes(m)) });
  const [q, setQ] = useUrlState('q', '');
  const [day, setDay] = useUrlState<string | undefined>('day', undefined, { keep: true, ok: v => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') });   // 휴대폰 달력에서 누른 날
  const [more, setMore] = useUrlState('open', '', { keep: true });   // PC 달력에서 '+4'를 눌러 펼친 날
  const all = useMemo(() => calendarEvents(records), [records]);
  const kf = filterOf(ORDER, kinds), mf = filterOf(MARKETS, markets);   // 비어 있으면 전체
  const events = all.filter(e => (!kf.length || kf.includes(e.kind)) && (!mf.length || mf.includes(e.market))
    && (!q.trim() || e.name.includes(q.trim()) || e.brokers.some(b => b.includes(q.trim()))));
  const weeks = monthWeeks(ym.y, ym.m);
  const mm = `${ym.y}-${String(ym.m).padStart(2, '0')}`;
  const inMonth = events.filter(e => e.start.slice(0, 7) <= mm && e.end.slice(0, 7) >= mm);
  const nowN = events.filter(e => e.start <= today && e.end >= today).length;
  const soon = addDays(today, 14);
  const nextN = events.filter(e => e.start > today && e.start <= soon).length;
  // 휴대폰: 누른 날, 없으면 오늘(이번 달)부터 일정이 있는 첫날. 검색 중이면 그 달의 결과를 모두
  const byKind = (a: (typeof events)[number], b: (typeof events)[number]) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.start.localeCompare(b.start, 'ko') || a.name.localeCompare(b.name, 'ko');
  const on = (d: string) => inMonth.filter(e => e.start <= d && e.end >= d).sort(byKind);
  const days = weeks.flat().filter(d => d.slice(0, 7) === mm), thisMonth = mm === today.slice(0, 7), from = days.filter(d => !thisMonth || d >= today);
  const picked = day && day.slice(0, 7) === mm ? day : from.find(d => on(d).length) ?? (thisMonth ? today : days[0]);
  const listed = q.trim() ? [...inMonth].sort((a, b) => a.start.localeCompare(b.start, 'ko') || a.name.localeCompare(b.name, 'ko')) : on(picked);
  const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;
  const move = (d: number) => setYm(({ y, m }) => { const t = y * 12 + (m - 1) + d; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; });
  const chip = (on: boolean) => `${s.chip} ${on ? s.on : ''}`;

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>{ym.y}년 {ym.m}월 공모 일정 {inMonth.length}건</FitLine>
        <p className={s.sub}>
          <span data-testid="cal-now" className={s.now}>진행 중 <b><Roll>{nowN}</Roll></b></span>
          <span data-testid="cal-next" className={s.next}>2주 안에 시작 <b><Roll>{nextN}</Roll></b></span>
        </p>
        <XlsxButton title="공모 캘린더" asOf={asOf} note={[['달', `${ym.y}년 ${ym.m}월`], ['일정', !kf.length ? '전체' : kinds.map(x => CAL_KINDS.find(z => z.key === x)!.label).join(', ') || '없음'], ['시장', !mf.length ? '전체' : markets.map(x => MARKET_LABEL[x]).join(', ') || '없음'], ['검색어', q || '없음']]} sheets={async () => (await import('@/lib/page-sheets')).calendarSheets(inMonth, events)} />
      </header>
      <FilterBar>
        <FilterGroup label="월" aria="달 고르기" testId="cal-month">
          <button type="button" className={s.chip} aria-label="이전 달" onClick={() => move(-1)}>‹</button>
          <b className={s.month}>{ym.y}.{String(ym.m).padStart(2, '0')}</b>
          <button type="button" className={s.chip} aria-label="다음 달" onClick={() => move(1)}>›</button>
          <button type="button" className={s.reset} onClick={() => setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) })}>이번 달</button>
        </FilterGroup>
        <FilterGroup label="시장">
          <PickAll label="시장" all={MARKETS} cur={markets} onPick={setMarkets} />{MARKETS.map(m => <button key={m} type="button" data-check="filter" aria-pressed={markets.includes(m)} onClick={() => setMarkets(toggle(MARKETS, markets, m))}>{MARKET_LABEL[m]}</button>)}
        </FilterGroup>
        <FilterGroup label="구분" aria="일정 구분">
          <PickAll label="구분" all={ORDER} cur={kinds} onPick={setKinds} />
          {CAL_KINDS.map(k => (
            <button key={k.key} type="button" data-check="filter" aria-pressed={kinds.includes(k.key)} onClick={() => setKinds(toggle(ORDER, kinds, k.key))}>
              {k.label}
            </button>
          ))}
        </FilterGroup>
        <FilterGroup label="검색">
          <input type="search" className={s.search} aria-label="회사명·주관사 검색" placeholder="회사명·주관사" value={q} onChange={e => setQ(e.target.value)} />
        </FilterGroup>
      </FilterBar>

      <div data-box="" className={s.cal}>
        <div className={s.dow}>{DOW.map(d => <span key={d}>{d}</span>)}</div>
        {weeks.map(week => {
          const segs = weekSegments(events, week);
          const shown = segs.filter(g => g.lane < LANES);
          const hidden = (d: string) => segs.filter(g => g.lane >= LANES && g.event.start <= d && g.event.end >= d).length;
          const all4 = week.includes(more) ? events.filter(e => e.start <= more && e.end >= more).sort(byKind) : [];
          return (
            <Fragment key={week[0]}><div className={s.week}>
              {week.map((d, i) => (
                <div key={d} className={`${s.day} ${d.slice(0, 7) !== mm ? s.out : ''}`} style={{ gridColumn: i + 1 }}>
                  <span className={`${s.num} ${d === today ? s.today : ''}`} data-cal-today={d === today ? '' : undefined}>{Number(d.slice(8))}</span>
                </div>
              ))}
              {week.map((d, i) => hidden(d) > 0 && (
                <button type="button" key={`m${d}`} className={s.more} style={{ gridColumn: i + 1, gridRow: LANES + 2 }} aria-expanded={more === d} aria-label={`${md(d)} 일정 모두 보기, ${hidden(d)}건 더`} onClick={() => setMore(more === d ? '' : d)}>+{hidden(d)}</button>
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
            {all4.length > 0 && <section className={s.moreBox} data-testid="cal-more" aria-label={`${md(more)} 일정`}>
              <p className={s.moreHead}><b>{md(more)} {DOW[new Date(`${more}T00:00:00Z`).getUTCDay()]}</b><span>일정 {all4.length}건</span><button type="button" onClick={() => setMore('')}>닫기</button></p>
              <ol>{all4.map(e => <li key={`${e.id}-${e.kind}-${e.note ?? ''}`}><span className={s.pKind}><i className={`${s.pDot} ${s[e.kind]}`} />{CAL_SHORT[e.kind]}{e.note && ` ${e.note}`}</span><Link href={`/company/${e.id}/`}>{e.name}</Link></li>)}</ol>
            </section>}
            </Fragment>
          );
        })}
      </div>
      {/* 휴대폰: 날짜마다 색 점, 누르면 아래에 그날 일정 */}
      <section data-box="" className={s.phone} aria-label="휴대폰 달력">
        <div className={s.pNav}>
          <button type="button" aria-label="앞 달 보기" onClick={() => move(-1)}>‹</button><b>{mm.replace('-', '.')}</b><button type="button" aria-label="뒤 달 보기" onClick={() => move(1)}>›</button>
          {!thisMonth && <button type="button" className={s.reset} onClick={() => setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) })}>이번 달로</button>}
        </div>
        <div className={s.pKey} role="group" aria-label="일정 골라 보기" data-some={kf.length ? '' : undefined}>{ORDER.map(k => (
          <button key={k} type="button" role="checkbox" aria-checked={kf.includes(k)} aria-label={`${CAL_KINDS.find(x => x.key === k)!.label} 일정만 보기`} onClick={() => setKinds(solo(ORDER, kinds, k))}><i className={`${s.pDot} ${s[k]}`} />{CAL_SHORT[k]}</button>
        ))}</div>
        <div className={s.pGrid}>
          {DOW.map(d => <span key={d} className={s.pDow}>{d}</span>)}
          {weeks.flat().map(d => {
            const out = d.slice(0, 7) !== mm, es = out ? [] : on(d);
            return (
              <button key={d} type="button" data-testid="cal-day" data-out={out ? '' : undefined} disabled={out} aria-current={!out && !q.trim() && d === picked ? 'date' : undefined} aria-label={out ? undefined : `${md(d)} 일정 ${es.length}건`}
                className={`${s.pDay} ${d === today ? s.pToday : ''}`} onClick={() => { setQ(''); setDay(d); }}>
                <em>{Number(d.slice(8))}</em><span>{ORDER.filter(k => es.some(e => e.kind === k)).map(k => <i key={k} data-dot={k} className={`${s.pDot} ${s[k]}`} />)}</span>
              </button>
            );
          })}
        </div>
        <p className={s.pPicked} data-testid="cal-picked">{q.trim() ? '검색 결과' : <>{md(picked)} {DOW[new Date(`${picked}T00:00:00Z`).getUTCDay()]}{picked === today && <em>오늘</em>}</>}<small>{listed.length}건</small></p>
        <ol data-testid="cal-list" className={s.list}>
          {!listed.length && <li className={s.pNone}>일정 없음</li>}
          {listed.map(e => (
            <li key={`${e.id}-${e.kind}-${e.note ?? ''}`} data-testid="cal-item">
              <span className={s.pKind}><i className={`${s.pDot} ${s[e.kind]}`} />{CAL_KINDS.find(k => k.key === e.kind)!.label}{e.note && <small>{e.note}</small>}</span>
              <Link href={`/company/${e.id}/`}>{e.name}</Link>
              <span className={s.pWhen}>{md(e.start)}{e.end !== e.start && `~${e.end.slice(0, 7) === e.start.slice(0, 7) ? Number(e.end.slice(8)) : md(e.end)}`}</span>
              <em><MetaLine parts={[MARKET_LABEL[e.market], e.brokers[0] && brokerShort(e.brokers[0])]} /></em>
            </li>
          ))}
        </ol>
      </section>
      <p className={s.note}>KIND 공모기업·DART 증권신고서 일정 기준, 확약 해제는 기관 확약이 있는 상장사의 상장일부터 15일·1·3·6개월 뒤, 승인 만료는 승인 후 신고서를 내지 않은 회사의 승인 6개월 뒤 (상장일·승인일로 계산한 날짜라 실제와 하루쯤 다를 수 있음)<span className={s.pcOnly}>, 막대를 누르면 기업 페이지, 한 칸에 {LANES}줄까지 보이고 나머지는 +N</span></p>
    </main>
  );
}
