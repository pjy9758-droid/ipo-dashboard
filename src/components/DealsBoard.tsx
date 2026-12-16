'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord, Market } from '@/lib/types';
import { similarDeals, dealSummary, modelStats, brokerCompare, EMPTY_DEAL_FILTER } from '@/lib/pitch';
import { leadBrokers, DEFAULT_FOCUS } from '@/lib/brokers';
import { DASH, MARKET_LABEL, trackLabel, fmtComp, fmtPct, fmtSignedPct, fmtWon, bandPosition, returnOf, valuationText } from '@/lib/format';
import { MarketTag } from './MarketTag';
import { PcNote } from './PcNote';
import s from './listings.module.css';
import d from './deals.module.css';

const FIRST_YEAR = 2016;
const MARKETS: Market[] = ['KOSPI', 'KOSDAQ', 'KONEX'];
const SLOTS = 4;
const eok = (x?: number | null) => (x == null ? DASH : `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`);
const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? undefined : Number(v));
const pctPt = (x: number | null) => (x == null ? DASH : `${x.toFixed(1)}%`);
const tone = (x?: number | null) => (x == null ? '' : x >= 0 ? s.up : s.down);

/** 유사 딜 비교: 조건에 맞는 과거 딜, 밸류에이션 방법별 배수·할인율, 증권사 비교 */
export function DealsBoard({ records, today, asOf }: { records: IpoRecord[]; today: string; asOf: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [from, setFrom] = useState(thisYear - 2);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [minA, setMinA] = useState('');
  const [maxA, setMaxA] = useState('');
  const [q, setQ] = useState('');
  const rows = useMemo(() => similarDeals(records, { ...EMPTY_DEAL_FILTER, from, markets, minAmount: num(minA), maxAmount: num(maxA), q }, today),
    [records, from, markets, minA, maxA, q, today]);
  const sum = dealSummary(rows);
  const models = modelStats(rows);

  // 비교할 증권사 후보: 2016년 이후 대표주관 건수 순
  const brokers = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of similarDeals(records, { ...EMPTY_DEAL_FILTER, from: FIRST_YEAR }, today)) for (const b of leadBrokers(r)) n.set(b, (n.get(b) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).map(([b]) => b);
  }, [records, today]);
  const [picks, setPicks] = useState<string[]>(() => {
    const rest = brokers.filter(b => b !== DEFAULT_FOCUS);
    return [DEFAULT_FOCUS, ...rest].slice(0, SLOTS);
  });
  const cmp = brokerCompare(rows, [...new Set(picks.filter(Boolean))]);
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);
  const toggle = (m: Market) => setMarkets(markets.includes(m) ? markets.filter(x => x !== m) : [...markets, m]);

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <h1>조건에 맞는 딜 {sum.count}건{sum.medianDiscount != null ? `, 할인율 가운데 ${sum.medianDiscount.toFixed(1)}%` : ''}</h1>
        <p className={s.sub}>일반 상장만 · 상장일 기준 · {asOf} 수집. 밸류에이션 방법·배수·할인율은 증권신고서 공모가 산정 요약표</p>
      </header>
      <PcNote />

      <div className={s.filters}>
        <div className={s.line}>
          <span className={s.lab}>기간</span>
          <select aria-label="시작 연도" className={s.sel} value={from} onChange={e => setFrom(Number(e.target.value))}>
            {years.map(y => <option key={y} value={y}>{y}년부터</option>)}
          </select>
          <span className={s.lab}>공모금액</span>
          <input aria-label="공모금액 최소 (억)" className={`${s.search} ${d.amt}`} inputMode="numeric" placeholder="최소 억" value={minA} onChange={e => setMinA(e.target.value)} />
          <span className={d.tilde}>~</span>
          <input aria-label="공모금액 최대 (억)" className={`${s.search} ${d.amt}`} inputMode="numeric" placeholder="최대 억" value={maxA} onChange={e => setMaxA(e.target.value)} />
          <input aria-label="회사명·업종·제품 검색" className={s.search} placeholder="회사명·업종·제품" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <div className={s.line}>
          <span className={s.lab}>시장</span>
          {MARKETS.map(m => <button key={m} type="button" aria-pressed={markets.includes(m)} className={`${s.chip} ${markets.includes(m) ? s.on : ''}`} onClick={() => toggle(m)}>{MARKET_LABEL[m]}</button>)}
          {(markets.length > 0 || minA || maxA || q) && <button type="button" className={s.reset} onClick={() => { setMarkets([]); setMinA(''); setMaxA(''); setQ(''); }}>필터 지우기</button>}
        </div>
      </div>

      <div className={`${s.avgs} ${d.six}`}>
        <div data-testid="sum-count"><span>딜 수</span><b>{sum.count}건</b></div>
        <div data-testid="sum-discount"><span>할인율 가운데</span><b>{pctPt(sum.medianDiscount)}</b></div>
        <div><span>기관경쟁률 가운데</span><b>{fmtComp(sum.medianComp)}</b></div>
        <div><span>첫날 수익률 평균</span><b className={tone(sum.avgFirstDay)}>{fmtSignedPct(sum.avgFirstDay)}</b></div>
        <div><span>밴드 상단 이상</span><b>{fmtPct(sum.aboveBand, 0)}</b></div>
        <div><span>현재 공모가 하회</span><b>{fmtPct(sum.belowOffer, 0)}</b></div>
      </div>

      <div className={d.two}>
        <section data-testid="models">
          <h2 className={d.h2}>밸류에이션 방법별 배수·할인율 <small>가운데 값</small></h2>
          {models.length === 0 ? <p className={s.note}>공모가 산정 요약표를 읽은 딜이 없습니다. 수집이 끝나면 채워집니다.</p> : (
            <table className={s.table}>
              <thead><tr><th>밸류에이션 방법</th><th className={s.r}>건수</th><th className={s.r}>배수</th><th className={s.r}>할인율</th></tr></thead>
              <tbody>{models.map(m => (
                <tr key={m.model} data-testid={`m-${m.model}`}>
                  <td>{m.model}</td><td className={s.r}>{m.count}건</td>
                  <td className={s.r}>{m.medianMultiple == null ? DASH : `${m.medianMultiple.toFixed(1)}배`}</td>
                  <td className={s.r}>{pctPt(m.medianDiscount)}</td>
                </tr>))}
              </tbody>
            </table>)}
        </section>

        <section data-testid="broker-compare">
          <h2 className={d.h2}>증권사 비교 <small>대표주관 기준, 위 조건 안에서</small></h2>
          <div className={d.picks}>
            {Array.from({ length: SLOTS }, (_, i) => (
              <select key={i} aria-label={`비교 증권사 ${i + 1}`} className={s.sel} value={picks[i] ?? ''} onChange={e => setPicks(Object.assign([...picks], { [i]: e.target.value }))}>
                <option value="">선택 안 함</option>
                {brokers.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            ))}
          </div>
          <div className={s.scroll}>
            <table className={s.table}>
              <thead><tr><th>증권사</th><th className={s.r}>딜</th><th className={s.r}>공모금액</th><th className={s.r}>상단 이상</th><th className={s.r}>기관경쟁률</th><th className={s.r}>첫날</th><th className={s.r}>공모가 하회</th></tr></thead>
              <tbody>{cmp.map(b => (
                <tr key={b.broker} data-testid={`b-${b.broker}`} className={b.broker === DEFAULT_FOCUS ? d.focus : ''}>
                  <td><b>{b.broker}</b></td><td className={s.r}>{b.count}건</td><td className={s.r}>{eok(b.amount)}</td>
                  <td className={s.r}>{fmtPct(b.aboveBand, 0)}</td><td className={s.r}>{fmtComp(b.medianComp)}</td>
                  <td className={`${s.r} ${tone(b.avgFirstDay)}`}>{fmtSignedPct(b.avgFirstDay)}</td><td className={s.r}>{fmtPct(b.belowOffer, 0)}</td>
                </tr>))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <h2 className={d.h2}>딜 목록 <small>최근 상장 순</small></h2>
      {rows.length === 0 ? <p className={s.empty}>조건에 맞는 딜 없음</p> : (
        <div className={s.scroll} data-testid="deals">
          <table className={s.table}>
            <thead><tr>
              <th>회사</th><th>상장일</th><th>업종</th><th className={s.r}>공모금액</th><th className={s.r}>확정공모가</th><th>밸류에이션</th><th>밴드</th>
              <th className={s.r}>기관경쟁률</th><th className={s.r}>첫날</th><th className={s.r}>현재</th><th>대표주관</th>
            </tr></thead>
            <tbody>{rows.map(r => {
              const v = valuationText(r.offer.valuation, r.offer.finalPrice);
              const first = returnOf(r, r.prices.firstDayClose), cur = returnOf(r, r.prices.latest);
              const tr = trackLabel(r);
              return (
                <tr key={r.id}>
                  <td className={s.name}><Link href={`/company/${r.id}/`}><span data-testid="deal-name">{r.name}</span></Link> <MarketTag market={r.market} />{tr && <small className={d.tr}>{tr}</small>}</td>
                  <td>{r.dates.listing}</td>
                  <td className={d.ind} title={r.financials?.industry ?? r.profile?.mainProducts}>{r.financials?.industry ?? r.profile?.mainProducts ?? DASH}</td>
                  <td className={s.r}>{eok(r.offer.amountKrw)}</td>
                  <td className={s.r}>{fmtWon(r.offer.finalPrice)}</td>
                  <td title={v?.title}>{v ? <>{v.main}{v.sub && <small className={d.tr}>{v.sub}</small>}</> : DASH}</td>
                  <td>{bandPosition(r)?.replace('밴드 ', '') ?? DASH}</td>
                  <td className={s.r}>{fmtComp(r.results.institutionalCompetition)}</td>
                  <td className={`${s.r} ${tone(first)}`}>{fmtSignedPct(first)}</td>
                  <td className={`${s.r} ${tone(cur)}`}>{fmtSignedPct(cur)}</td>
                  <td>{leadBrokers(r).join('·') || DASH}</td>
                </tr>);
            })}</tbody>
          </table>
        </div>)}
      <p className={s.note}>할인율은 실제 적용 할인율(1 − 확정공모가 ÷ 주당 평가가액). 수익률은 확정공모가(수정 공모가) 대비. 업종은 예비심사 서류나 회사 개요에 있는 경우만 보입니다.</p>
    </main>
  );
}
