import { expect, it } from 'vitest';
import { lastTraded } from '../../src/lib/market-cap';
import { rec } from '../helpers/record';

it('상장폐지되거나 거래가 멈춘 회사의 현재가에는 마지막으로 거래된 날을 적는다 (KIND는 모두 최근 거래일로 준다)', () => {
  const r = (id: string) => rec({ id, prices: { latest: 75900, latestDate: '2026-12-30' } } as never), long = { latest: '2026-12-30', now: {}, byId: {}, traded: { gone: '2023-12-28', live: '2026-12-30', behind: '2027-01-04' } };
  expect([r('gone'), r('live'), r('behind'), r('모름')].map(x => lastTraded(x, long).prices.latestDate)).toEqual(['2023-12-28', '2026-12-30', '2026-12-30', '2026-12-30']);
});
