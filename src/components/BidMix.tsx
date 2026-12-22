import type { IpoRecord } from '@/lib/types';
import { StackBar, share, type Tone } from './StackBar';
import s from './bidmix.module.css';

export const BID_PARTS = [['above', '상단 초과', 'up2'], ['top', '상단', 'up1'], ['within', '밴드 내', 'mid'], ['bottom', '하단', 'down1'], ['below', '하단 미만', 'down2']] as const satisfies readonly (readonly [string, string, Tone])[];

/** 기관 신청가격 분포. 스팩처럼 밴드 없이 가격이 정해진 공모는 분포가 뜻이 없어 비운다 */
export function bidsOf(r: IpoRecord) {
  const b = r.results.bids, n = b ? b.above + b.top + b.within + b.bottom + b.below : 0;
  return !b || !n || r.offer.priceBandHigh == null || r.listingType === 'spac' ? undefined : { b, n };
}

/** 회사 화면: 수요예측 신청가격 막대와 구간별 비율, 건수 */
export function BidMix({ r }: { r: IpoRecord }) {
  const x = bidsOf(r);
  if (!x) return null;
  return (
    <section className={s.box} data-testid="bid-mix" aria-label="수요예측 신청가격">
      <p>수요예측 신청가격 <small>기관 {x.n.toLocaleString('ko-KR')}곳</small></p>
      <div className={s.bar}><StackBar caption={false} parts={BID_PARTS.map(([k, label, tone]) => ({ label, value: x.b[k], tone }))} /></div>
      <dl>{BID_PARTS.map(([k, label, tone]) => (
        <div key={k} data-tone={tone}><dt>{label}</dt><dd>{x.b[k] ? share(x.b[k] / x.n) : '0%'}<small>{x.b[k].toLocaleString('ko-KR')}건</small></dd></div>
      ))}</dl>
    </section>
  );
}
