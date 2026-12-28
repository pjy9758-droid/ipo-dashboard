'use client';
import { useState } from 'react';
import { saveXlsx, type Sheet } from '@/lib/xlsx';
import { noteSheet } from '@/lib/work-sheets';
import { PrintButton } from './PrintButton';
import { fmtYMD } from '@/lib/format';
import s from './xlsxbutton.module.css';

/** 실무 화면 제목 옆 단추 둘(인쇄하기, 엑셀로 받기): 지금 고른 조건의 자료를 엑셀 파일로 받는다. note는 마지막 '안내' 시트에 적을 조건 */
export function XlsxButton({ title, asOf, note, sheets }: { title: string; asOf: string; note: [string, string][]; sheets: () => Sheet[] }) {
  const [state, setState] = useState<'idle' | 'busy' | 'fail'>('idle');
  const save = async () => {
    setState('busy');
    try { await saveXlsx(`ipoipoipo ${title} ${asOf.replace(/-/g, '').slice(2)}`, [...sheets(), noteSheet([['화면', title], ['수집일', fmtYMD(asOf)], ...note])]); setState('idle'); }
    catch { setState('fail'); }
  };
  return <div className={s.tools} data-noprint=""><PrintButton /><button type="button" className={s.get} disabled={state === 'busy'} onClick={save}>{state === 'busy' ? '만드는 중' : state === 'fail' ? '실패, 다시 받기' : '엑셀로 받기'}</button></div>;
}
