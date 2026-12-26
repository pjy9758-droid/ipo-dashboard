'use client';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { quarterlyPricing } from '@/lib/pricing';
import { returnOf, fmtComp } from '@/lib/format';
import { StackBar, StackLegend } from './StackBar';
import s from './homepricing.module.css';

const pct = (a: number, n: number) => (n ? `${Math.round((a / n) * 100)}%` : '—');

/** 홈: 최근 4개 분기의 확정공모가 위치와 첫날 수익률. 숫자를 누르면 해당 회사 목록 */
export function HomePricing({ rows, today, onPick }: { rows: IpoRecord[]; today: string; onPick: (label: string, ids: string[]) => void }) {
  const qs = quarterlyPricing(rows, today, 4).reverse();
  if (!qs.length) return null;
  return (
    <section className={s.wrap} data-testid="home-pricing">
      <header className={s.head}>
        <h3>확정공모가와 첫날 수익률</h3><small>최근 4개 분기, 일반 상장</small>
        <Link href="/stats/pricing/">연도별·월별 보기</Link>
      </header>
      <div className={s.grid}>
        {qs.map((q, i) => {
          const name = `${q.quarter.slice(2, 4)}년 ${q.quarter.slice(5, 6)}분기`;
          const b = q.band, f = q.firstDay;
          const bandN = b.above + b.top + b.within + b.bottom + b.below, top = b.above + b.top;
          const firstN = f.down + f.to50 + f.to100 + f.over100;
          const up = q.records.filter(r => (returnOf(r, r.prices.firstDayClose) ?? 0) > 0);
          const tops = q.records.filter(r => r.offer.priceBandHigh != null && r.offer.priceBandLow != null && r.offer.finalPrice != null && r.offer.finalPrice >= r.offer.priceBandHigh);
          return (
            <div key={q.quarter} className={`${s.q} ${i === qs.length - 1 ? s.now : ''}`} data-testid="hp-q">
              <div className={s.qHead}><h4>{name}</h4>
                <button type="button" data-testid="hp-listed" data-cursor="목록 보기" onClick={() => onPick(`${name} 상장`, q.records.map(r => r.id))}>상장 {q.listed}곳</button></div>
              <button type="button" className={s.num} data-testid="hp-band" data-cursor="목록 보기" onClick={() => onPick(`${name} 상단 이상 확정`, tops.map(r => r.id))}>
                <span>희망가 상단 이상 확정</span><b>{pct(top, bandN)}</b><small>{bandN}곳 중 {top}곳</small></button>
              <StackBar live caption={false} parts={[{ label: '상단 초과', value: b.above, tone: 'up2' }, { label: '상단', value: b.top, tone: 'up1' }, { label: '밴드 내', value: b.within, tone: 'mid' }, { label: '하단', value: b.bottom, tone: 'down1' }, { label: '하단 미만', value: b.below, tone: 'down2' }]} />
              <button type="button" className={s.num} data-testid="hp-first" data-cursor="목록 보기" onClick={() => onPick(`${name} 첫날 공모가 위 마감`, up.map(r => r.id))}>
                <span>첫날 공모가 위 마감</span><b>{pct(up.length, firstN)}</b><small>{firstN}곳 중 {up.length}곳</small></button>
              <StackBar live caption={false} parts={[{ label: '100% 이상', value: f.over100, tone: 'up2' }, { label: '50~100%', value: f.to100, tone: 'up1' }, { label: '0~50%', value: f.to50, tone: 'up0' }, { label: '공모가 하회', value: f.down, tone: 'down2' }]} />
              <p className={s.comp} data-testid="hp-inst"><span>기관경쟁률 중간값</span><b>{fmtComp(q.medianComp)}</b></p>
              <p className={s.comp} data-testid="hp-retail"><span>일반경쟁률 중간값</span><b>{fmtComp(q.medianRetail)}</b></p>
            </div>
          );
        })}
      </div>
      <div className={s.legends}>
        <div><em>확정가 위치</em><StackLegend items={[{ label: '상단 초과', tone: 'up2' }, { label: '상단', tone: 'up1' }, { label: '밴드 내', tone: 'mid' }, { label: '하단', tone: 'down1' }, { label: '하단 미만', tone: 'down2' }]} /></div>
        <div><em>첫날 수익률</em><StackLegend items={[{ label: '100% 이상', tone: 'up2' }, { label: '50~100%', tone: 'up1' }, { label: '0~50%', tone: 'up0' }, { label: '공모가 하회', tone: 'down2' }]} /></div>
      </div>
    </section>
  );
}
