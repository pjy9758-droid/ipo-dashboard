import type { Market } from '@/lib/types';
import { MARKET_LABEL } from '@/lib/format';
import s from './markettag.module.css';

/** 시장 구분을 색으로: 코스피 남색, 코스닥 청록, 코넥스 회색 (빨강·파랑은 등락에 쓰므로 피한다) */
export function MarketTag({ market }: { market: Market }) {
  return <span className={`${s.tag} ${s[market]}`} data-market={market}>{MARKET_LABEL[market]}</span>;
}
