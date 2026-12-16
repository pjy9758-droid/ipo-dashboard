import s from './pcnote.module.css';

/** 휴대폰에서만 보이는 안내: 칸이 많은 화면은 PC에서 보라고 알려 준다 */
export function PcNote({ children = '칸이 많은 표라 휴대폰에서는 줄여서 보여 줍니다. 전체 표는 PC 화면에서 볼 수 있습니다.' }: { children?: string }) {
  return <p data-testid="pc-note" className={s.note}>{children}</p>;
}
