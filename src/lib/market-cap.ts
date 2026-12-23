import type { IpoRecord } from './types';
import { offeredShares } from './clean';

/**
 * 공모가 기준 시가총액. 상장예정주식수는 예비심사 때 값이라, 그 뒤 공모주수가 바뀐 만큼 더하고 뺀다.
 * 2026년 상장 56곳을 KRX 실제 상장주식수와 견주면 대부분 3% 안쪽이라 화면에는 '약'을 붙인다
 */
export function offerMarketCap(r: IpoRecord): number | undefined {
  const price = r.offer.finalPrice, all = r.profile?.listingShares, planned = r.profile?.offerShares, sold = offeredShares(r);
  if (!price || !all) return undefined;
  return price * (planned && sold ? all - planned + sold : all);
}
