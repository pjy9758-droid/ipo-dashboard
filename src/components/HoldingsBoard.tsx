'use client';
import { fmtYMD, shortDates } from '@/lib/format';
import { Fragment, useState } from 'react';
import { DEFAULT_FOCUS, sortBrokerNames } from '@/lib/brokers';
import { HOLDING_LABEL, visibleHoldings, valueHolding, type Holding } from '@/lib/holdings';
import { daysBetween } from '@/lib/dates';
import { useUrlState } from '@/lib/url-state';
import s from './holdings.module.css';
import { FilterBar, FilterGroup } from './FilterGroup';
import { PcNote } from './PcNote';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';
import { TableBox } from './TableBox';
import { SlideLine } from './SlideLine';
import { holdingSheets } from '@/lib/work-sheets';

const num = (x?: number) => (x === undefined ? '–' : x.toLocaleString('ko-KR'));
/** 평가손익은 억 단위로 통일. 1억 이상은 소수 1자리, 그 아래는 2자리, 0.01억 미만은 3자리 */
const krwShort = (x: number) => {
  const a = Math.abs(x) / 1e8, sign = x >= 0 ? '+' : '-';
  return `${sign}${a.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}억`;
};
const won = (x?: number) => (x === undefined ? '–' : `${(x / 1e8).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}억`);

function When({ h, today }: { h: Holding; today: string }) {
  if (!h.sellableFrom) return <td data-testid="when" className={s.when}><span className={s.wait}>상장 전</span></td>;
  const d = daysBetween(today, h.sellableFrom);
  return (
    <td data-testid="when" className={s.when}>
      <b>{fmtYMD(h.sellableFrom)}</b>
      {d > 0 ? <span className={d <= 30 ? s.soon : s.wait}>D-{d}</span> : <span className={s.open}>{h.kind === 'warrant' ? '행사 가능' : '매도 가능'}</span>}
    </td>
  );
}

/** 주관사가 공모에서 받은 물량과 매도(행사) 가능일 */
/** 비고: 부분마다, 긴 괄호 설명은 따로 한 줄씩 (짧은 꼬리표는 앞 줄에 붙임) */
function memoLines(h: { until?: string; note?: string }): string[] {
  const parts = [h.until ? `${h.until}까지 행사` : '', ...(h.note ?? '').split(' · ')].filter(Boolean);
  return parts.map(shortDates).flatMap(p => p.split(/\s(?=\([^)]{7,}\))/));   // (추정)처럼 짧은 괄호는 같은 줄에
}

/** 휴대폰에서 줄을 누르면 펼쳐지는 세부 정보: 표에서 뺀 칸을 모두 보여 준다 */
function More({ h, v }: { h: Holding; v: ReturnType<typeof valueHolding> }) {
  const none = h.listing ? '미확인' : '상장 전', memo = memoLines(h), amount = h.amountKrw ?? (v.cost && h.shares !== undefined ? v.cost * h.shares : undefined);
  const rows: [string, React.ReactNode, string?][] = [
    ['주관사', h.broker], ['수량', h.shares === undefined ? '미확인' : `${num(h.shares)}주`],
    [h.kind === 'warrant' ? '행사가' : '취득가', v.cost ? `${num(v.cost)}원` : '미확인'], [h.kind === 'warrant' ? '행사금액' : '취득금액', amount ? won(amount) : '미확인'],
    ['현재가', v.price ? <>{num(v.price)}원{v.priceDate && <small>{fmtYMD(v.priceDate)}</small>}</> : none],
    ['평가손익', v.belowStrike ? '행사가 미달' : v.gain == null ? none : krwShort(v.gain), v.gain == null || v.belowStrike ? undefined : v.gain >= 0 ? s.up : s.down],
    ['상장일', h.listing ? fmtYMD(h.listing) : '상장 전'], ['공시', h.source ? <a href={h.source} target="_blank" rel="noreferrer">공시 보기</a> : '미확인'],
  ];
  return (
    <tr className={s.moreRow} data-testid="holding-more"><td colSpan={4}>
      <dl>{rows.map(([k, x, c]) => <div key={k}><dt>{k}</dt><dd className={c}>{x}</dd></div>)}
        {memo.length > 0 && <div className={s.moreMemo}><dt>비고</dt><dd>{memo.map((l, i) => <span key={i}>{l}</span>)}</dd></div>}</dl>
    </td></tr>
  );
}

const DAYS = ['30', '60', '90'];

export function HoldingsBoard({ holdings, today, asOf, prices = {} }: { holdings: Holding[]; today: string; asOf: string; prices?: Record<string, { latest?: number; latestDate?: string; offerPrice?: number }> }) {
  // 처음엔 전체 (DEFAULT_FOCUS 가 비어 있음)
  const [broker, setBroker] = useUrlState('broker', visibleHoldings(holdings, today).some(h => h.broker.split('·').includes(DEFAULT_FOCUS)) ? DEFAULT_FOCUS : '');
  const all = visibleHoldings(holdings, today);
  const brokers = sortBrokerNames(new Set(all.flatMap(h => h.broker.split('·'))));
  const [showUnconfirmed, setShowUnconfirmed] = useUrlState('more', false);
  const byBroker = broker ? all.filter(h => h.broker.split('·').includes(broker)) : all;
  const unconfirmed = byBroker.filter(h => h.unconfirmed).length;
  const known = showUnconfirmed ? byBroker : byBroker.filter(h => !h.unconfirmed);
  // 풀리는 때: 오늘부터 그 날수 안에 팔 수 있게 되는 것만. 목록은 언제나 빨리 풀리는 순 (사용자 결정, 2026-12-29)
  const [within, setWithin] = useUrlState('within', '', { ok: x => x === '' || DAYS.includes(x) });
  const inDays = (n: string) => known.filter(h => !n || (h.sellableFrom && h.sellableFrom > today && daysBetween(today, h.sellableFrom) <= Number(n)));
  const rows = inDays(within);
  const [open, setOpen] = useState<string[]>([]);   // 휴대폰에서 펼친 줄
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>주관사 보유 물량</FitLine>
        <FitLine as="p" min={11}>{`주관사 물량과 매도 가능일, 공시에서 확인할 수 있는 물량만, ${fmtYMD(asOf)} 기준`}</FitLine>
        <XlsxButton title="보유 물량" asOf={asOf} note={[['주관사', broker || '전체'], ['풀리는 때', within ? `${within}일 안` : '전체'], ['취득 미확인 물량', showUnconfirmed ? '포함' : '제외']]} sheets={() => holdingSheets(rows, prices)} />
      </header>
      <PcNote>기업을 누르면 수량·취득가·평가손익 같은 세부 정보가 보입니다.</PcNote>
      <FilterBar>
      <FilterGroup label="주관사" aria="주관사 고르기">
        <select aria-label="주관사" value={broker} onChange={e => setBroker(e.target.value)}>
          <option value="">전체</option>
          {brokers.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
      </FilterGroup>
      <FilterGroup label="풀리는 때" aria="풀리는 때 고르기" testId="within">
        {['', ...DAYS].map(n => { const c = inDays(n).length; return <button key={n} type="button" aria-label={n ? `${n}일 안에 풀리는 ${c}건` : `전체 ${c}건`} aria-pressed={within === n} disabled={!!n && !c && within !== n} onClick={() => setWithin(n)}>{n ? `${n}일` : '전체'}</button>; })}
        <SlideLine pick />
      </FilterGroup>
      {unconfirmed > 0 && <FilterGroup label="보기" aria="취득 미확인 물량"><button type="button" data-check="" aria-pressed={showUnconfirmed} onClick={() => setShowUnconfirmed(v => !v)}
        title="1% 의무취득분은 확약 기관 배정이 기준(기관 몫의 40%, 2025년까지 낸 신고서는 30%)에 못 미칠 때만 삽니다. 실적보고서로 확인되지 않은 것은 숨깁니다.">
        {`취득 미확인 ${unconfirmed}건 포함`}</button></FilterGroup>}
      </FilterBar>
      {rows.length === 0 ? <p className={s.empty}>{within ? `${within}일 안에 풀리는 물량이 없습니다.` : '표시할 물량이 없습니다. 최근 2년 안의 공모 공시를 아직 읽지 못했거나, 보유 물량이 없습니다.'}</p> : (
        <div data-box=""><TableBox className={s.scroll}>
          <table className={s.table}>
            <thead><tr><th data-align="left">매도 가능일</th><th data-align="left">회사</th><th>주관사</th><th>구분</th><th data-align="right">수량(주)</th><th data-align="right">취득가</th><th data-align="right">현재가</th><th data-align="right">수익률</th><th data-align="right">취득금액</th><th data-align="right">평가손익</th><th>상장일</th><th data-align="left">비고</th><th>공시</th></tr></thead>
            <tbody>
              {rows.map((h, i) => { const v = valueHolding(h, prices[h.recordId]), id = [h.recordId, h.kind, h.broker, h.shares, h.sellableFrom].join('|'), on = open.includes(id); return (
                <Fragment key={`${id}-${i}`}>
                <tr data-testid="holding" className={on ? s.opened : undefined} onClick={() => setOpen(o => (o.includes(id) ? o.filter(x => x !== id) : [...o, id]))}>
                  <When h={h} today={today} />
                  <td data-testid="company" className={s.company}>{h.company}<button type="button" className={s.moreBtn} aria-expanded={on} aria-label={`${h.company} ${HOLDING_LABEL[h.kind]} 세부 정보`} /></td>
                  <td data-testid="broker">{h.broker}</td>
                  <td><span className={`${s.kind} ${s[h.kind]}`}>{HOLDING_LABEL[h.kind]}</span></td>
                  <td className={s.num}>{num(h.shares)}</td>
                  <td className={s.num} data-testid="cost">{v.cost ? `${num(v.cost)}원` : '–'}</td>
                  <td className={s.num} data-testid="price">{v.price ? <>{num(v.price)}원{v.priceDate && <small className={s.asof}>{fmtYMD(v.priceDate)}</small>}</> : '–'}</td>
                  <td className={`${s.num} ${v.ret == null ? '' : v.ret >= 0 ? s.up : s.down}`} data-testid="ret">{v.belowStrike ? <span className={s.muted} title="행사 여부가 정해지지 않은 권리라 손실로 보지 않음">행사가 미달</span> : v.ret == null ? '–' : `${v.ret >= 0 ? '+' : ''}${(v.ret * 100).toFixed(1)}%`}</td>
                  <td className={s.num}>{won(h.amountKrw ?? (v.cost ? v.cost * h.shares : undefined))}</td>
                  <td className={`${s.num} ${v.gain == null ? '' : v.gain >= 0 ? s.up : s.down}`} data-testid="gain">{v.gain == null ? '–' : krwShort(v.gain)}</td>
                  <td>{h.listing ? fmtYMD(h.listing) : '–'}</td>
                  <td className={s.memo} data-testid="memo">{memoLines(h).length ? memoLines(h).map((l, i) => <span key={i}>{l}</span>) : '–'}</td>
                  <td>{h.source ? <a href={h.source} target="_blank" rel="noreferrer">보기</a> : '–'}</td>
                </tr>
                {on && <More h={h} v={v} />}
                </Fragment>
              ); })}
            </tbody>
          </table>
        </TableBox></div>
      )}
      <p className={s.note}>
        매도 가능일 = 상장일 + 공시에 적힌 보유 기간입니다. 의무인수분은 「코스닥시장 상장규정」, 1% 의무취득분은 「증권 인수업무 등에 관한 규정」 제9조제14항(상장일부터 6개월 이상),
        신주인수권은 공시의 행사 가능 기간을 따릅니다. 실권주 인수분은 보유 의무가 없어 상장일부터 팔 수 있습니다.
        증권발행실적보고서에 실권주 인수로 의무인수 신주를 발행하지 않았다고 적힌 경우 그 물량은 빼고 보여 드립니다.
        아직 못 판 물량과 최근 1년 안에 풀린 물량, 행사 기간이 남은 신주인수권만 보입니다.
        공시(증권신고서·증권발행실적보고서)에서 확인할 수 있는 물량만 적었으며, 공시 뒤 사고판 물량은 반영하지 않습니다.
        신주인수권은 행사 여부가 정해지지 않은 권리라 현재가가 행사가보다 낮으면 손실 대신 &lsquo;행사가 미달&rsquo;로 표시합니다.
      </p>
    </main>
  );
}
