'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { riskBenchmark, riskCategory, themeTitles, type RiskEntry } from '@/lib/risks';
import { THEME_GROUPS } from '@/lib/themes';
import { FitLine } from './FitLine';
import { FilterBar, FilterGroup } from './FilterGroup';
import s from './listings.module.css';
import k from './risks.module.css';

/** 투자위험요소 벤치마크: 같은 테마 회사들이 신고서에 쓴 위험을 유형별로, 고른 회사에 빠진 흔한 위험 */
export function RisksBoard({ records, risks, themes, asOf }: { records: IpoRecord[]; risks: Record<string, RiskEntry>; themes: Record<string, { t: string[] }>; asOf: string }) {
  const [theme, setTheme] = useState('');
  const [like, setLike] = useState('');
  const withRisks = useMemo(() => records.filter(r => risks[r.id] && !('none' in risks[r.id])), [records, risks]);
  const anchor = withRisks.find(r => r.id === like);
  const useTheme = theme || (anchor ? themes[anchor.id]?.t[0] ?? '' : '');
  const pool = useMemo(() => useTheme ? withRisks.filter(r => themes[r.id]?.t.includes(useTheme)) : withRisks, [withRisks, themes, useTheme]);
  const bench = useMemo(() => riskBenchmark(pool, risks), [pool, risks]);
  const titles = useMemo(() => useTheme ? themeTitles(pool, risks) : [], [useTheme, pool, risks]);
  const anchorCats = useMemo(() => {
    const h = anchor && risks[anchor.id];
    return h && !('none' in h) ? new Set([...h.b, ...h.c].map(riskCategory)) : null;
  }, [anchor, risks]);
  const gap = anchorCats ? bench.rows.filter(x => x.share >= 0.3 && x.category !== '그 밖의 위험' && !anchorCats.has(x.category)) : [];
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>투자위험 비교</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`최초 증권신고서의 사업위험·회사위험 제목을 유형으로 묶음, 기타위험(공통 문구)은 뺌, ${asOf.slice(5).replace('-', '.')} 수집`}</FitLine>
      </header>

      <FilterBar>
        <FilterGroup label="기준 회사" aria="기준 회사 고르기">
          <select aria-label="기준 회사" className={s.sel} value={like} onChange={e => setLike(e.target.value)}>
            <option value="">고르지 않음</option>
            {[...withRisks].sort((a, b) => (b.dates.listing ?? '').localeCompare(a.dates.listing ?? '')).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </FilterGroup>
        <FilterGroup label="테마" aria="테마 고르기">
          <select aria-label="테마" className={s.sel} value={theme} onChange={e => setTheme(e.target.value)}>
            <option value="">{anchor && useTheme ? `기준 회사 테마 (${useTheme})` : '전체'}</option>
            {THEME_GROUPS.map(g => <optgroup key={g.group} label={g.group}>{g.themes.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}</optgroup>)}
          </select>
        </FilterGroup>
      </FilterBar>

      {anchor && (
        <section className={k.gap} data-testid="risk-gap">
          <h2>{anchor.name} 신고서에 없는 흔한 위험 <small>{useTheme ? `${useTheme} 회사` : '전체 회사'} 30% 이상이 쓴 유형</small></h2>
          {gap.length === 0 ? <p className={k.none}>빠진 흔한 유형이 없습니다.</p> : (
            <ul>{gap.map(x => <li key={x.category}><b>{x.category}</b> <span>{pct(x.share)}가 씀</span>{x.examples[0] && <em>예: {x.examples[0].title} ({x.examples[0].name})</em>}</li>)}</ul>
          )}
        </section>
      )}

      <p className={k.count}>{useTheme ? `${useTheme} ` : ''}{bench.companies}곳의 신고서 기준</p>
      {bench.companies === 0 ? <p className={k.none}>위험요소를 읽은 회사가 없습니다. 수집이 끝나면 채워집니다.</p> : (
        <div className={s.scroll}>
          <table className={`${s.table} ${k.t}`}>
            <thead><tr><th>위험 유형</th><th className={s.r}>쓴 회사</th><th>비율</th><th>예시 제목 <small className={k.thNote}>2025년 이후 상장</small></th></tr></thead>
            <tbody>{bench.rows.map(x => (
              <tr key={x.category} data-testid={`rk-${x.category}`}>
                <td><b>{x.category}</b></td>
                <td className={s.r}>{x.count}곳</td>
                <td><span className={k.bar}><i style={{ width: pct(x.share) }} /></span> {pct(x.share)}</td>
                <td className={k.ex}>{x.examples.length ? x.examples.map(e => <span key={e.id + e.title}><Link href={`/company/${e.id}/`}>{e.name}</Link> {e.title}</span>) : <i className={k.noEx}>2025년 이후 상장사 예시 없음</i>}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      )}

      {useTheme && (
        <section data-testid="theme-titles">
          <h2 className={k.h2}>{useTheme} 회사들이 많이 쓴 제목 <small>같은 뜻의 제목을 묶어 2곳 이상이 쓴 것만</small></h2>
          {titles.length === 0 ? <p className={k.none}>2곳 이상이 같이 쓴 제목이 없습니다.</p> : (
            <div className={s.scroll}>
              <table className={`${s.table} ${k.t}`}>
                <thead><tr><th>제목</th><th className={s.r}>쓴 회사</th><th>회사</th></tr></thead>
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
    </main>
  );
}
