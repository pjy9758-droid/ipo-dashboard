// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { BrokerHistory } from '@/components/BrokerHistory';
import { LeagueHistory } from '@/components/LeagueHistory';
import { rec } from '../helpers/record';

const rs = [2026, 2025].flatMap(y => [rec({ id: `심사${y}`, name: `심사${y}`, preReview: { sponsors: ['삼성증권(주)'], result: '심사승인' }, dates: { preReviewFiled: `${y}-03-02` } }),
  rec({ id: `상장${y}`, name: `상장${y}`, dates: { listing: `${y}-05-02` }, offer: { finalPrice: 10000, syndicate: [{ name: '삼성증권', role: '대표', amount: 1e10 }] } })]);
const boards = { 심사: () => <BrokerHistory records={rs} broker="삼성" types={['general']} from={2025} to={2026} />, 상장: () => <LeagueHistory records={rs} broker="삼성" types={['general']} from={2025} to={2026} today="2026-12-28" /> };
const width = (w: number) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: w <= Number(q.match(/max-width: (\d+)px/)?.[1] ?? 0), addEventListener() {}, removeEventListener() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe.each(['심사', '상장'] as const)('%s 이력에서 연도를 누르면 (사용자 요청, 2026-12-28)', k => {
  describe('위아래로 쌓이는 폰', () => {
    beforeEach(() => width(390));
    it('회사가 그 연도 바로 밑에 나오고, 다시 누르면 접혀 모든 연도로 돌아간다', () => {
      render(boards[k]()); const y = screen.getByRole('button', { name: /^2026년 .*보기/ }); fireEvent.click(y);
      const under = y.nextElementSibling as HTMLElement; expect(within(under).getByRole('link').textContent).toBe(`${k}2026`); expect(screen.getAllByRole('link')).toHaveLength(1);
      expect(within(under).getByRole('group').textContent).toMatch(/^전체 1/); expect(screen.queryByRole('button', { name: '모든 연도 보기' })).toBeNull();   // 연도는 바로 위에 있다
      fireEvent.click(y); expect(screen.getAllByRole('link')).toHaveLength(2);
    });
  });
  it('PC는 전처럼 오른쪽 칸', () => {
    width(1280); render(boards[k]()); const y = screen.getByRole('button', { name: /^2026년 .*보기/ }); fireEvent.click(y);
    expect(within(y.parentElement!).queryByRole('link')).toBeNull(); expect(screen.getByRole('link').textContent).toBe(`${k}2026`); expect(screen.getByRole('button', { name: '모든 연도 보기' })).toBeTruthy();
  });
});
it('폰에서 결과 단추와 경쟁력 메뉴는 한 줄이다 (사용자가 여러 번 말한 규칙)', () => {
  expect(readFileSync('src/components/brokerhistory.module.css', 'utf8')).toMatch(/@media \(max-width: 960px\) \{[^@]*\.res \{ flex-wrap: nowrap;/);
  expect(readFileSync('src/components/stats.module.css', 'utf8')).toMatch(/@media \(max-width: 640px\) \{ \.part \{ display: none; \} \}/);
});
