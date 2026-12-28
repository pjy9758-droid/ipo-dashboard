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
const nameKey = (x: string) => x.replace(/\s/g, '').toLowerCase();
type Key = 'name' | 'listing' | 'cap' | 'amount' | 'ratio' | 'fresh' | 'freshPct' | 'old' | 'oldPct';
const freshPct = (x: OfferSplit) => (x.fresh == null ? null : x.fresh / x.amount);
const val = (x: OfferSplit, key: Key) => (key === 'freshPct' ? freshPct(x) : key === 'oldPct' ? (x.old == null ? null : x.old / x.amount) : x[key]);

/** 연도별 회사 공모비율: 공모금액을 신주모집과 구주매출로 나누고, 공모비율을 함께 보인다 */
export function RatioBoard({ rows: all, today, asOf }: { rows: OfferSplit[]; today: string; asOf: string }) {
  const years = useMemo(() => [...new Set(all.map(x => x.listing.slice(0, 4)))].sort().reverse(), [all]), y0 = String(openYear(today));
  const [year, setYear] = useUrlState('year', years.includes(y0) ? y0 : years[0] ?? y0), [markets, setMarkets] = useUrlState<string[]>('market', [...MARKETS]), [sale, setSale] = useUrlState('sale', ''), [q, setQ] = useUrlState('q', '');
  const [sort, setSort] = useUrlState<{ key: Key; dir: 'asc' | 'desc' }>('sort', { key: 'amount', dir: 'desc' }, { ...sortParam(), keep: true });
  const picked = all.filter(x => (!x.market || !MARKETS.includes(x.market as never) || markets.includes(x.market)) && (!sale || (x.old ?? 0) > 0));
  const byYear = [...years].reverse().map(y => ({ y, f: splitSum(picked.filter(x => x.listing.startsWith(y))).freshPct }));
  // 이름으로 찾을 때는 연도와 시장을 몰라도 나오게 모든 회사에서 찾는다
  const find = nameKey(q), rows = (find ? all.filter(x => nameKey(x.name).includes(find)) : picked.filter(x => x.listing.startsWith(year))).sort((a, b) => {
    const p = val(a, sort.key), q = val(b, sort.key); if (p == null || q == null) return p == null && q == null ? 0 : p == null ? 1 : -1;
    const c = typeof p === 'number' && typeof q === 'number' ? p - q : String(p).localeCompare(String(q), 'ko'); return (sort.dir === 'asc' ? c : -c) || b.amount - a.amount;
  });
  // 한 곳만 찾았을 때는 그 회사 숫자가 바로 아래 표에 있으니, 요약은 그해 상장한 회사들과 견준다
  const solo = find && rows.length === 1 ? rows[0] : null, soloYear = solo?.listing.slice(0, 4), peers = solo ? all.filter(x => x.listing.startsWith(soloYear!)) : [], whole = splitSum(peers);
  const t = splitSum(rows), none = <span className={s.none}>미확인</span>, dash = <span className={s.none}>–</span>;
  const th = (key: Key, label: string, left = false, unit = false) => { const on = sort.key === key; return <th className={left ? s.l : undefined} aria-sort={on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}><button type="button" aria-label={label} className={`${k.sortBtn} ${on ? k.sortOn : ''}`} onClick={() => setSort(p => (p.key === key ? { key, dir: p.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }))}>{label}{unit && <small> 억원</small>}<span aria-hidden="true" className={k.arrow}>{on ? (sort.dir === 'desc' ? '▼' : '▲') : ''}</span></button></th>; };
  /** 막대 전체가 상장주식 100%: 기존 주주, 신주, 구주. 칸이 좁아 숫자가 안 들어가면 바로 왼쪽 회색 안에 적는다 (어느 쪽을 보일지는 막대 너비에 따라 CSS가 정한다) */
  const bar = (x: OfferSplit) => {
    const f = freshPct(x); if (f == null || x.ratio == null) return none;
    const parts = ([['신주', x.ratio * f], ['구주', x.ratio * (1 - f)]] as const).filter(([, v]) => v > 0), fit = (v: number) => (v >= .19 ? 1 : v >= .145 ? 2 : v >= .12 ? 3 : v >= .08 ? 4 : 5), one = (v: number) => (v * 100).toFixed(1);
    return <span className={s.mix}><span className={s.bar} data-tight={x.ratio > .45 ? '' : undefined} role="img" aria-label={`상장주식 중 기존 주주 ${pct(1 - x.ratio)}, ${parts.map(([n, v]) => `${n} ${pct(v)}`).join(', ')}`}>
      <i className={s.rest}><b><small>기존 </small>{one(1 - x.ratio)}<u>%</u></b><span>{parts.map(([n, v]) => <em key={n} data-out="" data-fit={fit(v)} data-part={n}><small>{n} </small>{one(v)}</em>)}</span></i>
      {parts.map(([n, v]) => <i key={n} data-anim="w" data-part={n} style={{ width: `${+(v * 100).toFixed(3)}%` }}><em data-in="" data-fit={fit(v)}>{one(v)}</em></i>)}
    </span></span>;
  };
  const legend = <span className={s.legend}><i data-part="기존">기존 주주</i><i data-part="신주">신주</i><i data-part="구주">구주</i></span>;
  const mk = (x: OfferSplit) => x.market && <MarketTag market={x.market} />;
  return (
    <main className={l.wrap}>
      <header className={s.head}>
        <FitLine>{find ? `‘${q.trim()}’ 검색 ${rows.length}곳의 공모 구조` : `${year}년 상장 ${rows.length}곳의 공모 구조`}</FitLine>
        <p>상장일 기준, 증권신고서와 발행실적보고서, 단위 억원</p>
        <XlsxButton title="공모 구조" asOf={asOf} note={[...(find ? [['검색어', q.trim()] as [string, string]] : []), ['연도', find ? '전체' : `${year}년`], ['시장', markets.map(m => MARKET_LABEL[m as 'KOSPI']).join(', ')], ['구분', sale ? '구주매출 있는 곳만' : '전체'], ['공모비율', '공모주식수 ÷ 상장 첫날 상장주식수'], ['신주모집비율·구주매출비율', '공모금액에서 차지하는 몫']]} sheets={() => ratioSheets({ year, rows, all })} />
      </header>
      <FilterBar>
        <FilterGroup label="회사" aria="회사명으로 찾기"><input type="search" aria-label="회사명 검색" className={l.search} placeholder="회사명 검색" value={q} onChange={e => setQ(e.target.value)} /></FilterGroup>
        <FilterGroup label="연도" aria="상장 연도 고르기"><select aria-label="상장 연도" className={l.sel} value={year} onChange={e => { setQ(''); setYear(e.target.value); }}>{years.map(y => <option key={y} value={y}>{y}년</option>)}</select></FilterGroup>
        <FilterGroup label="시장" aria="시장 고르기">{MARKETS.map(m => <button key={m} type="button" data-check="filter" aria-pressed={markets.includes(m)} onClick={() => setMarkets(pickFrom([...MARKETS], markets, m))}>{MARKET_LABEL[m]}</button>)}</FilterGroup>
        <FilterGroup label="구분" aria="구주매출로 고르기">{[['', '전체'], ['1', '구주매출 있는 곳만']].map(([v, n]) => <button key={n} type="button" aria-pressed={sale === v} onClick={() => setSale(v)}>{n}</button>)}</FilterGroup>
      </FilterBar>
      <div data-box="" data-testid="ratio-sum">
        <div className={s.four}><Roll>
          <div><span>공모금액</span><b>{eok(t.amount, 0)}억</b><small>{solo ? `${soloYear}년 ${peers.length}곳 중 ${peers.filter(x => x.amount > solo.amount).length + 1}번째` : `${rows.length}곳`}</small></div>
          <div><span>신주모집</span><b>{t.freshPct == null ? '–' : pct(t.freshPct)}</b><small>{solo ? whole.freshPct != null && `${soloYear}년 전체 ${pct(whole.freshPct)}` : `${eok(t.fresh, 0)}억, ${t.issuers}곳`}</small></div>
          <div><span>구주매출</span><b>{t.freshPct == null ? '–' : pct(1 - t.freshPct)}</b><small>{solo ? whole.freshPct != null && `${soloYear}년 전체 ${pct(1 - whole.freshPct)}` : `${eok(t.old, 0)}억, ${t.sellers}곳`}</small></div>
          <div><span>{solo ? '공모비율' : '공모비율 중간값'}</span><b>{t.median == null ? '–' : pct(t.median)}</b><small>{solo ? whole.median != null && `${soloYear}년 중간값 ${pct(whole.median)}` : '상장주식수 대비'}</small></div>
        </Roll></div>
        {!find && <div className={s.years} data-testid="ratio-years">
          <p><b>연도별 신주모집과 구주매출 비율</b><span>신주모집</span><span>구주매출</span></p>
          <div>{byYear.map(({ y, f }) => <button key={y} type="button" data-cursor="이 연도 보기" aria-current={!find && y === year ? 'true' : undefined} aria-label={`${y}년 ${f == null ? '공모 없음' : `신주모집 ${pct(f)}, 구주매출 ${pct(1 - f)}`}, 이 연도 보기`} onClick={() => { setQ(''); setYear(y); }}>
            <small>{f == null ? '–' : <><span data-full="">{pct(1 - f)}</span><span data-round="">{Math.round((1 - f) * 100)}<i>%</i></span></>}</small><span aria-hidden="true">{f != null && <><i data-anim="h" style={{ height: `${(1 - f) * 100}%` }} /><b hidden={f < .3}><span data-full="">{pct(f)}</span><span data-round="">{100 - Math.round((1 - f) * 100)}<i>%</i></span></b></>}</span><em><i>{y.slice(0, 2)}</i>{y.slice(2)}</em></button>)}</div>
        </div>}
      </div>
      <div data-box="">
        {rows.length === 0 ? <p className={k.none}>{find ? `‘${q.trim()}’ 검색 결과가 없습니다. 2016년 이후 일반·이전 상장한 회사만 나옵니다.` : '고른 조건에 맞는 회사가 없습니다.'}</p> : <>
          <table className={s.table} data-testid="ratio-table">
            <thead><tr>{th('name', '회사명', true)}{th('listing', '상장일', true)}{th('cap', '공모 시총')}{th('amount', '공모금액', false, true)}{th('ratio', '공모비율')}{th('fresh', '신주모집액')}{th('old', '구주매출액')}{th('freshPct', '신주모집비율')}{th('oldPct', '구주매출비율')}<th className={s.barTh}><span className={s.barHead}><span>상장주식 100%</span>{legend}</span></th></tr></thead>
            <tbody>{rows.map(x => <tr key={x.id}><td className={s.l}><Link href={`/company/${x.id}/`}>{x.name}</Link>{mk(x)}</td><td className={s.l}>{fmtYMD(x.listing)}</td><td>{x.cap == null ? none : eok(x.cap, 0)}</td><td><b>{eok(x.amount)}</b></td><td>{x.ratio == null ? none : pct(x.ratio)}</td>
              <td>{x.fresh == null ? none : x.fresh ? eok(x.fresh) : dash}</td><td>{x.old == null ? none : x.old ? eok(x.old) : dash}</td><td>{x.fresh == null ? none : x.fresh ? pct(x.fresh / x.amount) : dash}</td><td>{x.old == null ? none : x.old ? <b>{pct(x.old / x.amount)}</b> : dash}</td><td className={s.barTd}>{bar(x)}</td></tr>)}</tbody>
          </table>
          <p className={s.cardLegend}><span>막대는 상장주식 100%</span>{legend}</p>
          <ul className={s.cards}>{rows.map(x => <li key={x.id}><p><span className={s.who}><Link href={`/company/${x.id}/`}>{x.name}</Link>{mk(x)}</span><b>{eok(x.amount)}억</b></p><p><span>{fmtYMD(x.listing)}</span><span>{x.cap != null && `시총 ${eok(x.cap, 0)}억, `}공모비율 {x.ratio == null ? '미확인' : pct(x.ratio)}</span></p>{bar(x)}
            <p>{x.fresh == null ? <span>신주·구주 미확인</span> : <><span>{x.fresh ? `신주 ${eok(x.fresh)}억, ${pct(x.fresh / x.amount)}` : '신주모집 없음'}</span><span>{x.old ? `구주 ${eok(x.old)}억, ${pct(x.old / x.amount)}` : '구주매출 없음'}</span></>}</p></li>)}</ul>
        </>}
      </div>
      <p className={s.note} data-testid="ratio-note">공모비율 = 공모주식수 ÷ 상장 첫날 상장주식수. 공모 시총 = 공모가 × 상장 첫날 상장주식수. 회사별 막대는 전체가 상장주식 100%이고, 신주와 구주를 더하면 공모비율입니다. 기존 주주는 공모하지 않은 나머지 주식이며 상장주선인이 의무로 인수한 주식도 들어 있습니다. 신주모집비율과 구주매출비율은 공모금액에서 차지하는 몫이라 더하면 100%입니다. 일반 상장과 이전상장, 스팩·리츠 제외.{t.unknown > 0 && ` 신주와 구주를 확인하지 못한 ${t.unknown}곳은 신주·구주 비율에서 뺐습니다.`}{t.noRatio > 0 && ` 공모비율은 상장주식수를 확인한 ${rows.length - t.noRatio}곳만 적었습니다.`}</p>
    </main>
  );
}
