'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { DISCLOSURE_KINDS, classifyDisclosure, searchDisclosures, type DisclosureKind, type DisclosureRow } from '@/lib/disclosures';
import s from './disclosures.module.css';

/** DART 공시통합검색처럼: 회사명 검색 + 공시 종류 체크. 이 사이트가 모으는 IPO 회사의 최근 1년 공시 */
export function DisclosureSearch({ rows, asOf, companies }: { rows: DisclosureRow[]; asOf: string; companies: number }) {
  const [q, setQ] = useState('');
  const [kinds, setKinds] = useState<DisclosureKind[]>([]);
  const [limit, setLimit] = useState(100);
  const list = useMemo(() => searchDisclosures(rows, q, kinds), [rows, q, kinds]);
  const toggle = (k: DisclosureKind) => { setKinds(kinds.includes(k) ? kinds.filter(x => x !== k) : [...kinds, k]); setLimit(100); };
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <h1>DART 공시</h1>
        <p className={s.sub}>IPO 회사 {companies}곳의 최근 1년 공시 · 기준 {asOf} · 제목을 누르면 DART 원문</p>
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
      <p className={s.count}>{list.length.toLocaleString('ko-KR')}건</p>
      {list.length === 0 ? (
        <p className={s.empty}>
          {q ? <>‘{q}’ 공시는 이 사이트가 모으는 IPO 회사에 없음. </> : <>조건에 맞는 공시 없음. </>}
          <a href="https://dart.fss.or.kr/" target="_blank" rel="noopener noreferrer">DART에서 검색 ↗</a>
        </p>
      ) : (
        <ul className={s.list}>
          {list.slice(0, limit).map(d => (
            <li key={d.rceptNo} data-testid="disclosure-row">
              <time dateTime={d.date}>{d.date.replaceAll('-', '.')}</time>
              <Link href={`/company/${d.recordId}/`} className={s.co}>{d.company}</Link>
              <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${d.rceptNo}`} target="_blank" rel="noopener noreferrer" className={s.title}>{d.title}</a>
              <span className={s.kind}>{classifyDisclosure(d)}</span>
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && <button type="button" className={s.more} onClick={() => setLimit(limit + 200)}>더 보기 ({list.length - limit}건 남음)</button>}
      <p className={s.note}>대상은 최근 2년 안에 예비심사를 청구했거나 신고서를 낸 회사 중 아직 상장 전이거나 상장 180일 이내인 곳 (스팩 제외). 공시 종류는 보고서명으로 나눈 것이라 DART 분류와 다를 수 있음. 다른 회사는 DART에서 직접 검색</p>
    </main>
  );
}
