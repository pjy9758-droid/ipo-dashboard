import { describe, it, expect } from 'vitest';
import {
  applyFilter, pipelineCounts, monthlyFilingsAndApprovals, avgReviewDays, outcomeRates,
  avgInstitutionalCompetition, medianInstitutionalCompetition, aboveBandRatio, totalOfferAmount, avgFirstDayReturn,
} from '@/lib/stats';
import type { Filter } from '@/lib/types';
import { rec } from '../helpers/record';

const all: Filter = { markets: ['KOSPI', 'KOSDAQ', 'KONEX'], types: ['general', 'spac', 'reit', 'transfer', 'spac_merger'], from: '2016-01-01', to: '2026-12-31' };
const c = (v?: number) => rec({ results: { institutionalCompetition: v } });

describe('applyFilter', () => {
  const spac = rec({ id: 's', listingType: 'spac', dates: { preReviewFiled: '2026-03-01' } });
  const general = rec({ id: 'g', listingType: 'general', dates: { preReviewFiled: '2026-03-01' } });
  it('drops a listing type that is switched off', () => {
    expect(applyFilter([spac, general], { ...all, types: ['general'] })).toEqual([general]);
  });
  it('drops a market that is switched off', () => {
    const kospi = rec({ id: 'k', market: 'KOSPI', dates: { preReviewFiled: '2026-03-01' } });
    expect(applyFilter([kospi, general], { ...all, markets: ['KOSDAQ'] })).toEqual([general]);
  });
  it('uses the earliest known date for the period (registration when no pre-review)', () => {
    const old = rec({ id: 'o', dates: { registrationFiled: '2015-12-01' } });
    expect(applyFilter([old, general], all)).toEqual([general]);
  });
});

describe('pipelineCounts', () => {
  it('counts each stage', () => {
    const counts = pipelineCounts([rec({}), rec({ reviewOutcome: 'approved', dates: { preReviewFiled: '2026-03-01', reviewResult: '2026-09-01' } }), rec({ reviewOutcome: 'withdrawn' })], '2026-12-14');
    expect(counts.pre_review).toBe(1);
    expect(counts.approved).toBe(1);
    expect(counts.withdrawn).toBe(1);
    expect(counts.listed).toBe(0);
  });
  it('심사 승인 counts approvals still in force (within 6 months), like the 공모 대기 tab', () => {
    const counts = pipelineCounts([
      rec({ reviewOutcome: 'approved', dates: { preReviewFiled: '2025-10-01', reviewResult: '2026-02-01' } }),   // 올해 승인이지만 효력 끝
      rec({ reviewOutcome: 'approved', dates: { preReviewFiled: '2026-04-01', reviewResult: '2026-06-14' } }),   // 딱 6개월째: 아직 유효
    ], '2026-12-14');
    expect(counts.approved).toBe(1);
  });
});

describe('competition (values not yet known are excluded, not zero)', () => {
  it('average skips missing values', () => expect(avgInstitutionalCompetition([c(1000), c(500), c(undefined)])).toBe(750));
  it('average of nothing is null', () => expect(avgInstitutionalCompetition([c(undefined)])).toBeNull());
  it('median', () => expect(medianInstitutionalCompetition([c(10), c(1000), c(30), c(undefined)])).toBe(30));
  it('median of even count averages the middle two', () => expect(medianInstitutionalCompetition([c(10), c(20), c(30), c(40)])).toBe(25));
});

describe('offer statistics', () => {
  const band = (lo: number, hi: number, fin?: number) => rec({ offer: { priceBandLow: lo, priceBandHigh: hi, finalPrice: fin } });
  it('share of final prices at or above the band top', () => expect(aboveBandRatio([band(10000, 12000, 12000), band(10000, 12000, 11000), band(1, 2)])).toBe(0.5));
  it('total offer amount ignores missing', () => expect(totalOfferAmount([rec({ offer: { amountKrw: 100 } }), rec({})])).toBe(100));
  it('first day return', () => expect(avgFirstDayReturn([rec({ offer: { finalPrice: 10000 }, prices: { firstDayClose: 20000 } }), rec({ offer: { finalPrice: 10000 } })])).toBe(1));
});

describe('review statistics', () => {
  const o = (v?: 'approved' | 'withdrawn' | 'rejected') => rec({ reviewOutcome: v });
  it('outcome rates among decided records', () =>
    expect(outcomeRates([o('approved'), o('approved'), o('withdrawn'), o(undefined)])).toEqual({ approved: 2 / 3, rejected: 0, withdrawn: 1 / 3 }));
  it('average review days only where both dates exist', () =>
    expect(avgReviewDays([rec({ dates: { preReviewFiled: '2026-01-01', reviewResult: '2026-03-01' } }), rec({ dates: { preReviewFiled: '2026-01-01' } })])).toBe(59));
  it('monthly filings and approvals by market', () => {
    const rows = monthlyFilingsAndApprovals([
      rec({ market: 'KOSDAQ', dates: { preReviewFiled: '2026-03-02' } }),
      rec({ market: 'KOSDAQ', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-01-05', reviewResult: '2026-03-20' } }),
    ]);
    expect(rows).toContainEqual({ month: '2026-03', market: 'KOSDAQ', filed: 1, approved: 1 });
    expect(rows).toContainEqual({ month: '2026-01', market: 'KOSDAQ', filed: 1, approved: 0 });
  });
});

describe('withoutRelisting', () => {
  it('drops 분할·재상장 records so they do not count as new IPOs', async () => {
    const { withoutRelisting } = await import('@/lib/stats');
    const rs = [rec({ id: 'a', listingType: 'general' }), rec({ id: 'k', listingType: 'relisting' }), rec({ id: 's', listingType: 'spac' })];
    expect(withoutRelisting(rs).map(r => r.id)).toEqual(['a', 's']);
  });
});

describe('pipelineCounts: a company listing today still counts as 상장 예정', () => {
  it('keeps today\'s listing in 상장 예정 so it matches the week schedule', () => {
    const counts = pipelineCounts([
      rec({ dates: { subscriptionStart: '2026-12-10', subscriptionEnd: '2026-12-11', listing: '2026-12-21' } }),
      rec({ dates: { subscriptionStart: '2026-12-10', subscriptionEnd: '2026-12-11', listing: '2026-12-22' } }),
      rec({ dates: { listing: '2026-12-01' } })], '2026-12-21');
    expect(counts.listing_scheduled).toBe(2);
    expect(counts.listed).toBe(1);
  });
});
