'use client';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { quarterlyPricing } from '@/lib/pricing';
import { returnOf, fmtComp } from '@/lib/format';
import { StackBar, StackLegend, type Tone } from './StackBar';
import s from './homepricing.module.css';

const pct = (a: number, n: number) => (n ? `${Math.round((a / n) * 100)}%` : '—');

const BAND: { label: string; tone: Tone }[] = [{ label: '상단 초과', tone: 'up2' }, { label: '상단', tone: 'up1' }, { label: '밴드 내', tone: 'mid' }, { label: '하단', tone: 'down1' }, { label: '하단 미만', tone: 'down2' }];
const FIRST: { label: string; tone: Tone }[] = [{ label: '100% 이상', tone: 'up2' }, { label: '50~100%', tone: 'up1' }, { label: '0~50%', tone: 'up0' }, { label: '공모가 하회', tone: 'down2' }];

/** 홈: 최근 4개 분기의 확정공모가 위치와 첫날 수익률. 숫자를 누르면 해당 회사 목록 */
export function HomePricing({ rows, today, onPick }: { rows: IpoRecord[]; today: string; onPick: (label: string, ids: string[]) => void }) {
  const qs = quarterlyPricing(rows, today, 4).reverse().map(q => {
    const b = q.band, f = q.firstDay;
    return {
      ...q, name: `${q.quarter.slice(2, 4)}년 ${q.quarter.slice(5, 6)}분기`, short: `${q.quarter.slice(2, 4)}.${q.quarter.slice(5, 6)}분기`,
      bandN: b.above + b.top + b.within + b.bottom + b.below, top: b.above + b.top, firstN: f.down + f.to50 + f.to100 + f.over100,
      up: q.records.filter(r => (returnOf(r, r.prices.firstDayClose) ?? 0) > 0),
      tops: q.records.filter(r => r.offer.priceBandHigh != null && r.offer.priceBandLow != null && r.offer.finalPrice != null && r.offer.finalPrice >= r.offer.priceBandHigh),
      bandBar: <StackBar live caption={false} parts={BAND.map((l, i) => ({ ...l, value: [b.above, b.top, b.within, b.bottom, b.below][i] }))} />,
      firstBar: <StackBar live caption={false} parts={FIRST.map((l, i) => ({ ...l, value: [f.over100, f.to100, f.to50, f.down][i] }))} />,
    };
  });
  if (!qs.length) return null;
  const pick = {
    listed: (q: typeof qs[number]) => onPick(`${q.name} 상장`, q.records.map(r => r.id)),
    band: (q: typeof qs[number]) => onPick(`${q.name} 상단 이상 확정`, q.tops.map(r => r.id)),
    first: (q: typeof qs[number]) => onPick(`${q.name} 첫날 공모가 위 마감`, q.up.map(r => r.id)),
  };
  const nowAt = qs.length - 1;
  return (
    <section className={s.wrap} data-testid="home-pricing">
      <header className={s.head}>
        <h3>확정공모가와 첫날 수익률</h3><small>최근 4개 분기, 일반 상장</small>
        <Link href="/stats/pricing/">연도별·월별 보기</Link>
      </header>
      <div className={s.grid}>
        {qs.map((q, i) => (
          <div key={q.quarter} className={`${s.q} ${i === nowAt ? s.now : ''}`} data-testid="hp-q">
            <div className={s.qHead}><h4>{q.name}</h4>
              <button type="button" data-testid="hp-listed" data-cursor="목록 보기" onClick={() => pick.listed(q)}>상장 {q.listed}곳</button></div>
            <button type="button" className={s.num} data-testid="hp-band" data-cursor="목록 보기" onClick={() => pick.band(q)}>
              <span>희망가 상단 이상 확정</span><b>{pct(q.top, q.bandN)}</b><small>{q.bandN}곳 중 {q.top}곳</small></button>
            {q.bandBar}
            <button type="button" className={s.num} data-testid="hp-first" data-cursor="목록 보기" onClick={() => pick.first(q)}>
              <span>첫날 공모가 위 마감</span><b>{pct(q.up.length, q.firstN)}</b><small>{q.firstN}곳 중 {q.up.length}곳</small></button>
            {q.firstBar}
            <p className={s.comp} data-testid="hp-inst"><span>기관경쟁률 중간값</span><b>{fmtComp(q.medianComp)}</b></p>
            <p className={s.comp} data-testid="hp-retail"><span>일반경쟁률 중간값</span><b>{fmtComp(q.medianRetail)}</b></p>
          </div>
        ))}
      </div>
      {/* 휴대폰: 분기를 옆으로 세운 표. 항목 이름은 한 번만, 색 설명은 막대 바로 아래 */}
      <table className={s.phone} data-testid="hp-phone">
        <thead><tr>{qs.map((q, i) => <th key={q.quarter} scope="col" data-testid="hpp-q"><b className={i === nowAt ? s.nowQ : undefined}>{q.short}</b><button type="button" onClick={() => pick.listed(q)}>상장 {q.listed}곳</button></th>)}</tr></thead>
        <tbody>
          <tr className={s.lab}><th colSpan={qs.length} scope="rowgroup">희망가 상단 이상 확정</th></tr>
          <tr>{qs.map(q => <td key={q.quarter}><button type="button" className={s.big} data-testid="hpp-band" onClick={() => pick.band(q)}><b>{pct(q.top, q.bandN)}</b><small>{q.top}/{q.bandN}곳</small></button>{q.bandBar}</td>)}</tr>
          <tr><td colSpan={qs.length} className={s.leg}><StackLegend items={BAND} /></td></tr>
        </tbody>
        <tbody>
          <tr className={s.lab}><th colSpan={qs.length} scope="rowgroup">첫날 공모가 위 마감</th></tr>
          <tr>{qs.map(q => <td key={q.quarter}><button type="button" className={s.big} data-testid="hpp-first" onClick={() => pick.first(q)}><b>{pct(q.up.length, q.firstN)}</b><small>{q.up.length}/{q.firstN}곳</small></button>{q.firstBar}</td>)}</tr>
          <tr><td colSpan={qs.length} className={s.leg}><StackLegend items={FIRST} /></td></tr>
        </tbody>
        <tbody>
          <tr className={s.lab}><th colSpan={qs.length} scope="rowgroup">기관경쟁률 중간값</th></tr>
          <tr>{qs.map(q => <td key={q.quarter} className={s.ratio} data-testid="hpp-inst">{fmtComp(q.medianComp)}</td>)}</tr>
        </tbody>
        <tbody>
          <tr className={s.lab}><th colSpan={qs.length} scope="rowgroup">일반경쟁률 중간값</th></tr>
          <tr>{qs.map(q => <td key={q.quarter} className={s.ratio} data-testid="hpp-retail">{fmtComp(q.medianRetail)}</td>)}</tr>
        </tbody>
      </table>
      <div className={s.legends}>
        <div><em>확정가 위치</em><StackLegend items={BAND} /></div>
        <div><em>첫날 수익률</em><StackLegend items={FIRST} /></div>
      </div>
    </section>
  );
}
