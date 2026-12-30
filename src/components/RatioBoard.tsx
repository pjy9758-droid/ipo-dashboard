'use client';
import { toggle } from '@/lib/pick';
import { PickAll } from './PickAll';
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
  const picked = all.filter(x => (!x.market || !MARKETS.includes(x.market as never) ? markets.length > 0 : markets.includes(x.market)) && (!sale || (x.old ?? 0) > 0));
  const byYear = [...years].reverse().map(y => ({ y, f: splitSum(picked.filter(x => x.listing.startsWith(y))).freshPct }));
  // 이름으로 찾을 때는 연도와 시장을 몰라도 나오게 모든 회사에서 찾는다
  const find = nameKey(q), rows = (find ? all.filter(x => nameKey(x.name).includes(find)) : picked.filter(x => x.listing.startsWith(year))).sort((a, b) => {
    const p = val(a, sort.key), q = val(b, sort.key); if (p == null || q == null) return p == null && q == null ? 0 : p == null ? 1 : -1;
    const c = typeof p === 'number' && typeof q === 'number' ? p - q : String(p).localeCompare(String(q), 'ko'); return (sort.dir === 'asc' ? c : -c) || b.amount - a.amount;
  });
  // 한 곳만 찾았을 때는 그 회사 숫자가 바로 아래 표에 있으니, 요약은 그해 상장한 회사들과 견준다
  const solo = find && rows.length === 1 ? rows[0] : null, soloYear = solo?.listing.slice(0, 4), peers = solo ? all.filter(x => x.listing.startsWith(soloYear!)) : [], whole = splitSum(peers);
  const t = splitSum(rows), none = <span className={s.none}>미확인</span>, dash = <span className={s.none}>–</span>;
  const by = (key: Key, label: string) => { const on = sort.key === key; return <button type="button" aria-label={label} className={`${k.sortBtn} ${on ? k.sortOn : ''}`} onClick={() => setSort(p => (p.key === key ? { key, dir: p.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }))}>{label}<span aria-hidden="true" className={k.arrow}>{on ? (sort.dir === 'desc' ? '▼' : '▲') : ''}</span></button>; };
  const aria = (key: Key) => (key === sort.key ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none');
  const th = (key: Key, label: string, left = false) => <th className={left ? s.l : undefined} aria-sort={aria(key)}>{by(key, label)}</th>;
  /** PC 표: 막대 하나가 상장주식 100%. 신주와 구주를 위에서 선으로 묶어 공모비율을 적는다. 선은 막대의 공모 부분과 길이가 같다 (사용자 결정, 2026-12-29) */
  const tied = (x: OfferSplit) => {
    const f = freshPct(x), R = x.ratio; if (f == null || R == null) return <span className={s.none}>공모비율 미확인</span>;
    const w = (v: number) => ({ width: `${+(v * 100).toFixed(3)}%` }), parts = ([['신주', f * R], ['구주', (1 - f) * R]] as const).filter(([, v]) => v > 0);
    return <div className={s.tied}>
      <span className={s.tie} aria-hidden="true"><b data-num="">공모 {pct(R)}</b><i data-tie="" style={w(R)} /></span>
      <span className={s.bar} role="img" aria-label={`상장주식 중 기존 주주 ${pct(1 - R)}, ${parts.map(([n, v]) => `${n} ${pct(v)}`).join(', ')}, 공모 ${pct(R)}`}><i className={s.rest} />{parts.map(([n, v]) => <i key={n} data-anim="w" data-part={n} style={w(v)} />)}</span>
      <span className={s.nums} aria-hidden="true"><em data-num="">기존 {pct(1 - R)}</em><span>{parts.map(([n, v]) => <em key={n} data-num="" data-part={n}>{n} {pct(v)}</em>)}</span></span>
    </div>;
  };
  /** 휴대폰 카드: 위 막대는 상장주식 중 공모, 아래 막대는 그 공모를 펼친 신주와 구주. 신주·구주 비율이 한 기준으로 한 번만 나온다 (사용자 결정, 2026-12-29) */
  const zoom = (x: OfferSplit) => {
    const f = freshPct(x); if (f == null) return <span className={s.none}>공모비율, 신주·구주 미확인</span>;
    const w = (v: number) => ({ width: `${+(v * 100).toFixed(3)}%` }), parts = ([['신주', f, x.fresh!], ['구주', 1 - f, x.old!]] as const).filter(([, v]) => v > 0);
    return <div className={s.zoom}>
      {x.ratio != null && <>
        <span className={s.bar} role="img" aria-label={`상장주식 중 기존 주주 ${pct(1 - x.ratio)}, 공모 ${pct(x.ratio)}`}><i className={s.rest} /><i data-anim="w" data-part="공모" style={w(x.ratio)} /></span>
        <span className={s.nums} aria-hidden="true"><em data-num="">기존 {pct(1 - x.ratio)}</em><em data-num="">공모 {pct(x.ratio)}</em></span>
      </>}
      <span className={s.bar} role="img" aria-label={`공모금액 중 ${parts.map(([n, v]) => `${n} ${pct(v)}`).join(', ')}`}>{parts.map(([n, v]) => <i key={n} data-anim="w" data-part={n} style={w(v)} />)}</span>
      <span className={s.nums} aria-hidden="true">{parts.map(([n, v, won]) => <em key={n} data-num="" data-part={n}>{n} {eok(won)}억 {pct(v)}</em>)}</span>
    </div>;
  };
  const mk = (x: OfferSplit) => x.market && <MarketTag market={x.market} />;
  return (
    <main className={l.wrap}>
      <header className={s.head}>
        <FitLine>{find ? `‘${q.trim()}’ 검색 ${rows.length}곳의 공모 구조` : `${year}년 상장 ${rows.length}곳의 공모 구조`}</FitLine>
        <p>상장일 기준, 증권신고서와 발행실적보고서, 단위 억원</p>
        <XlsxButton title="공모 구조" asOf={asOf} note={[...(find ? [['검색어', q.trim()] as [string, string]] : []), ['연도', find ? '전체' : `${year}년`], ['시장', markets.map(m => MARKET_LABEL[m as 'KOSPI']).join(', ') || '없음'], ['구분', sale ? '구주매출 있는 곳만' : '전체'], ['공모비율', '공모주식수 ÷ 상장 첫날 상장주식수'], ['첫날 유통', '상장 첫날 팔 수 있는 주식의 비율, 기관 확약을 뺀 값'], ['인수수수료율', '인수대가 ÷ 공모금액. 인수대가는 최종 투자설명서의 확정 공모가 기준(확정 전 금액만 적힌 곳은 그 요율에 확정 공모금액을 곱함). 상장주선인의 의무인수분까지 더해 매기는 계약이 많아 계약서의 요율보다 조금 높다'], ['신주모집비율·구주매출비율', '공모금액에서 차지하는 몫']]} sheets={() => ratioSheets({ year, rows, all })} />
      </header>
      <FilterBar>
        <FilterGroup label="회사" aria="회사명으로 찾기"><input type="search" aria-label="회사명 검색" className={l.search} placeholder="회사명 검색" value={q} onChange={e => setQ(e.target.value)} /></FilterGroup>
        <FilterGroup label="연도" aria="상장 연도 고르기"><select aria-label="상장 연도" className={l.sel} value={find ? '' : year} onChange={e => { setQ(''); setYear(e.target.value); }}>{find && <option value="">전체</option>}{years.map(y => <option key={y} value={y}>{y}년</option>)}</select></FilterGroup>
        <FilterGroup label="시장" aria="시장 고르기"><PickAll label="시장" all={MARKETS as readonly string[]} cur={find ? MARKETS : markets} onPick={v => { setQ(''); setMarkets(v); }} />{MARKETS.map(m => <button key={m} type="button" data-check="filter" aria-pressed={!!find || markets.includes(m)} onClick={() => { setQ(''); setMarkets(toggle<string>(MARKETS, find ? MARKETS : markets, m)); }}>{MARKET_LABEL[m]}</button>)}</FilterGroup>
        <FilterGroup label="구분" aria="구주매출로 고르기">{[['', '전체'], ['1', '구주매출 있는 곳만']].map(([v, n]) => <button key={n} type="button" aria-pressed={find ? v === '' : sale === v} onClick={() => { setQ(''); setSale(v); }}>{n}</button>)}</FilterGroup>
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
            <thead><tr>{th('name', '회사명', true)}{th('listing', '상장일', true)}{th('cap', '공모 시총')}{th('amount', '공모금액')}{th('fresh', '신주모집액')}{th('old', '구주매출액')}{th('ratio', '공모비율')}{th('freshPct', '신주모집비율')}{th('oldPct', '구주매출비율')}<th className={s.barTh}>상장주식 100%</th></tr></thead>
            <tbody>{rows.map(x => <tr key={x.id}><td className={s.l}><Link href={`/company/${x.id}/`}>{x.name}</Link>{mk(x)}<small className={s.deal}>{x.lead.length > 0 && <span>{x.lead.join(', ')}</span>}{x.track && <span>{x.track}</span>}</small></td><td className={s.l}>{fmtYMD(x.listing)}</td><td>{x.cap == null ? none : eok(x.cap, 0)}</td><td><b>{eok(x.amount)}</b></td>
              <td>{x.fresh == null ? none : x.fresh ? eok(x.fresh) : dash}</td><td>{x.old == null ? none : x.old ? eok(x.old) : dash}</td><td>{x.ratio == null ? none : pct(x.ratio)}</td><td>{x.fresh == null ? none : x.fresh ? pct(x.fresh / x.amount) : dash}</td><td>{x.old == null ? none : x.old ? <b>{pct(x.old / x.amount)}</b> : dash}</td><td className={s.barTd}>{tied(x)}</td></tr>)}</tbody>
          </table>
          <p className={s.cardLegend}>위 막대는 상장주식 전체, 아래 막대는 그중 공모한 몫</p>
          <ul className={s.cards}>{rows.map(x => <li key={x.id}><p><span className={s.who}><Link href={`/company/${x.id}/`}>{x.name}</Link>{mk(x)}</span><b>{eok(x.amount)}억</b></p><p><span>{fmtYMD(x.listing)}</span><span>{[x.cap != null && `시총 ${eok(x.cap, 0)}억`, x.ratio == null && x.fresh != null && '공모비율 미확인'].filter(Boolean).join(', ')}</span></p>{zoom(x)}</li>)}</ul>
        </>}
      </div>
      <p className={s.note} data-testid="ratio-note">공모비율 = 공모주식수 ÷ 상장 첫날 상장주식수. 공모 시총 = 공모가 × 상장 첫날 상장주식수. <span className={s.onPc}>회사별 막대는 전체가 상장주식 100%이고, 신주와 구주를 더하면 공모비율입니다.</span><span className={s.onPhone}>회사별 그래프에서 위 막대는 전체가 상장주식 100%, 아래 막대는 전체가 공모금액 100%입니다.</span> 기존 주주는 공모하지 않은 나머지 주식이며 상장주선인이 의무로 인수한 주식도 들어 있습니다. <span className={s.onPc}>신주모집비율과 구주매출비율은 공모금액에서 차지하는 몫이라 더하면 100%입니다. </span>일반 상장과 이전상장, 스팩·리츠 제외.{t.unknown > 0 && ` 신주와 구주를 확인하지 못한 ${t.unknown}곳은 신주·구주 비율에서 뺐습니다.`}{t.noRatio > 0 && ` 공모비율은 상장주식수를 확인한 ${rows.length - t.noRatio}곳만 적었습니다.`}</p>
    </main>
  );
}
