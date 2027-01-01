import type { IpoRecord } from './types';
import { offeredShares } from './clean';
import { addDays } from './dates';
import type { LongPrices } from './yearly';

/**
 * 공모가 기준 시가총액. 상장예정주식수는 예비심사 때 값이라, 그 뒤 공모주수가 바뀐 만큼 더하고 뺀다.
 * 2026년 상장 56곳을 KRX 실제 상장주식수와 견주면 대부분 3% 안쪽이라 화면에는 '약'을 붙인다
 */
export function offerMarketCap(r: IpoRecord, /** 증권신고서 유통물량 표의 총주식수. 심사 때 값이 없는 예전 회사에 쓴다 */ filed?: number): number | undefined {
  const price = r.offer.finalPrice, all = r.profile?.listingShares, planned = r.profile?.offerShares, sold = offeredShares(r);
  if (!price) return undefined;
  if (!all) return filed ? price * filed : undefined;
  return price * (planned && sold ? all - planned + sold : all);
}

/** 현재 시가총액: 최근 종가 × 거래소가 그날 알린 상장주식수. 시세가 끊긴 회사(상장폐지, 거래정지)는 말하지 않는다 */
export function currentMarketCap(r: IpoRecord, long?: LongPrices): number | undefined {
  const { latest, latestDate } = r.prices, shares = long?.now[r.id];
  return latest && latestDate && shares && long.latest && latestDate >= addDays(long.latest, -14) ? latest * shares : undefined;
}

/** KIND는 상장폐지되거나 거래가 멈춘 회사의 마지막 가격에도 최근 거래일을 붙인다. 거래소에서 마지막으로 거래된 날로 바로잡는다 */
export function lastTraded(r: IpoRecord, long?: LongPrices): IpoRecord {
  const t = long?.traded?.[r.id], d = r.prices.latestDate;
  return t && d && t < d ? { ...r, prices: { ...r.prices, latestDate: t } } : r;
}
