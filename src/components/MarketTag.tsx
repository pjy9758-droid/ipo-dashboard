import type { IpoRecord, Market } from '@/lib/types';
import { MARKET_LABEL, TYPE_LABEL } from '@/lib/format';
import s from './markettag.module.css';

/** 시장 구분을 색으로: 코스피 남색, 코스닥 청록, 코넥스 회색 (빨강·파랑은 등락에 쓰므로 피한다) */
export function MarketTag({ market }: { market: Market }) {
  return <span className={`${s.tag} ${s[market]}`} data-market={market}>{MARKET_LABEL[market]}</span>;
}

/** 새로 공모해 상장하는 회사가 아닌 이전상장·재상장과 리츠는 트랙 글씨와 구분되게 테두리 꼬리표로 */
export const hasTypeTag = (r: IpoRecord) => r.listingType === 'transfer' || r.listingType === 'relisting' || r.listingType === 'reit';
export function TypeTag({ r }: { r: IpoRecord }) {
  return hasTypeTag(r) ? <i className={s.type} data-testid="type-tag">{TYPE_LABEL[r.listingType]}</i> : null;
}
