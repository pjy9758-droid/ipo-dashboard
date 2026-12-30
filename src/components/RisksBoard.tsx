'use client';
import { useEffect, useMemo, useState } from 'react';
import { MarketTag } from './MarketTag';
import { josa, trackLabel, fmtYMD } from '@/lib/format';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { riskBenchmark, riskCategory, themeTitles, type RiskEntry } from '@/lib/risks';
import { THEME_GROUPS } from '@/lib/themes';
import { useUrlState } from '@/lib/url-state';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';
import { riskSheets } from '@/lib/work-sheets';
import { FilterBar, FilterGroup } from './FilterGroup';
import { SlideLine } from './SlideLine';
import s from './listings.module.css';
import k from './risks.module.css';
import { Roll } from './RollNumber';

const FIRST_YEAR = 2016, SINCE = `${FIRST_YEAR}-01-01`;   // 예시는 신고서를 모은 2016년 상장사부터

/** 투자위험요소 벤치마크: 같은 테마 회사들이 신고서에 쓴 위험을 유형별로, 고른 회사에 빠진 흔한 위험 */
export function RisksBoard({ records, risks, themes, asOf }: { records: IpoRecord[]; risks: Record<string, RiskEntry>; themes: Record<string, { t: string[] }>; asOf: string }) {
  const [q, setQ] = useUrlState('theme', '');
  const [likeName, setLikeName] = useUrlState('co', '');   // 기준 회사 칸에 쓴 이름
  const [shown, setShown] = useState(10);
  const [all, setAll] = useUrlState('all', false);   // 테마 없이 전체 회사 표
  const withRisks = useMemo(() => records.filter(r => risks[r.id] && !('none' in risks[r.id])), [records, risks]);
  const anchor = withRisks.find(r => r.name === likeName.trim());
  const anchorTerms = anchor ? [...(themes[anchor.id]?.t ?? []), ...(anchor.financials?.industry ? [anchor.financials.industry] : [])] : [];
  const pickAnchor = (name: string) => {
    setLikeName(name);
    const r = withRisks.find(x => x.name === name.trim());
    if (r) { setQ(themes[r.id]?.t[0] ?? r.financials?.industry ?? ''); setShown(10); }   // 기준 회사의 테마로 비교 대상을 맞춘다
  };
  const useTheme = q.trim();
  // 테마 이름이나 업종(KIND 업종명)의 한 부분으로 찾는다
  const pool = useMemo(() => useTheme ? withRisks.filter(r => (themes[r.id]?.t ?? []).some(t => t.includes(useTheme)) || (r.financials?.industry ?? '').includes(useTheme)) : withRisks, [withRisks, themes, useTheme]);
  const newest = useMemo(() => [...pool].sort((a, b) => (b.dates.listing ?? '').localeCompare(a.dates.listing ?? '', 'ko')), [pool]);
  const industries = useMemo(() => [...new Set(withRisks.map(r => r.financials?.industry).filter((x): x is string => !!x))].sort(), [withRisks]);
  const bench = useMemo(() => riskBenchmark(pool, risks, SINCE), [pool, risks]);
  const peers = useMemo(() => (anchor ? pool.filter(r => r.id !== anchor.id) : pool), [pool, anchor]);   // 기준 회사는 비교 대상에서 뺀다
  const peerBench = useMemo(() => riskBenchmark(peers, risks, SINCE), [peers, risks]);
  const mismatch = anchor && useTheme && !anchorTerms.some(t => t.includes(useTheme));
  const titles = useMemo(() => useTheme ? themeTitles(pool, risks) : [], [useTheme, pool, risks]);
  const anchorCats = useMemo(() => {
    const h = anchor && risks[anchor.id];
    return h && !('none' in h) ? new Set([...h.b, ...h.c].map(riskCategory)) : null;
  }, [anchor, risks]);
  const gap = anchorCats ? peerBench.rows.filter(x => x.share >= 0.3 && x.category !== '그 밖의 위험' && !anchorCats.has(x.category)) : [];
  // 기준 회사만 쓴 위험: 비교 회사 10% 미만이 쓴 유형의 제목 (분류 안 된 제목 포함)
  const own = useMemo(() => {
    const h = anchor && risks[anchor.id];
    if (!h || 'none' in h) return [];
    const share = new Map(peerBench.rows.map(x => [x.category, x.share]));
    return [...h.b, ...h.c].filter(t => { const c = riskCategory(t); return c === '그 밖의 위험' || (share.get(c) ?? 0) < 0.1; });
  }, [anchor, risks, peerBench]);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const started = !!(useTheme || anchor || all);
  // 첫 화면 버튼: 위험요소를 읽은 회사가 많은 테마
  const topThemes = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of withRisks) for (const t of themes[r.id]?.t ?? []) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).slice(0, 12);
  }, [withRisks, themes]);
  const recent = useMemo(() => [...withRisks].sort((a, b) => (b.dates.registrationFiled ?? b.dates.listing ?? '').localeCompare(a.dates.registrationFiled ?? a.dates.listing ?? '', 'ko')).slice(0, 10), [withRisks]);
  const allBench = useMemo(() => riskBenchmark(withRisks, risks), [withRisks, risks]);
  const chartRows = allBench.rows.filter(x => x.category !== '그 밖의 위험').slice(0, 12);
  const tableRows = bench.rows.filter(x => x.category !== '그 밖의 위험');   // 분류 못 한 제목 묶음은 뜻이 없어 뺀다

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>투자위험 비교</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`최초 증권신고서의 사업위험·회사위험 제목을 유형으로 묶음, 기타위험(공통 문구)은 뺌, ${fmtYMD(asOf)} 수집`}</FitLine>
        <XlsxButton title="투자위험 비교" asOf={asOf} note={[['기준 회사', anchor?.name ?? '없음'], ['테마·업종', useTheme || '전체']]}
          sheets={() => riskSheets({ rows: tableRows, titles, pool: newest, risks, anchor: anchor?.name, gap, own })} />
      </header>

      <FilterBar reset="처음 화면으로">
        <FilterGroup label="기준 회사" aria="기준 회사 고르기">
          <input type="search" aria-label="기준 회사" className={`${s.sel} ${k.q}`} list="risk-co" value={likeName} placeholder="회사 이름" onChange={e => pickAnchor(e.target.value)} />
          <datalist id="risk-co">
            {[...withRisks].sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(r => <option key={r.id} value={r.name} />)}
          </datalist>
        </FilterGroup>
        <FilterGroup label="테마·업종" aria="테마나 업종으로 찾기">
          <input type="search" aria-label="테마·업종 검색" className={`${s.sel} ${k.q}`} list="risk-q" value={q} placeholder="예: 로봇, 2차전지, 의약품" onChange={e => { setQ(e.target.value); setShown(10); }} />
          <datalist id="risk-q">
            {[...new Set([...THEME_GROUPS.flatMap(g => g.themes.map(t => t.name)), ...industries])].sort((a, b) => a.localeCompare(b, 'ko')).map(x => <option key={x} value={x} />)}
          </datalist>
        </FilterGroup>
      </FilterBar>
      {anchor && anchorTerms.length > 0 && (
        <p className={k.terms}>{anchor.name}의 테마·업종으로 비교: {anchorTerms.map(t => <button key={t} type="button" aria-pressed={t === useTheme} onClick={() => { setQ(t); setShown(10); }}>{t}</button>)}<SlideLine pick /></p>
      )}
      {mismatch && <p className={k.warn} data-testid="risk-mismatch">{josa(anchor!.name, '은/는')} {useTheme} 회사가 아닙니다. 위 테마·업종을 누르면 같은 업종끼리 비교합니다.</p>}
      {!started && (
        <section data-boxrow="" className={k.start} data-testid="risk-start">
          <div data-box="">
            <h2>우리 회사 신고서 점검</h2>
            <p>위 기준 회사 칸에 회사 이름을 넣으면, 같은 테마 회사들이 흔히 쓴 위험 중 그 회사 신고서에 빠진 것과 그 회사만 쓴 위험을 보여 줍니다.</p>
            <p className={k.recentLabel}>최근 신고서를 낸 회사</p>
            <div className={k.themeBtns}>{recent.map(r => <button key={r.id} type="button" onClick={() => pickAnchor(r.name)}>{r.name}</button>)}</div>
          </div>
          <div data-box="">
            <h2>테마별 위험 사례 보기</h2>
            <p>테마를 고르면 그 테마 회사들의 위험 제목과 요약, 많이 쓴 위험 유형을 보여 줍니다.</p>
            <div className={k.themeBtns}>{topThemes.map(([t, n]) => <button key={t} type="button" onClick={() => { setQ(t); setShown(10); }}>{t} <small>{n}곳</small></button>)}</div>
            <button type="button" className={k.allBtn} onClick={() => setAll(true)}>전체 회사로 보기</button>
          </div>
        </section>
      )}
      {!started && chartRows.length > 0 && (
        <section data-box="" className={k.chart} data-testid="risk-chart">
          <h2 className={k.h2}>많이 쓴 위험 유형 <small>신고서를 읽은 {allBench.companies.toLocaleString()}곳 중 그 유형 제목을 하나라도 쓴 회사 비율</small></h2>
          <ol>{chartRows.map(x => (
            <li key={x.category} data-testid="risk-bar">
              <span>{x.category}</span>
              <i><b data-anim="w" style={{ width: `${Math.round(x.share * 100)}%` }} /></i>
              <em>{Math.round(x.share * 100)}%</em>
              <small>{x.count.toLocaleString()}곳</small>
            </li>
          ))}</ol>
        </section>
      )}

      {anchor && (
        <section data-box="" className={k.gap} data-testid="risk-gap">
          <h2>{anchor.name} 신고서에 없는 흔한 위험 <small>{josa(anchor.name, '을/를')} 뺀 {useTheme ? `${useTheme} ` : ''}회사 {peerBench.companies}곳 중 30% 이상이 쓴 유형</small></h2>
          {gap.length === 0 ? <p className={k.none}>빠진 흔한 유형이 없습니다.</p> : (
            <ul>{gap.map(x => <li key={x.category}><b>{x.category}</b> <span>{pct(x.share)}가 씀 ({peerBench.companies}곳 중 {x.count}곳)</span>
              {x.examples.slice(0, 2).map(e => <em key={e.id}>예: {e.title} (<Link href={`/company/${e.id}/`}>{e.name}</Link>)</em>)}</li>)}</ul>
          )}
        </section>
      )}
      {anchor && own.length > 0 && (
        <section data-box="" className={k.gap} data-testid="risk-own">
          <h2>{anchor.name}만 쓴 위험 <small>비교 회사 10% 미만이 쓴 유형, 회사 고유 위험인지 확인용</small></h2>
          <ul>{own.map(t => <li key={t}><b>{t}</b> <small className={k.cat}>{riskCategory(t)}</small></li>)}</ul>
        </section>
      )}

      {!started ? null : bench.companies === 0 ? <p className={k.none}>위험요소를 읽은 회사가 없습니다. 수집이 끝나면 채워집니다.</p> : (
        <div data-box="" data-testid="risk-types">
          <h2 className={k.h2}>{useTheme ? `${useTheme} 회사들이 많이 쓴 위험 유형` : '많이 쓴 위험 유형'} <small><Roll>{bench.companies.toLocaleString()}곳의 신고서 기준</Roll></small></h2>
          <div className={s.scroll}>
          <table className={`${s.table} ${k.t}`}>
            <thead><tr><th>위험 유형</th><th className={s.r}>쓴 회사</th><th>비율</th><th className={k.exH}>예시 제목 <small className={k.thNote}>{FIRST_YEAR}년 이후 상장</small></th></tr></thead>
            <tbody><Roll>{tableRows.map(x => (
              <tr key={x.category} data-testid={`rk-${x.category}`}>
                <td><b>{x.category}</b></td>
                <td className={s.r}>{x.count}곳</td>
                <td><span className={k.bar}><i data-anim="w" style={{ width: pct(x.share) }} /></span> {pct(x.share)}</td>
                <td className={k.ex}>{x.examples.length ? <Examples list={x.examples} /> : <i className={k.noEx}>{FIRST_YEAR}년 이후 상장사 예시 없음</i>}</td>
              </tr>))}
            </Roll></tbody>
          </table>
        </div></div>
      )}

      {useTheme && (
        <section data-box="" data-testid="theme-titles">
          <h2 className={k.h2}>{useTheme} 회사들이 많이 쓴 제목 <small>같은 뜻의 제목을 묶어 2곳 이상이 쓴 것만</small></h2>
          {titles.length === 0 ? <p className={k.none}>2곳 이상이 같이 쓴 제목이 없습니다.</p> : (
            <div className={s.scroll}>
              <table className={`${s.table} ${k.t}`}>
                <thead><tr><th>제목</th><th className={s.r}>쓴 회사</th><th className={k.cosH}>회사</th></tr></thead>
                <tbody>{titles.map(x => (
                  <tr key={x.title} data-testid="tt-row">
                    <td className={k.ttl}><b>{x.title}</b><span>{x.category}</span></td>
                    <td className={s.r}>{x.count}곳</td>
                    <td className={k.cos}>{x.companies.map(c => <Link key={c.id} href={`/company/${c.id}/`}>{c.name}</Link>)}</td>
                  </tr>))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {useTheme && (
        <section data-box="" data-testid="risk-companies" className={k.cards}>
          <h2 className={k.h2}>{useTheme} 회사 <Roll>{newest.length}곳</Roll>의 위험 <small>최근 상장 먼저, 최초 증권신고서의 제목과 그 아래 요약 글</small></h2>
          {newest.length === 0 ? <p className={k.none}>맞는 회사가 없습니다. 테마 이름이나 업종 낱말로 찾아 보십시오.</p> : newest.slice(0, shown).map(r => <RiskCard key={r.id} r={r} titles={risks[r.id]} />)}
          {newest.length > shown && <button type="button" className={k.more} onClick={() => setShown(n => n + 10)}>더보기 ({newest.length - shown}곳 남음)</button>}
        </section>
      )}
    </main>
  );
}

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const GROUPS = [['b', '사업위험'], ['c', '회사위험'], ['e', '기타위험']] as const;
type Item = { t: string; s: string };
type Detail = { b: Item[]; c: Item[]; e: Item[] };

/** 예시 제목: 최근 상장부터 네 개, 누를 때마다 스무 개씩 더 */
function Examples({ list }: { list: { id: string; name: string; title: string }[] }) {
  const [n, setN] = useState(4), left = list.length - n;
  return <>{list.slice(0, n).map(e => <span key={e.id + e.title}><Link href={`/company/${e.id}/`}>{e.name}</Link> {e.title}</span>)}
    {list.length > 4 && <button type="button" className={k.exMore} onClick={() => setN(left > 0 ? n + 20 : 4)}>{left > 0 ? `${left}개 더 보기` : '접기'}</button>}</>;
}

/** 회사 하나의 위험 제목과 요약. 요약은 회사마다 따로 받는다 (없으면 제목만) */
function RiskCard({ r, titles }: { r: IpoRecord; titles: RiskEntry }) {
  const [detail, setDetail] = useState<Detail | null | undefined>(undefined);
  const [open, setOpen] = useState(false);   // 처음엔 회사 줄만
  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch(`${BASE}/risk-text/${r.id}.json`).then(x => (x.ok ? x.json() : null)).catch(() => null)
      .then((d: Detail | { none: true } | null) => { if (live) setDetail(d && !('none' in d) ? d : null); });
    return () => { live = false; };
  }, [r.id, open]);
  const h = 'none' in titles ? { b: [], c: [], e: [] } : titles;
  const groups = GROUPS.map(([key, label]) => ({ label, items: detail ? detail[key] : h[key].map(t => ({ t, s: '' })) })).filter(g => g.items.length);
  const [all, setAll] = useState(false);   // 요약 모두 펼치기
  const hasSum = groups.some(g => g.items.some(x => x.s));
  const count = h.b.length + h.c.length + h.e.length;
  return (
    <article className={k.card} data-testid="risk-card">
      <div className={k.cardHead}><header>
        <Link href={`/company/${r.id}/`} title={r.name}><b>{r.name}</b></Link>
        <span>{r.dates.listing ? `${fmtYMD(r.dates.listing)} 상장` : '상장 전'}</span>
        <MarketTag market={r.market} />
        {trackLabel(r) && <span>{trackLabel(r)}</span>}
        <button type="button" className={k.fold} aria-expanded={open} onClick={() => setOpen(!open)}>위험 {count}개</button></header>
        {open && hasSum && <button type="button" className={k.openAll} onClick={() => setAll(!all)}>{all ? '요약 모두 접기' : '요약 모두 펼치기'}</button>}
      </div>
      {open && detail === null && <p className={k.noSum}>요약 없음: 신고서에서 제목 아래 요약 글을 찾지 못해 제목만 보입니다.</p>}
      {open && groups.map(g => (
        <div key={g.label} className={k.grp}>
          <h3>{g.label} <small>{g.items.length}개</small></h3>
          <ol key={String(all)}>{g.items.map(x => <li key={x.t}>{x.s ? <details open={all}><summary>{x.t}</summary><p>{x.s}</p></details> : <b>{x.t}</b>}</li>)}</ol>
        </div>
      ))}
    </article>
  );
}
