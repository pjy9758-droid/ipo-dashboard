'use client';
import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { IpoRecord } from '@/lib/types';
import type { BandMix, FirstDayMix } from '@/lib/pricing';
import { DASH, returnOf } from '@/lib/format';
import { PeriodRows } from './ListedRows';
import { StackBar, StackLegend, type Tone } from './StackBar';
import s from './homepricing.module.css';
import { Roll } from './RollNumber';

const BAND: { label: string; tone: Tone }[] = [{ label: '상단 초과', tone: 'up2' }, { label: '상단', tone: 'up1' }, { label: '밴드 내', tone: 'mid' }, { label: '하단', tone: 'down1' }, { label: '하단 미만', tone: 'down2' }];
const FIRST: { label: string; tone: Tone }[] = [{ label: '100% 이상', tone: 'up2' }, { label: '50~100%', tone: 'up1' }, { label: '0~50%', tone: 'up0' }, { label: '공모가 하회', tone: 'down2' }];

/** 기간 하나 (연도, 분기, 월) */
export interface Period { key: string; name: string; listed: number; records: IpoRecord[]; band: BandMix; firstDay: FirstDayMix }
export type Kind = 'band' | 'first' | 'nums';
interface Col<P> { label: string; get: (p: P) => ReactNode; id?: string }
/** 숫자 묶음. listed: 마지막 칸에 상장 수 */
export interface NumGroup<P> { id: string; title: string; cols: Col<P>[]; listed?: boolean }

/** 묶음별로 기간의 막대 조각, 분자, 분모 */
const barOf = (k: 'band' | 'first', p: Period) => {
  const b = p.band, f = p.firstDay, v = k === 'band' ? [b.above, b.top, b.within, b.bottom, b.below] : [f.over100, f.to100, f.to50, f.down];
  return { parts: (k === 'band' ? BAND : FIRST).map((l, i) => ({ ...l, value: v[i] })), n: v.reduce((x, y) => x + y, 0),
    a: k === 'band' ? b.above + b.top : p.records.filter(r => (returnOf(r, r.prices.firstDayClose) ?? 0) > 0).length };
};

/** 기간별 성적: 항목별로 묶어 기간끼리 위아래로 견준다 (오래된 기간이 위). PC는 묶음을 나란히, 휴대폰은 위아래로 쌓는다.
    onPick을 주지 않으면 줄을 눌렀을 때 그 기간의 회사 목록이 누른 줄 바로 밑에 펼쳐진다.
    PC는 모든 묶음이 한 격자를 나눠 쓴다: 목록이 전체 폭으로 들어가면 옆 묶음의 같은 기간도 함께 벌어져 줄이 어긋나지 않는다 */
export function PricingGroups<P extends Period>({ items, now, bars, nums, onPick, today = '' }: { today?: string; items: P[]; now?: string; bars: ('band' | 'first')[]; nums: NumGroup<P>[]; onPick?: (k: Kind, p: P) => void }) {
  const [open, setOpen] = useState<{ k: Kind; key: string } | null>(null);
  const pressed = useRef<{ el: HTMLElement; top: number } | null>(null);
  // 위에 열려 있던 목록이 접혀도 누른 줄은 화면의 제자리에 있고, 목록이 화면 아래에 가리면 조금 올린다
  useLayoutEffect(() => {
    const was = pressed.current; if (!was) return;
    pressed.current = null;
    const r = was.el.getBoundingClientRect(), moved = Math.round(r.top - was.top), hidden = Math.min(was.top - 160, was.top + r.height + 420 - window.innerHeight);
    if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
    if (open && r.height && hidden > 0) window.scrollBy({ top: hidden, behavior: 'smooth' });
  }, [open]);
  const at = open ? items.findIndex(p => p.key === open.key) : -1, shown = items[at];
  // 격자의 자리. 넓은 PC는 묶음이 모두 한 줄(--r), 좁은 PC의 네 묶음은 두 칸씩 두 줄(--m)이라 열린 짝만 벌어진다
  const under = (k: Kind) => (k === 'nums' ? items.length + 3 : 0), pair = (k: Kind) => (k === 'nums') === (open?.k === 'nums');
  const group = (c: number, k: Kind) => ({ '--c': c, '--c2': ((c - 1) % 2) + 1, '--h2': under(k) + 1, '--p2': under(k) + 2 }) as CSSProperties;
  const line = (k: Kind, i: number) => ({ '--r': i + 3 + (at >= 0 && i > at ? 1 : 0), '--m': under(k) + i + 3 + (at >= 0 && pair(k) && i > at ? 1 : 0) }) as CSSProperties;
  const press = (k: Kind, p: P) => ({
    'data-cursor': '목록 보기', onClick: (e: { currentTarget: HTMLElement }) => { if (onPick) return onPick(k, p); pressed.current = { el: e.currentTarget, top: e.currentTarget.getBoundingClientRect().top }; setOpen(open?.k === k && open.key === p.key ? null : { k, key: p.key }); },
    ...(onPick ? {} : { 'aria-expanded': open?.k === k && open.key === p.key, disabled: !p.listed }),
  });
  const list = (k: Kind, i: number) => (shown && open?.k === k && i === at ? <div className={s.panel} style={{ '--r': at + 4, '--m': under(k) + at + 4 } as CSSProperties}><PeriodList p={shown} today={today} /></div> : null);
  return (
    <div className={`${s.pc} ${nums.length > 1 ? s.four : ''}`} data-testid="hp-pc">
      {bars.map((k, c) => (
        <section key={k} data-group={k} style={group(c + 1, k)}>
          <h4>{k === 'band' ? '희망가 상단 이상 확정' : '첫날 공모가 위 마감'}</h4><StackLegend items={k === 'band' ? BAND : FIRST} />
          {items.map((p, i) => { const { parts, a, n } = barOf(k, p); return (
            <Fragment key={i}><button type="button" style={line(k, i)} className={`${s.row} ${p.key === now ? s.now : ''}`} data-testid={`hp-${k}`} data-key={p.key} {...press(k, p)}>
              <em>{p.name}</em><StackBar live caption={false} parts={parts} /><Roll><b>{n ? `${Math.round((a / n) * 100)}%` : DASH}</b><small>{n ? `${a}/${n}곳` : ''}</small></Roll></button>{list(k, i)}</Fragment>); })}
        </section>))}
      {nums.map((g, c) => (
        <section key={g.id} style={group(bars.length + c + 1, 'nums')} className={s.comp} data-group={g.id} data-listed={g.listed ? '' : undefined}>
          <h4>{g.title}</h4>
          <p className={s.cols}>{g.cols.map(c => <span key={c.label}>{c.label}</span>)}{g.listed && <span>상장</span>}</p>
          {items.map((p, i) => (
            <Fragment key={i}><div style={line('nums', i)} className={`${s.ratios} ${p.key === now ? s.now : ''}`} data-key={p.key}>
              <em data-testid="hp-quarter">{p.name}</em>
              {g.cols.map(c => <b key={c.label} data-testid={c.id}><Roll>{c.get(p)}</Roll></b>)}
              {g.listed && <button type="button" data-testid="hp-listed" aria-label={`${p.name} 상장 ${p.listed}곳`} {...press('nums', p)}><Roll>{p.listed}곳</Roll></button>}
            </div>{g.listed && list('nums', i)}</Fragment>
          ))}
        </section>
      ))}
    </div>
  );
}

/** 펼친 기간: 위에 구간별 건수, 아래에 메인의 상장 탭과 같은 양식의 회사 목록 */
function PeriodList({ p, today }: { p: Period; today: string }) {
  const mix = (k: 'band' | 'first') => barOf(k, p).parts.filter(x => x.value).map(x => `${x.label} ${x.value}`).join(', ') || DASH;
  const comp = p.records.filter(r => r.results.institutionalCompetition != null).length;
  return (
    <div data-testid="q-list">
      <p className={s.sum}><b>{p.name} 상장 {p.listed}곳</b><span>확정가 {mix('band')}</span><span>첫날 종가 {mix('first')}</span><span>기관경쟁률 확인 {comp}곳</span></p>
      <PeriodRows key={p.key} year={p.key.slice(0, 4)} list={p.records} today={today} />
    </div>
  );
}
