'use client';
import { fmtYMD } from '@/lib/format';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { DISCLOSURE_KINDS, classifyDisclosure, decodeHistory, searchDisclosures, type DisclosureKind, type DisclosureRow, type HistoryFile } from '@/lib/disclosures';
import { useUrlState } from '@/lib/url-state';
import { SlideLine } from './SlideLine';
import s from './disclosures.module.css';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';

/** DART 공시통합검색처럼: 회사명 검색 + 공시 종류 체크. 이 사이트가 모으는 IPO 회사의 최근 1년 공시 */
export interface HistoryCompany { id: string; name: string; n: number }
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const norm = (x: string) => x.replace(/\s/g, '').toLowerCase();

export function DisclosureSearch({ rows, asOf, companies, history = [] }: { rows: DisclosureRow[]; asOf: string; companies: number; history?: HistoryCompany[] }) {
  const [q, setQ] = useUrlState('q', '');
  const [kinds, setKinds] = useUrlState<DisclosureKind[]>('kinds', []);
  const [limit, setLimit] = useState(100);
  // 회사 하나를 고르면 그 회사의 과거 공시 파일(IPO 회사 10년, 그 밖 상장사 5년)을 불러와 그 목록만 보여 준다
  const [picked, setPicked] = useState<{ id: string; name: string; rows: DisclosureRow[] } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [year, setYear] = useState<string>('전체');
  const matches = useMemo(() => (q.trim() && !picked ? history.filter(c => norm(c.name).includes(norm(q))).slice(0, 8) : []), [history, q, picked]);
  const open = async (c: HistoryCompany) => {
    setLoading(c.id);
    try {
      const res = await fetch(`${BASE}/disclosures/${c.id}.json`);
      if (!res.ok) throw new Error(String(res.status));
      setPicked({ id: c.id, name: c.name, rows: decodeHistory(await res.json() as HistoryFile, c.id) });
      setYear('전체'); setLimit(100);
    } catch { setPicked(null); } finally { setLoading(null); }
  };
  const years = useMemo(() => (picked ? [...new Set(picked.rows.map(r => r.date.slice(0, 4)))].sort().reverse() : []), [picked]);
  const list = useMemo(() => (picked
    ? searchDisclosures(picked.rows, '', kinds).filter(r => year === '전체' || r.date.startsWith(year))
    : searchDisclosures(rows, q, kinds)), [rows, q, kinds, picked, year]);
  const toggle = (k: DisclosureKind) => { setKinds(kinds.includes(k) ? kinds.filter(x => x !== k) : [...kinds, k]); setLimit(100); };
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>공시 검색</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`IPO 회사 ${companies}곳 최근 1년 공시, 상장사 ${history.length.toLocaleString('ko-KR')}곳은 검색하면 과거 공시(IPO 회사 10년, 그 밖 5년)`}</FitLine>
        <XlsxButton title="공시 검색" asOf={asOf} note={[['회사', picked?.name ?? (q || '전체')], ['공시 종류', kinds.join(', ') || '전체'], ['연도', year]]} sheets={async () => (await import('@/lib/page-sheets')).disclosureSheets(list)} />
      </header>
      <section className={s.box} aria-label="공시 검색">
        <input type="search" aria-label="회사명" className={s.search} placeholder="회사명을 입력하세요" value={q}
          onChange={e => { setQ(e.target.value); setLimit(100); }} />
        <div className={s.kinds}>
          {DISCLOSURE_KINDS.map(k => (
            <label key={k} className={kinds.includes(k) ? s.on : ''}>
              <input type="checkbox" checked={kinds.includes(k)} onChange={() => toggle(k)} />{k}
            </label>
          ))}
        </div>
      </section>
      {matches.length > 0 && (
        <div className={s.matches} aria-label="10년 공시 불러오기">
          <span>10년 공시 불러오기</span>
          {matches.map(c => (
            <button key={c.id} type="button" className={s.match} onClick={() => open(c)} disabled={loading === c.id}>
              <b>{c.name}</b> 10년 공시 <small>{c.n.toLocaleString('ko-KR')}건</small>
            </button>
          ))}
        </div>
      )}
      {picked ? (
        <div className={s.histHead} data-testid="history-head">
          <h2>{picked.name} 공시 {picked.rows.length.toLocaleString('ko-KR')}건 <small>최근 10년</small></h2>
          <button type="button" className={s.back} onClick={() => { setPicked(null); setLimit(100); }}>최근 공시로</button>
          <div className={s.years}>
            {['전체', ...years].map(y => <button key={y} type="button" className={`${s.yearBtn} ${year === y ? s.yearOn : ''}`} aria-pressed={year === y} onClick={() => { setYear(y); setLimit(100); }}>{y}</button>)}
            <SlideLine pick />
          </div>
        </div>
      ) : null}
      <p className={s.count}>{list.length.toLocaleString('ko-KR')}건</p>
      {list.length === 0 ? (
        <p className={s.empty}>
          {q ? <>‘{q}’ 공시는 이 사이트가 모으는 IPO 회사에 없음. </> : <>조건에 맞는 공시 없음. </>}
          <a href="https://dart.fss.or.kr/" target="_blank" rel="noopener noreferrer">DART에서 검색 ↗</a>
        </p>
      ) : (
        <ul data-box="" className={s.list}>
          {list.slice(0, limit).map(d => (
            <li key={d.rceptNo} data-testid="disclosure-row">
              <time dateTime={d.date}>{fmtYMD(d.date)}</time>
              <span className={s.kind}>{classifyDisclosure(d)}</span>
              <Link href={`/company/${d.recordId}/`} className={s.co}>{d.company}</Link>
              <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${d.rceptNo}`} target="_blank" rel="noopener noreferrer" className={s.title}>{d.title}</a>
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && <button type="button" className={s.more} onClick={() => setLimit(limit + 200)}>더 보기 ({list.length - limit}건 남음)</button>}
      <p className={s.note}>최근 1년 목록은 최근 2년 안에 예비심사를 청구했거나 신고서를 낸 회사 중 아직 상장 전이거나 상장 180일 이내인 곳 (스팩 제외). 10년치는 2016년 이후 상장사와 지금 공모 중인 회사를 몇 번의 수집에 걸쳐 모음. 공시 종류는 보고서명으로 나눈 것이라 DART 분류와 다를 수 있음. 다른 회사는 DART에서 직접 검색</p>
    </main>
  );
}
