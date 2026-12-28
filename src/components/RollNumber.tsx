import { Children, Fragment, cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import s from './rollnumber.module.css';

/** 굴러가는 숫자: 값이 바뀌면 자리마다 0~9 띠가 위아래로 굴러 새 숫자에 멈춘다. 글자는 그대로 있어 복사하거나 읽어 주는 기능에는 보통 글자다.
    자리는 오른쪽부터 세어 짝을 맞춘다 (60.5% → 103.2%에서 소수 첫째 자리는 그 자리에서 구른다).
    span 대신 bdi: 여러 화면의 '이름표 span' 규칙(글자 크기, 뒤에 → 붙이기)이 숫자에 걸리지 않게 */
export function RollNumber({ children: t }: { children: string }) {
  const words = t.split(/(\s+)/);
  // 숫자가 든 낱말은 묶어서 좁은 칸에서도 숫자 중간에 줄이 바뀌지 않게 한다
  return <>{words.map((w, j) => { const at = words.length - j; return /\d/.test(w)
    ? <bdi key={`w${at}`} data-word="" className={s.w}>{[...w].map((c, i) => { const k = w.length - i; return /\d/.test(c) ? <bdi key={`d${k}`} data-digit="" className={s.d} style={{ '--n': c } as CSSProperties}>{c}</bdi> : <Fragment key={`c${k}`}>{c}</Fragment>; })}</bdi>
    : <Fragment key={`w${at}`}>{w}</Fragment>; })}</>;
}

/** 이 안의 숫자를 모두 굴린다. 링크(회사 이름)와 고르기 칸, 다른 부품 안은 건드리지 않는다 */
const SKIP = new Set(['a', 'select', 'option', 'input', 'svg', 'details']);
export function Roll({ children }: { children: ReactNode }) { return <>{roll(children)}</>; }
function roll(node: ReactNode): ReactNode {
  const out: ReactNode[] = []; let text = '', at = 0;
  // 나란한 글자 조각({n}과 '곳')은 이어 붙여야 자리가 맞는다
  const flush = () => { if (text) out.push(/\d/.test(text) ? <RollNumber key={`t${at}`}>{text}</RollNumber> : <Fragment key={`t${at}`}>{text}</Fragment>); text = ''; };
  Children.toArray(node).forEach((c, i) => {
    if (typeof c === 'string' || typeof c === 'number') { if (!text) at = i; text += c; return; }
    flush();
    const host = isValidElement(c) && (c.type === Fragment || (typeof c.type === 'string' && !SKIP.has(c.type))) && (c.props as { children?: ReactNode }).children != null;
    out.push(host ? cloneElement(c as ReactElement<{ children?: ReactNode }>, undefined, roll((c.props as { children?: ReactNode }).children)) : c);
  });
  flush();
  return out;
}
