import { Fragment } from 'react';
import s from './stackbar.module.css';

export type Tone = 'ok' | 'strong' | 'mid' | 'light' | 'alert' | 'home' | 'up2' | 'up1' | 'up0' | 'down1' | 'down2';
export interface Part { label: string; value: number; tone: Tone }

/** 구성비 막대. scale(0~1)로 막대 전체 길이를 줄여 순위 비교에도 쓴다. 아래 한 줄 설명은 0이 아닌 항목만.
    live: 고르는 기준에 따라 바뀌는 막대. 0인 조각도 너비 0으로 남겨 두어, 값이 생기면 자라난다 */
export function StackBar({ parts, scale = 1, caption = true, percent = false, breakAt, live = false }: { live?: boolean; parts: Part[]; scale?: number; caption?: boolean; percent?: boolean; breakAt?: string }) {
  const shown = parts.filter(p => p.value > 0);
  const total = shown.reduce((a, p) => a + p.value, 0);
  if (!total) return <span className={s.track} aria-hidden />;
  const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
  return (
    <span className={s.wrap}>
      <span className={s.track} aria-hidden>
        <span data-fill data-anim={live ? '' : undefined} className={`${s.fill}${live ? ` ${s.live}` : ''}`} style={{ width: pct(scale) }}>
          {(live ? parts : shown).map(p => <i key={p.label} data-seg={p.value > 0 ? p.label : undefined} data-anim={live ? '' : undefined} data-tone={p.tone} className={s[p.tone]} style={{ width: pct(p.value / total) }} />)}
        </span>
      </span>
      {caption && (() => {
        const txt = (ps: Part[]) => ps.map((p, j) => <Fragment key={p.label}>{j > 0 && ' '}<span data-part className={s.part}>{`${p.label} ${percent ? share(p.value / total) : p.value}${j < ps.length - 1 ? ',' : ''}`}</span></Fragment>);
        // breakAt 항목부터는 둘째 줄
        const cut = breakAt ? parts.findIndex(q => q.label === breakAt) : -1;
        const i = cut < 0 ? -1 : shown.findIndex(p => parts.indexOf(p) >= cut);
        const lines = i > 0 ? [shown.slice(0, i), shown.slice(i)] : [shown];
        return <small data-testid="stack-caption" className={s.caption}>{lines.map((l, k) => <span key={k} data-line className={s.line}>{txt(l)}</span>)}</small>;
      })()}
    </span>
  );
}

/** 비율 한 줄 표시: 1% 미만은 <1% */
export function share(x: number) { const r = Math.round(x * 100); return r < 1 ? '<1%' : `${r}%`; }

/** 막대 색 설명 */
export function StackLegend({ items }: { items: { label: string; tone: Tone }[] }) {
  return (
    <p className={s.legend}>{items.map(i => <span key={i.label} data-legend={i.label} data-tone={i.tone}><i className={s[i.tone]} />{i.label}</span>)}</p>
  );
}
