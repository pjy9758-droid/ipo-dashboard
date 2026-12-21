'use client';
import { MetaLine } from './MetaLine';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { searchCompanies, type SearchItem } from '@/lib/search';
import s from './searchbox.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const href = (id: string) => `/company/${id}/`;

/** 상단 메뉴의 회사·주관사 검색. 처음 누를 때 검색 목록을 한 번 받는다. '/' 키로 바로 쓸 수 있다 */
export function SearchBox() {
  const [index, setIndex] = useState<SearchItem[] | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // 휴대폰에서는 검색창이 좁아 안내 문구를 줄인다
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 960px)');
    setNarrow(mq.matches);
    const on = (e: MediaQueryListEvent) => setNarrow(e.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  const loading = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const load = () => {
    if (index || loading.current) return;
    loading.current = true;
    fetch(`${BASE}/search-index.json`).then(r => (r.ok ? r.json() : [])).then((x: SearchItem[]) => setIndex(x)).catch(() => setIndex([]));
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === '/' && !(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) { e.preventDefault(); input.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = index ? searchCompanies(index, q) : [];
  /** 고른 줄의 링크를 누른 것과 같게 (Next 링크가 페이지를 옮긴다) */
  const go = (i: number) => { const a = list.current?.querySelectorAll('a')[i]; if (a) { a.click(); setOpen(false); setQ(''); } };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(active >= 0 ? active : 0); }
    else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
  };
  const show = open && q.trim().length > 0;

  return (
    <div className={s.wrap}>
      <input ref={input} className={s.input} type="search" role="combobox" aria-label="회사·주관사 검색" placeholder={narrow ? '검색' : '회사·주관사 검색'}
        aria-expanded={show} aria-controls="site-search-list" aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={show && active >= 0 ? `site-search-${active}` : undefined}
        value={q} onFocus={() => { load(); setOpen(true); }} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={e => { setQ(e.target.value); setActive(-1); setOpen(true); }} onKeyDown={onKeyDown} />
      {show && (
        <ul ref={list} id="site-search-list" role="listbox" className={s.list}>
          {!index ? <li className={s.empty}>불러오는 중</li>
            : results.length ? results.map((x, i) => (
              <li key={x.id} id={`site-search-${i}`} role="option" aria-selected={i === active} className={i === active ? s.on : ''}
                onMouseEnter={() => setActive(i)}>
                <Link href={href(x.id)} onClick={() => setOpen(false)}>
                  <b>{x.n}</b>
                  <MetaLine parts={[x.m, x.s, x.d && x.d.replaceAll('-', '.'), x.b.join(', ')]} />
                </Link>
              </li>
            )) : <li className={s.empty}>찾는 회사가 없습니다</li>}
        </ul>
      )}
    </div>
  );
}
