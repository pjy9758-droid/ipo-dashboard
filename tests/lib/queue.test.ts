import { describe, it, expect } from 'vitest';
import { reviewQueue } from '@/lib/queue';
import { rec } from '../helpers/record';

const T = '2026-12-18';
const done = (id: string, market: 'KOSPI' | 'KOSDAQ', filed: string, result: string, extra = {}) =>
  rec({ id, name: id, market, reviewOutcome: 'approved', dates: { preReviewFiled: filed, reviewResult: result }, ...extra });

describe('reviewQueue', () => {
  const past = [
    done('k1', 'KOSDAQ', '2026-01-01', '2026-03-02'),   // 60일
    done('k2', 'KOSDAQ', '2026-03-01', '2026-06-08'),   // 99일
    done('k3', 'KOSDAQ', '2026-05-01', '2026-07-20'),   // 80일
    done('old', 'KOSDAQ', '2024-01-01', '2024-09-01'),  // 1년 넘어 기준에서 빠짐
    done('p1', 'KOSPI', '2026-02-01', '2026-04-02'),    // 60일
    done('s1', 'KOSDAQ', '2026-06-01', '2026-06-21', { listingType: 'spac' }),   // 20일 (스팩은 따로)
  ];
  const waiting = [
    rec({ id: 'w1', name: '오래기다림', market: 'KOSDAQ', dates: { preReviewFiled: '2026-08-10' }, preReview: { sponsors: ['유진투자증권'] } }),
    rec({ id: 'w2', name: '최근청구', market: 'KOSDAQ', dates: { preReviewFiled: '2026-12-01' } }),
    rec({ id: 'w3', name: '코스피', market: 'KOSPI', dates: { preReviewFiled: '2026-10-01' } }),
    rec({ id: 'ap', name: '승인됨', market: 'KOSDAQ', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-09-01', reviewResult: '2026-12-01' } }),
  ];
  const q = reviewQueue([...past, ...waiting], T);
  it('lists companies still waiting, longest wait first', () => {
    expect(q.rows.map(r => r.id)).toEqual(['w1', 'w3', 'w2']);
  });
  it('compares each wait with the median review time of the same market over the last year', () => {
    const w1 = q.rows[0];
    expect(w1).toMatchObject({ days: 130, benchmark: 86, over: 44, expected: '2026-11-04' });   // 코스닥 승인 60·80·91·99일 → 중간값 86
    expect(q.rows[1]).toMatchObject({ days: 78, benchmark: 60, over: 18 });
    expect(q.rows[2]).toMatchObject({ days: 17, benchmark: 86, over: -69 });
    expect(w1.sponsors).toEqual(['유진']);
  });
  it('reports the benchmarks it used', () => {
    expect(q.benchmarks).toEqual(expect.arrayContaining([
      { key: '코스닥', median: 86, n: 4 }, { key: '코스피', median: 60, n: 1 }, { key: '스팩', median: 20, n: 1 },
    ]));
  });
});
