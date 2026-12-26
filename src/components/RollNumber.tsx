import { Fragment, type CSSProperties } from 'react';
import s from './rollnumber.module.css';

/** 굴러가는 숫자: 값이 바뀌면 자리마다 0~9 띠가 위아래로 굴러 새 숫자에 멈춘다. 글자는 그대로 있어 복사하거나 읽어 주는 기능에는 보통 글자다.
    자리는 오른쪽부터 세어 짝을 맞춘다 (60.5% → 103.2%에서 소수 첫째 자리는 그 자리에서 구른다).
    span 대신 bdi: 여러 화면의 '이름표 span' 규칙(글자 크기, 뒤에 → 붙이기)이 숫자에 걸리지 않게 */
export function RollNumber({ children: t }: { children: string }) {
  return <>{[...t].map((c, i) => { const k = t.length - i; return /\d/.test(c) ? <bdi key={`d${k}`} data-digit="" className={s.d} style={{ '--d': c } as CSSProperties}>{c}</bdi> : <Fragment key={`c${k}`}>{c}</Fragment>; })}</>;
}
