import { describe, it, expect } from 'vitest';
import { leagueTable } from '@/lib/league';
import { rec } from '../helpers/record';
import type { ListingType } from '@/lib/types';

const E = 1e8; // 억원
const deal = (id: string, listing: string, syndicate: { name: string; role?: string; amount?: number; fee?: number; shares?: number }[], extra = {}) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, syndicate }, ...extra });
const records = [
  deal('가', '2026-03-02', [{ name: '삼성증권', role: '대표', amount: 300 * E, fee: 9 * E }, { name: '유진투자증권(주)', role: '인수', amount: 100 * E, fee: 3 * E }]),
  deal('나', '2026-07-10', [{ name: '유진투자증권(주)', role: '대표', amount: 200 * E, fee: 8 * E }]),
  deal('다', '2026-11-01', [{ name: '삼성증권', role: '공동', amount: 40 * E }, { name: '유진투자증권(주)', role: '공동', amount: 60 * E }]),
  deal('마', '2026-09-01', [{ name: '삼성증권', role: '대표', amount: 10 * E }]),
  deal('라', '2025-05-01', [{ name: '미래에셋증권', role: '대표', amount: 900 * E }]),
  deal('스팩', '2026-04-01', [{ name: '미래에셋증권', role: '대표', amount: 100 * E }], { listingType: 'spac' }),
  deal('예정', '2026-12-30', [{ name: '미래에셋증권', role: '대표', amount: 100 * E }]),
  deal('수량만', '2026-08-01', [{ name: '키움증권', role: '대표', shares: 1_000_000 }]),
  rec({ id: '정보없음', dates: { listing: '2026-02-01' }, offer: { underwriters: ['한국투자증권'] } }),
];
const T = '2026-12-15', NO_SPAC: ListingType[] = ['general', 'reit', 'transfer', 'relisting'];

describe('leagueTable', () => {
  it('ranks brokers by underwriting amount in listings of the year (SPAC and future listings excluded)', () => {
    const t = leagueTable(records, 2026, 'amount', T, NO_SPAC);
    expect(t.rows.map(r => r.broker)).toEqual(['유진', '삼성', '키움']);
    expect(t.deals).toBe(5);
    expect(t.missing).toBe(1);
    const y = t.rows[0];
    expect(y.amount).toBe(360 * E);
    expect(y.byRole).toEqual({ lead: 200 * E, co: 60 * E, under: 100 * E });
    expect(y.deals).toEqual({ lead: 1, co: 1, under: 1 });
    expect(y.share).toBeCloseTo(360 / 810);
  });
  it('amount falls back to shares × final price', () => {
    expect(leagueTable(records, 2026, 'amount', T, NO_SPAC).rows.find(r => r.broker === '키움')!.amount).toBe(100 * E);
  });
  it('fee, fee rate, average and largest lead deal, most recent lead deal', () => {
    const s = leagueTable(records, 2026, 'amount', T, NO_SPAC).rows.find(r => r.broker === '삼성')!;
    expect(s.fee).toBe(9 * E);
    expect(s.feeRate).toBeCloseTo(9 / 350);
    expect(s.avgLeadDeal).toBe(205 * E);
    expect(s.largestLead).toEqual({ name: '가', amount: 400 * E });
    expect(s.recentLead).toEqual({ id: '마', name: '마', date: '2026-09-01', amount: 10 * E });
  });
  it('can rank by lead deal count or fee; all years with null', () => {
    expect(leagueTable(records, 2026, 'fee', T, NO_SPAC).rows[0].broker).toBe('유진');
    expect(leagueTable(records, 2026, 'lead', T, NO_SPAC).rows.map(r => r.broker).slice(0, 2)).toEqual(['삼성', '유진']);
    expect(leagueTable(records, null, 'amount', T, NO_SPAC).rows[0].broker).toBe('미래');
  });
});

describe('leagueTable deal list', () => {
  it('each row lists its deals with role and amount, newest first', () => {
    const r = leagueTable(records, 2026, 'amount', T, NO_SPAC).rows.find(x => x.broker === '유진')!;
    expect(r.dealList.map(d => [d.name, d.role, d.amount])).toEqual([['다', 'co', 60 * E], ['나', 'lead', 200 * E], ['가', 'under', 100 * E]]);
  });
});

describe('leagueTable deal track', () => {
  it('deals carry the track label', () => {
    const rs = [deal('특', '2026-03-02', [{ name: '유진투자증권(주)', role: '대표', amount: 10 * E }], { track: 'tech' })];
    expect(leagueTable(rs, 2026, 'amount', T, NO_SPAC).rows[0].dealList[0].track).toBe('기술특례');
  });
});

describe('상장 유형 고르기', () => {
  const m = rec({ id: 'mg', name: 'mg', listingType: 'spac_merger', dates: { listing: '2026-03-01' }, offer: { underwriters: ['NH투자증권'] } });
  it('counts only the chosen types; SPAC listings add their amount', () => {
    expect(leagueTable(records, 2026, 'amount', T, ['spac']).rows.map(r => [r.broker, r.amount])).toEqual([['미래', 100 * E]]);
    expect(leagueTable(records, 2026, 'amount', T).deals).toBe(6);   // 처음에는 모든 유형
  });
  it('a SPAC merger has no offering: it counts as a lead deal of its sponsor with no amount, and does not touch averages', () => {
    const t = leagueTable([...records, m], 2026, 'lead', T, ['spac_merger']);
    expect(t.rows).toHaveLength(1); expect(t.rows[0]).toMatchObject({ broker: 'NH', amount: 0, avgLeadDeal: null, share: 0, feeRate: null }); expect(t.rows[0].deals.lead).toBe(1);
    expect([t.deals, t.missing, t.total]).toEqual([1, 0, 0]);
  });
});
