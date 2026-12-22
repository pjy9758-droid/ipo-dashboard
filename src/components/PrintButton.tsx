'use client';
import s from './sitenav.module.css';

/** 실무 화면의 인쇄하기: 메뉴·필터·바닥글은 인쇄 스타일에서 빠지고 본문 표만 나온다 */
export function PrintButton() {
  return <button type="button" className={s.print} data-noprint="" onClick={() => window.print()}>인쇄하기</button>;
}
