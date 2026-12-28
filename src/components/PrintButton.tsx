'use client';
import s from './xlsxbutton.module.css';

/** 실무 화면의 인쇄하기: 메뉴·필터·바닥글은 인쇄 스타일에서 빠지고 본문 표만 나온다. 휴대폰에서는 숨긴다 */
export function PrintButton() {
  return <button type="button" className={`${s.get} ${s.print}`} onClick={() => window.print()}>인쇄하기</button>;
}
