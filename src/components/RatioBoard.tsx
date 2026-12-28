'use client';
import { pickFrom } from '@/lib/pick';
import { useMemo } from 'react';
import Link from 'next/link';
import { openYear } from '@/lib/dates';
import { MARKET_LABEL, fmtYMD } from '@/lib/format';
import { splitSum, type OfferSplit } from '@/lib/offer-split';
import { ratioSheets } from '@/lib/work-sheets';
import { sortParam, useUrlState } from '@/lib/url-state';
import { FilterBar, FilterGroup } from './FilterGroup';
import { FitLine } from './FitLine';
import { MarketTag } from './MarketTag';
import { Roll } from './RollNumber';
import { XlsxButton } from './XlsxButton';
import l from './listings.module.css';
import k from './risks.module.css';
import s from './ratio.module.css';

const MARKETS = ['KOSPI', 'KOSDAQ'] as const;
const eok = (x: number, d = 1) => (x / 1e8).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d }), pct = (x: number) => `${(x * 100).toFixed(1)}%`;
type Key = 'name' | 'listing' | 'amount' | 'ratio' | 'fresh' | 'freshPct' | 'old' | 'oldPct';
const freshPct = (x: OfferSplit) => (x.fresh == null ? null : x.fresh / x.amount);
const val = (x: OfferSplit, key: Key) => (key === 'freshPct' ? freshPct(x) : key === 'oldPct' ? (x.old == null ? null : x.old / x.amount) : x[key]);

/** 연도별 회사 공모비율: 공모금액을 신주모집과 구주매출로 나누고, 공모비율을 함께 보인다 */
export function RatioBoard({ rows: all, today, asOf }: { rows: OfferSplit[]; today: string; asOf: string }) {
  const years = useMemo(() => [...new Set(all.map(x => x.listing.slice(0, 4)))].sort().reverse(), [all]), y0 = String(openYear(today));
  const [year, setYear] = useUrlState('year', years.includes(y0) ? y0 : years[0] ?? y0), [markets, setMarkets] = useUrlState<string[]>('market', [...MARKETS]), [sale, setSale] = useUrlState('sale', '');
  const [sort, setSort] = useUrlState<{ key: Key; dir: 'asc' | 'desc' }>('sort', { key: 'amount', dir: 'desc' }, { ...sortParam(), keep: true });
  const rows = all.filter(x => x.listing.startsWith(year) && (!x.market || !MARKETS.includes(x.market as never) || markets.includes(x.market)) && (!sale || (x.old ?? 0) > 0)).sort((a, b) => {
    const p = val(a, sort.key), q = val(b, sort.key); if (p == null || q == null) return p == null && q == null ? 0 : p == null ? 1 : -1;
    const c = typeof p === 'number' && typeof q === 'number' ? p - q : String(p).localeCompare(String(q), 'ko'); return (sort.dir === 'asc' ? c : -c) || b.amount - a.amount;
  });
  const t = splitSum(rows), none = <span className={s.none}>미확인</span>, dash = <span className={s.none}>–</span>;
  const th = (key: Key, label: string, left = false, unit = false) => { const on = sort.key === key; return <th className={left ? s.l : undefined} aria-sort={on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}><button type="button" aria-label={label} className={`${k.sortBtn} ${on ? k.sortOn : ''}`} onClick={() => setSort(p => (p.key === key ? { key, dir: p.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }))}>{label}{unit && <small> 억원</small>}<span aria-hidden="true" className={k.arrow}>{on ? (sort.dir === 'desc' ? '▼' : '▲') : ''}</span></button></th>; };
  const bar = (f: number | null) => <span className={s.bar} aria-hidden="true">{f != null && <><i data-anim="w" style={{ width: `${f * 100}%` }} /><i data-anim="w" style={{ width: `${(1 - f) * 100}%` }} /></>}</span>;
  const mk = (x: OfferSplit) => x.market && <MarketTag market={x.market} />;
  return (
    <main className={l.wrap}>
      <header className={s.head}>
        <FitLine>{`${year}년 공모비율 ${rows.length}곳`}</FitLine>
        <p>상장일 기준, 증권신고서와 발행실적보고서, 단위 억원</p>
        <XlsxButton title="공모비율" asOf={asOf} note={[['연도', `${year}년`], ['시장', markets.map(m => MARKET_LABEL[m as 'KOSPI']).join(', ')], ['구분', sale ? '구주매출 있는 곳만' : '전체'], ['공모비율', '공모주식수 ÷ 상장 첫날 상장주식수'], ['신주모집비율·구주매출비율', '공모금액에서 차지하는 몫']]} sheets={() => ratioSheets({ year, rows, all })} />
      </header>
      <FilterBar>
        <FilterGroup label="연도" aria="상장 연도 고르기"><select aria-label="상장 연도" className={l.sel} value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y} value={y}>{y}년</option>)}</select></FilterGroup>
        <FilterGroup label="시장" aria="시장 고르기">{MARKETS.map(m => <button key={m} type="button" data-check="filter" aria-pressed={markets.includes(m)} onClick={() => setMarkets(pickFrom([...MARKETS], markets, m))}>{MARKET_LABEL[m]}</button>)}</FilterGroup>
        <FilterGroup label="구분" aria="구주매출로 고르기">{[['', '전체'], ['1', '구주매출 있는 곳만']].map(([v, n]) => <button key={n} type="button" aria-pressed={sale === v} onClick={() => setSale(v)}>{n}</button>)}</FilterGroup>
      </FilterBar>
      <div data-box="" data-testid="ratio-sum">
        <div className={s.four}><Roll>
          <div><span>공모금액</span><b>{eok(t.amount, 0)}억</b><small>{rows.length}곳</small></div>
          <div><span>신주모집</span><b>{t.freshPct == null ? '–' : pct(t.freshPct)}</b><small>{eok(t.fresh, 0)}억, {t.issuers}곳</small></div>
          <div><span>구주매출</span><b>{t.freshPct == null ? '–' : pct(1 - t.freshPct)}</b><small>{eok(t.old, 0)}억, {t.sellers}곳</small></div>
          <div><span>공모비율 중간값</span><b>{t.median == null ? '–' : pct(t.median)}</b><small>상장주식수 대비</small></div>
        </Roll></div>
        <div className={s.long} data-testid="ratio-bar">{bar(t.freshPct)}<p><span>신주모집</span><span>구주매출</span></p></div>
      </div>
      <div data-box="">
        {rows.length === 0 ? <p className={k.none}>고른 조건에 맞는 회사가 없습니다.</p> : <>
          <table className={s.table} data-testid="ratio-table">
            <thead><tr>{th('name', '회사명', true)}{th('listing', '상장일', true)}{th('amount', '공모금액', false, true)}{th('ratio', '공모비율')}{th('fresh', '신주모집액')}{th('freshPct', '신주모집비율')}{th('old', '구주매출액')}{th('oldPct', '구주매출비율')}<th className={s.barTh}>신주와 구주</th></tr></thead>
            <tbody>{rows.map(x => <tr key={x.id}><td className={s.l}><Link href={`/company/${x.id}/`}>{x.name}</Link>{mk(x)}</td><td className={s.l}>{fmtYMD(x.listing)}</td><td><b>{eok(x.amount)}</b></td><td>{x.ratio == null ? none : pct(x.ratio)}</td>
              <td>{x.fresh == null ? none : x.fresh ? eok(x.fresh) : dash}</td><td>{x.fresh == null ? none : x.fresh ? pct(x.fresh / x.amount) : dash}</td><td>{x.old == null ? none : x.old ? eok(x.old) : dash}</td><td>{x.old == null ? none : x.old ? <b className={s.red}>{pct(x.old / x.amount)}</b> : dash}</td><td className={s.barTd}>{bar(freshPct(x))}</td></tr>)}</tbody>
          </table>
          <ul className={s.cards}>{rows.map(x => <li key={x.id}><p><span className={s.who}><Link href={`/company/${x.id}/`}>{x.name}</Link>{mk(x)}</span><b>{eok(x.amount)}억</b></p><p><span>{fmtYMD(x.listing)}</span><span>공모비율 {x.ratio == null ? '미확인' : pct(x.ratio)}</span></p>{bar(freshPct(x))}
            <p>{x.fresh == null ? <span>신주·구주 미확인</span> : <><span>신주 {eok(x.fresh)}억, {pct(x.fresh / x.amount)}</span><span>{x.old ? `구주 ${eok(x.old)}억, ${pct(x.old / x.amount)}` : '구주매출 없음'}</span></>}</p></li>)}</ul>
        </>}
      </div>
      <p className={s.note} data-testid="ratio-note">공모비율 = 공모주식수 ÷ 상장 첫날 상장주식수. 신주모집비율과 구주매출비율은 공모금액에서 차지하는 몫이라 더하면 100%입니다. 일반 상장과 이전상장, 스팩·리츠 제외.{t.unknown > 0 && ` 신주와 구주를 확인하지 못한 ${t.unknown}곳은 신주·구주 비율에서 뺐습니다.`}{t.noRatio > 0 && ` 공모비율은 상장주식수를 확인한 ${rows.length - t.noRatio}곳만 적었습니다.`}</p>
    </main>
  );
}
