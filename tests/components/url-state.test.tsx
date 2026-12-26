// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { useUrlState } from '@/lib/url-state';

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
