import type { IpoRecord } from '@/lib/types';
import { DASH } from '@/lib/format';
import s from './bandgauge.module.css';

const STEPS = [
  { pos: 'above', label: '상단 초과' }, { pos: 'top', label: '상단' }, { pos: 'within', label: '밴드 내' },
  { pos: 'bottom', label: '하단' }, { pos: 'below', label: '하단 미만' },
] as const;

/** 밴드 위치 한 칸짜리 가로 막대: 왼쪽(상단 초과)부터 오른쪽(하단 미만)까지 5칸 중 해당 칸만 색칠 */
export function BandGauge({ r }: { r: IpoRecord }) {
  const { finalPrice: p, priceBandLow: lo, priceBandHigh: hi } = r.offer;
  if (p == null || lo == null || hi == null) return <>{DASH}</>;
  const pos = p > hi ? 'above' : p === hi ? 'top' : p > lo ? 'within' : p === lo ? 'bottom' : 'below';
  return (
    <span className={s.gauge} data-testid="band-gauge" data-pos={pos}>
      <span className={s.steps} aria-hidden>{STEPS.map(x => <i key={x.pos} data-on={x.pos === pos ? pos : undefined} />)}</span>
      <em>{STEPS.find(x => x.pos === pos)!.label}</em>
    </span>
  );
}
