// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import { holderName, breakName } from '@/lib/format';
import { rec } from '../helpers/record';
afterEach(cleanup);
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
  it('review and result tabs show the largest holder and stake instead of the track', () => {
    open(/예비심사 중/); expect(screen.getByTestId('list-head').textContent).toContain('최대주주'); expect(screen.getByTestId('list-head').textContent).not.toContain('트랙');
    expect(row('심사중사').getByTestId('holder').textContent).toBe('진백글로벌55.54%'); expect(row('심사중사').getByTestId('holder-phone').textContent).toBe('최대주주 진백글로벌 55.54%');
    expect(row('스팩사').getByTestId('holder').textContent!.trim()).toBe('위벤처스'); expect(row('스팩사').getByTestId('track-inline').textContent).toBe('스팩');
    expect(row('합병사').getByTestId('holder').textContent!.trim()).toBe('미확인'); expect(row('합병사').queryByTestId('holder-phone')).toBeNull();
  });
  it('a track that is already known stays beside the company name', () => {
    open(/심사 결과/); expect(row('결과사').getByTestId('holder').textContent).toBe('김홍범20%'); expect(row('결과사').getByTestId('track-inline').textContent).toBe('기술특례');
  });
  it('gives the holder column room for company names on PC', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/@media \(min-width: 1200px\) \{ \.listhead\.hdList, \.list\.hdList \.row \{ grid-template-columns: 22px minmax\(140px, 1\.3fr\) 128px;/);
  });
  it('the waiting tab shows the largest holder too', () => {
    open(/공모 대기/); expect(screen.getByTestId('list-head').textContent).toContain('최대주주'); expect(screen.getByTestId('list-head').textContent).not.toContain('트랙');
    expect(row('대기사').getByTestId('holder').textContent).toBe('이제환30%'); expect(row('대기사').getByTestId('holder-phone').textContent).toBe('최대주주 이제환 30%');
  });
});
