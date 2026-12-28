'use client';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';

interface Opt<T> { ok?: (v: T) => boolean; read?: (raw: string) => T | undefined; write?: (v: T) => string; /** 정렬이나 탭처럼 '필터 지우기'가 건드리지 않는 것 */ keep?: boolean }

const put = (v: unknown): string => (v === null ? 'all' : typeof v === 'boolean' ? (v ? '1' : '0') : Array.isArray(v) ? v.join(',') : String(v ?? ''));
const get = (raw: string, like: unknown): unknown =>
  Array.isArray(like) ? raw.split(',').filter(Boolean) : typeof like === 'boolean' ? raw === '1' : typeof like === 'number' ? (raw === 'all' ? null : Number(raw)) : raw;

// 지금 처음 값과 다른 조건들. '필터 지우기'를 보일지 정한다
const dirty = new Set<string>(), listeners = new Set<() => void>(), RESET = 'urlstate:reset';
const mark = (key: string, on: boolean) => { if (dirty.has(key) === on) return; if (on) dirty.add(key); else dirty.delete(key); listeners.forEach(f => f()); };
const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useFiltered = () => useSyncExternalStore(listen, () => dirty.size > 0, () => false);
export const resetFilters = () => window.dispatchEvent(new Event(RESET));

/** 고른 조건을 주소에 남기는 useState. 회사를 보고 뒤로 오거나, 새로 고치거나, 주소를 보내도 고른 그대로 열린다.
    처음 값과 같으면 주소에 쓰지 않는다. 아무것도 안 고른 화면에서 처음 고를 때만 방문 기록을 한 칸 늘려, 뒤로 가기를 누르면 고르기 전으로 돌아간다. 'from'은 방문 경로를 적는 이름이라 쓰지 않는다 */
export function useUrlState<T>(key: string, first: T, opt: Opt<T> = {}): [T, Dispatch<SetStateAction<T>>] {
  const [v, set] = useState<T>(first);
  const o = useRef({ first, opt }), ran = useRef(false);
  // 화면이 그려지기 전에 읽는다: 뒤로 왔을 때 처음 값이 번쩍이거나 보던 자리가 밀리지 않게
  useLayoutEffect(() => {
    const q = new URLSearchParams(window.location.search); if (!q.has(key)) return;
    const raw = q.getAll(key).join(','), { first: f, opt: { ok, read } } = o.current;
    const x = read ? read(raw) : (get(raw, f) as T);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소는 브라우저에서만 읽을 수 있다
    if (x !== undefined && !Number.isNaN(x) && (!ok || ok(x))) set(x);
  }, [key]);
  useEffect(() => {
    const path = window.location.pathname;
    const reset = () => { if (!o.current.opt.keep) set(o.current.first); };
    const back = () => {
      if (window.location.pathname !== path) return;   // 다른 화면으로 가는 중
      const q = new URLSearchParams(window.location.search), raw = q.getAll(key).join(','), { first: f, opt: { ok, read } } = o.current;
      const x = !q.has(key) ? f : read ? read(raw) : (get(raw, f) as T);
      set(x !== undefined && !Number.isNaN(x) && (!q.has(key) || !ok || ok(x)) ? x : f);
    };
    window.addEventListener(RESET, reset); window.addEventListener('popstate', back);
    return () => { window.removeEventListener(RESET, reset); window.removeEventListener('popstate', back); mark(key, false); };
  }, [key]);
  useEffect(() => {
    if (!ran.current) { ran.current = true; return; }
    const { first: f, opt: { write = put, keep } } = o.current, q = new URLSearchParams(window.location.search), same = write(v) === write(f);
    const enter = !keep && !same && dirty.size === 0;
    if (!keep) mark(key, !same);
    if (same) q.delete(key); else q.set(key, write(v));
    const to = `${window.location.pathname}${q.size ? `?${q}` : ''}${window.location.hash}`;
    if (to === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
    try { window.history[enter ? 'pushState' : 'replaceState'](null, '', to); } catch { /* 짧은 시간에 너무 많이 바꾸면 막는 브라우저가 있다. 화면은 그대로 바뀐다 */ }
  }, [key, v]);
  return [v, set];
}

/** 정렬 기준: '칸.방향' */
export const sortParam = <S extends { key: string; dir: 'asc' | 'desc' }>(keys?: readonly string[]) => ({
  write: (x: S) => `${x.key}.${x.dir}`,
  read: (raw: string) => { const [key, dir] = raw.split('.'); return (dir === 'asc' || dir === 'desc') && key && (!keys || keys.includes(key)) ? ({ key, dir } as S) : undefined; },
});
