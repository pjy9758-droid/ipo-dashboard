// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import { rec } from '../helpers/record';
afterEach(cleanup);
const D = { preReviewFiled: '2026-08-01', listing: '2026-12-22' };
const rs = [
  rec({ id: 't', name: '이전사', listingType: 'transfer', track: 'general', dates: D }), rec({ id: 'r', name: '재상장사', listingType: 'relisting', dates: D }), rec({ id: 'e', name: '부동산사', listingType: 'reit', dates: D }),
  rec({ id: 'g', name: '일반사', track: 'general', dates: D }), rec({ id: 's', name: '스팩사', listingType: 'spac', dates: D })];

describe('메인화면의 이전상장·재상장·리츠 꼬리표', () => {
  // 화면은 실제 시계도 보므로(일요일이면 다음 주를 보여 준다) 날짜를 붙박는다
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-24T03:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });
  it('marks transfers, relistings and REITs with a boxed tag in the list and the week, and nobody else', () => {
    render(<Dashboard records={rs} meta={{ updatedAt: '2026-12-24T00:00:00Z', sources: {} } as never} today="2026-12-24" />);
    const tags = (name: string) => within(screen.getAllByTestId('company-row').find(x => x.textContent!.includes(name))!).queryAllByTestId('type-tag').map(x => x.textContent);
    expect(tags('이전사')).toEqual(['이전상장', '이전상장']);
    expect(tags('재상장사')).toEqual(['재상장', '재상장']);
    expect(tags('부동산사')).toEqual(['리츠', '리츠']);
    expect(tags('일반사')).toEqual([]); expect(tags('스팩사')).toEqual([]);
    expect(within(screen.getByTestId('week')).getAllByTestId('type-tag').map(x => x.textContent).sort()).toEqual(['리츠', '이전상장', '재상장']);
  });
});
