'use client';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { periodName, quarterlyPricing } from '@/lib/pricing';
import { returnOf, fmtComp } from '@/lib/format';
import { PricingGroups } from './PricingGroups';
import s from './homepricing.module.css';

/** 홈: 최근 4개 분기의 확정공모가 위치와 첫날 수익률. 숫자를 누르면 해당 회사 목록 */
export function HomePricing({ rows, today, onPick }: { rows: IpoRecord[]; today: string; onPick: (label: string, ids: string[]) => void }) {
  const qs = quarterlyPricing(rows, today, 4).reverse().map(q => ({ ...q, key: q.quarter, name: periodName(q.quarter) }));
  if (!qs.length) return null;
  const of = {
    nums: ['상장', () => true],
    band: ['상단 이상 확정', (r: IpoRecord) => r.offer.priceBandHigh != null && r.offer.priceBandLow != null && r.offer.finalPrice != null && r.offer.finalPrice >= r.offer.priceBandHigh],
    first: ['첫날 공모가 위 마감', (r: IpoRecord) => (returnOf(r, r.prices.firstDayClose) ?? 0) > 0],
  } as const;
  return (
    <section className={s.wrap} data-testid="home-pricing">
      <header className={s.head}>
        <h3>확정공모가와 첫날 수익률</h3><small>최근 4개 분기, 일반 상장</small>
        <Link href="/stats/pricing/">연도별·월별 보기</Link>
      </header>
      <PricingGroups items={qs} now={qs[qs.length - 1].key} bars={['band', 'first']} onPick={(k, q) => onPick(`${q.name} ${of[k][0]}`, q.records.filter(of[k][1]).map(r => r.id))}
        nums={[{ id: 'comp', listed: true, title: '경쟁률 중간값', cols: [{ label: '기관', id: 'hp-inst', get: q => fmtComp(q.medianComp) }, { label: '일반', id: 'hp-retail', get: q => fmtComp(q.medianRetail) }] }]} />
    </section>
  );
}
