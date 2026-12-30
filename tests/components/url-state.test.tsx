// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { useUrlState } from '@/lib/url-state';
import { FilterBar } from '@/components/FilterGroup';

afterEach(cleanup);
function Demo() {
  const [b, setB] = useUrlState('broker', '');
  const [ms, setMs] = useUrlState<string[]>('markets', [], { ok: v => v.every(x => ['A', 'B'].includes(x)) });
  const [y, setY] = useUrlState<number | null>('year', 2026, { ok: v => v === null || (v >= 2016 && v <= 2026) });
  const [on, setOn] = useUrlState('spac', false);
  return <><p data-testid="v">{JSON.stringify([b, ms, y, on])}</p><button onClick={() => { setB('삼성'); setMs(['A', 'B']); setY(null); setOn(true); }}>고르기</button><button onClick={() => { setB(''); setMs([]); setY(2026); setOn(false); }}>지우기</button></>;
}
const v = () => JSON.parse(screen.getByTestId('v').textContent!);
describe('고른 조건은 주소에 남는다', () => {
  it('writes only what differs from the first values, keeps other keys, and clears again', () => {
    window.history.replaceState(null, '', '/x/?keep=1'); render(<Demo />); expect(window.location.search).toBe('?keep=1');
    fireEvent.click(screen.getByText('고르기')); const q = new URLSearchParams(window.location.search);
    expect([q.get('keep'), q.get('broker'), q.get('markets'), q.get('year'), q.get('spac')]).toEqual(['1', '삼성', 'A,B', 'all', '1']);
    fireEvent.click(screen.getByText('지우기')); expect(window.location.search).toBe('?keep=1');
  });
  it('opens again with the choices in the address (back button, refresh, shared link)', () => {
    window.history.replaceState(null, '', '/x/?broker=%EC%82%BC%EC%84%B1&markets=A&markets=B&year=all&spac=1'); render(<Demo />); expect(v()).toEqual(['삼성', ['A', 'B'], null, true]);
  });
  it('ignores values that are not a choice', () => { window.history.replaceState(null, '', '/x/?markets=Z&year=1900'); render(<Demo />); expect(v()).toEqual(['', [], 2026, false]); });
  it("no page uses 'from': the visit counter removes that key from the address", () => {
    for (const f of readdirSync('src/components')) if (f.endsWith('.tsx')) expect(readFileSync(`src/components/${f}`, 'utf8')).not.toMatch(/useUrlState[^(]*\('(from|utm_source)'/);
  });
});

describe('고른 것을 되돌리는 길 (사용자 요청, 2026-12-28)', () => {
  function Page() {
    const [b, setB] = useUrlState('broker', ''), [q, setQ] = useUrlState('q', ''), [sort, setSort] = useUrlState('sort', '금액', { keep: true });
    return <><p data-testid="v">{JSON.stringify([b, q, sort])}</p><button onClick={() => setB('삼성')}>주관사</button><button onClick={() => setQ('가')}>검색</button><button onClick={() => setSort('이름')}>정렬</button><FilterBar more={[]}><i /></FilterBar></>;
  }
  const clear = () => screen.queryByRole('button', { name: '필터 지우기' });
  it('조건이 모두 보이는 화면에는 필터 지우기가 없다: 칸마다 있는 전체로 되돌린다 (사용자 요청, 2026-12-30)', () => {
    function Plain() { const [b, setB] = useUrlState('broker', ''); return <><button onClick={() => setB('삼성')}>주관사</button><p>{b}</p><FilterBar><i /></FilterBar></>; }
    window.history.replaceState(null, '', '/p/'); render(<Plain />); fireEvent.click(screen.getByText('주관사')); expect(screen.getByText('삼성')).toBeTruthy(); expect(clear()).toBeNull();
    for (const f of ['Holdings', 'Listings', 'League', 'Broker', 'Ratio', 'Estimates', 'Compete', 'Calendar']) expect(readFileSync(`src/components/${f}Board.tsx`, 'utf8'), f).toMatch(/<FilterBar>/); expect(readFileSync('src/components/DealsBoard.tsx', 'utf8')).toMatch(/<FilterBar more=/);
  });
  it('조건이 접히는 화면에서는 무엇이든 고르면 필터 지우기가 나오고, 누르면 처음으로 돌아간다. 정렬과 탭은 그대로 둔다', () => {
    window.history.replaceState(null, '', '/p/'); render(<Page />); expect(clear()).toBeNull(); fireEvent.click(screen.getByText('정렬')); expect(clear()).toBeNull();
    fireEvent.click(screen.getByText('주관사')); fireEvent.click(screen.getByText('검색')); fireEvent.click(clear()!); expect(v()).toEqual(['', '', '이름']); expect(clear()).toBeNull(); expect(window.location.search).toBe('?sort=%EC%9D%B4%EB%A6%84');
  });
  it('뒤로 가기는 고르기 전 화면으로 돌아간다. 여러 번 골라도 기록은 한 칸만 는다', async () => {
    window.history.replaceState(null, '', '/p/'); render(<Page />); const n = window.history.length;
    fireEvent.click(screen.getByText('주관사')); fireEvent.click(screen.getByText('검색')); expect(window.history.length).toBe(n + 1); expect(v()).toEqual(['삼성', '가', '금액']);
    act(() => window.history.back()); await waitFor(() => expect(v()).toEqual(['', '', '금액'])); expect(clear()).toBeNull();
  });
  it('주소로 받은 조건도 지울 수 있고, 다른 화면으로 가면 표시가 남지 않는다', () => {
    window.history.replaceState(null, '', '/p/?broker=KB'); const { unmount } = render(<Page />); expect(clear()).toBeTruthy(); unmount(); window.history.replaceState(null, '', '/r/'); render(<Page />); expect(clear()).toBeNull();
  });
  it('고르기 줄이 있는 화면은 모두 이 장치를 쓴다: 조건은 주소에 남고, 글자 칸에는 × 단추가 있다', () => {
    const src = (f: string) => readFileSync(`src/components/${f}.tsx`, 'utf8');
    for (const f of ['Risks', 'Deals', 'Listings', 'Calendar']) for (const x of src(`${f}Board`).match(/<input aria-label="(기준 회사|테마·업종 검색|회사명[^"]*)"[^>]*|<input className=\{s\.search\}[^>]*/g) ?? []) expect(x, f).toContain('type="search"');
    expect(src('RisksBoard')).toMatch(/useUrlState\('theme'/); expect(src('RisksBoard')).toContain('reset="처음 화면으로"');
  });
});
