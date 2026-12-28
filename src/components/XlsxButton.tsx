'use client';
import { useState } from 'react';
import { saveXlsx, type Sheet } from '@/lib/xlsx';
import { noteSheet } from '@/lib/work-sheets';
import { PrintButton } from './PrintButton';
import { fmtYMD } from '@/lib/format';
import s from './xlsxbutton.module.css';

/** 모든 화면의 제목 옆 단추 둘(인쇄하기, 엑셀로 받기): 지금 고른 조건의 자료를 엑셀 파일로 받는다. 실무 화면 밖의 시트(page-sheets)는 누를 때 불러온다. note는 마지막 '안내' 시트에 적을 조건 */
export function XlsxButton({ title, asOf, note, sheets, disabled }: { title: string; asOf: string; note: [string, string][]; /** 서버에서 그리는 화면(회사 상세)은 함수를 넘길 수 없어 시트를 그대로 준다 */ sheets: Sheet[] | (() => Sheet[] | Promise<Sheet[]>); disabled?: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'fail'>('idle');
  const save = async () => {
    setState('busy');
    try { await saveXlsx(`ipoipoipo ${title.replace(/[·/\\:*?"<>|]/g, ' ')} ${asOf.replace(/-/g, '').slice(2)}`, [...(typeof sheets === 'function' ? await sheets() : sheets), noteSheet([['화면', title], ['수집일', fmtYMD(asOf)], ...note])]); setState('idle'); }
    catch { setState('fail'); }
  };
  return <div className={s.tools} data-noprint=""><PrintButton /><button type="button" className={s.get} disabled={disabled || state === 'busy'} onClick={save}>{state === 'busy' ? '만드는 중' : state === 'fail' ? '실패, 다시 받기' : '엑셀로 받기'}</button></div>;
}
