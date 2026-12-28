// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import { holderName, breakName } from '@/lib/format';
import { rec } from '../helpers/record';
// 화면은 연 날의 진짜 날짜도 본다: 날짜가 바뀌어도 시험이 같도록 고정
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T03:00:00Z') }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const P = (h?: string, p?: number) => ({ profile: { largestHolder: h, largestHolderPct: p } }) as never;
const rs = [
  rec({ id: 'a', name: '심사중사', dates: { preReviewFiled: '2026-11-01' }, ...(P('(주)진백글로벌', 55.54) as object) }),
  rec({ id: 'b', name: '스팩사', listingType: 'spac', dates: { preReviewFiled: '2026-11-02' }, ...(P('위벤처스(유)') as object) }),
  rec({ id: 'c', name: '합병사', listingType: 'spac_merger', dates: { preReviewFiled: '2026-11-03' } }),
  rec({ id: 'd', name: '결과사', track: 'tech', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2026-06-03', reviewResult: '2026-10-01', registrationFiled: '2026-10-05' }, ...(P('김홍범', 20) as object) }),
  rec({ id: 'w', name: '대기사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-06-03', reviewResult: '2026-12-01' }, ...(P('이제환', 30) as object) })];
const open = (tab: RegExp) => { render(<Dashboard records={rs} meta={{ updatedAt: '2026-12-24T00:00:00Z', sources: {} } as never} today="2026-12-24" />); fireEvent.click(screen.getAllByRole('tab', { name: tab })[0]); };
const row = (n: string) => within(screen.getAllByTestId('company-row').find(x => x.textContent!.includes(n))!);

describe('심사 단계의 최대주주 칸', () => {
  it('writes the company name without 주식회사 marks', () => {
    expect(['(주)진백글로벌', '한화에너지㈜', '인화인베스트먼트 주식회사', '주식회사에이씨피씨', '위벤처스(유)', '에스케이에스마이데이터 유한회사', 'Superior Essex Inc.'].map(holderName))
      .toEqual(['진백글로벌', '한화에너지', '인화인베스트먼트', '에이씨피씨', '위벤처스', '에스케이에스마이데이터', 'Superior Essex Inc.']);
  });
  it('a long company name breaks at a sensible place, not before its last letter', () => {
    expect(breakName('비엔케이제4호기업인수목적')).toEqual(['비엔케이제4호', '기업인수목적']); expect(breakName('카카오페이증권제1호스팩')).toEqual(['카카오페이증권제1호', '스팩']);
    expect(breakName('아이벡스메디칼시스템즈')).toEqual(['아이벡스메디칼', '시스템즈']); expect(breakName('덕산일렉테라')).toEqual(['덕산일렉테라']); expect(breakName('Superior Essex Inc.')).toEqual(['Superior Essex Inc.']);
  });
  it('the review, result and waiting tabs have no largest holder; it stays on the company page', () => {
    for (const [tab, name] of [[/예비심사 중/, '심사중사'], [/심사 결과/, '결과사'], [/공모 대기/, '대기사']] as const) {
      open(tab); const head = screen.getByTestId('list-head').textContent!; expect(head).not.toContain('최대주주'); expect(head).not.toContain('트랙');
      expect(row(name).queryByTestId('holder')).toBeNull(); expect(row(name).queryByTestId('track')).toBeNull(); cleanup();
    }
  });
  it('a track that is already known stays beside the company name', () => {
    open(/심사 결과/); expect(row('결과사').getByTestId('track-inline').textContent).toBe('기술특례');
  });
  it('PC: sales take only what they need, and 주요 제품 gets the most room, then 업종', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/@media \(min-width: 961px\) \{\s*\.listhead\.hdList, \.list\.hdList \.row \{ grid-template-columns: 22px minmax\(128px, 1\.1fr\) 106px minmax\(0, 1\.25fr\) minmax\(0, 2fr\) 112px 98px;/);
    expect(css).toMatch(/\.list\.hdList \.nm > \.whoLine \{ display: flex; flex-wrap: wrap;/);   // 증권사 이름은 시장 옆에, 자리가 모자라면 트랙만 아래로
  });
});
