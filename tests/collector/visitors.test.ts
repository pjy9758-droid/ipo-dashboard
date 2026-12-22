import { describe, it, expect } from 'vitest';
import { parseVisitors } from '../../collector/sources/visitors';

describe('parseVisitors (Cloudflare Web Analytics)', () => {
  const body = { data: { viewer: { accounts: [{
    daily: [
      { count: 30, sum: { visits: 10 }, dimensions: { date: '2026-12-17' } },
      { count: 12, sum: { visits: 5 }, dimensions: { date: '2026-12-16' } },
    ],
    pages: [
      { count: 8, dimensions: { requestPath: '/stats/' } },
      { count: 20, dimensions: { requestPath: '/' } },
    ],
    devices: [{ count: 25, dimensions: { deviceType: 'desktop' } }, { count: 17, dimensions: { deviceType: 'mobile' } }],
  }] } }, errors: null };

  it('turns the response into days, pages and devices', () => {
    const v = parseVisitors(body);
    expect(v.daily).toEqual([{ date: '2026-12-16', views: 12, visits: 5 }, { date: '2026-12-17', views: 30, visits: 10 }]);
    expect(v.pages[0]).toEqual({ path: '/', views: 20 });
    expect(v.devices).toEqual([{ type: 'desktop', views: 25 }, { type: 'mobile', views: 17 }]);
  });
  it('throws on API errors', () => {
    expect(() => parseVisitors({ data: null, errors: [{ message: 'not authorized' }] })).toThrow('not authorized');
  });
});

import { mergeDaily, exactDays, withCounted } from '../../collector/sources/visitors';

describe('mergeDaily (하루씩 쌓기)', () => {
  it('keeps old days, takes fresh numbers for days it has again, sorted by date', () => {
    const old = [{ date: '2026-12-01', views: 5, visits: 2 }, { date: '2026-12-17', views: 10, visits: 4 }];
    const fresh = [{ date: '2026-12-17', views: 30, visits: 10 }, { date: '2026-12-18', views: 3, visits: 1 }];
    expect(mergeDaily(old, fresh)).toEqual([
      { date: '2026-12-01', views: 5, visits: 2 }, { date: '2026-12-17', views: 30, visits: 10 }, { date: '2026-12-18', views: 3, visits: 1 },
    ]);
  });
});

import { visitCounts } from '../../collector/sources/visitors';
describe('visitCounts', () => {
  it('gives today\'s visits and the total over every stored day', () => {
    const d = [{ date: '2026-12-17', views: 30, visits: 12 }, { date: '2026-12-18', views: 9, visits: 5 }];
    expect(visitCounts(d, '2026-12-18')).toEqual({ today: 5, total: 17 });
    expect(visitCounts(d, '2026-12-19')).toEqual({ today: 0, total: 17 });
    expect(visitCounts([], '2026-12-18')).toEqual({ today: 0, total: 0 });
  });
});

describe('정확히 센 날과 추정한 날', () => {
  it('an exact day replaces the estimate and is never overwritten by one; the first (partial) counted day stays an estimate', () => {
    const est = [{ date: '2026-12-22', views: 530, visits: 50 }, { date: '2026-12-23', views: 400, visits: 40 }];
    const got = mergeDaily([], [...est, ...exactDays([{ date: '2026-12-22', views: 7, visits: 3 }, { date: '2026-12-23', views: 413, visits: 37 }])]);
    expect(got).toEqual([est[0], { date: '2026-12-23', views: 413, visits: 37, exact: true }]);
    expect(mergeDaily(got, est)).toEqual(got);
  });
});

describe('페이지·기기도 한 건씩 센 값으로', () => {
  const est = { daily: [], pages: [{ path: '/', views: 300 }], devices: [{ type: 'desktop', views: 1000 }] };
  const day = (date: string) => ({ date, views: 1, visits: 1 });
  it('uses counted pages and devices from the first whole day, and keeps the estimate until then', () => {
    const c = { daily: [day('2026-12-22'), day('2026-12-23'), day('2026-12-24')], devices: [{ date: '2026-12-23', name: 'mobile', views: 4 }],
      pages: [{ date: '2026-12-22', name: '/', views: 99 }, { date: '2026-12-23', name: '/', views: 3 }, { date: '2026-12-24', name: '/', views: 2 }, { date: '2026-12-24', name: '/stats/', views: 7 }] };
    expect(withCounted(est, c, '2026-11-25')).toEqual({ daily: [], since: '2026-12-23', pages: [{ path: '/stats/', views: 7 }, { path: '/', views: 5 }], devices: [{ type: 'mobile', views: 4 }] });
    expect(withCounted(est, { ...c, daily: [day('2026-12-22')] }, '2026-11-25')).toBe(est);
  });
});
