import { fmtYMD } from '@/lib/format';
import type { BizEntry } from '@/lib/business';
import s from './business.module.css';

/** 한눈 요약 밑에서 펼치는 사업 내용: 키워드, 매출 비중, 설명 */
export function BusinessMore({ no, at, list }: BizEntry) {
  return (
    <details className={s.more} data-testid="biz">
      <summary>사업 내용 자세히</summary>
      <dl>{list.map(x => <div key={x.k}><dt>{x.k}{x.s && parseFloat(x.s) > 0 && <small>매출 비중 {x.s}</small>}</dt><dd>{x.d}</dd></div>)}</dl>
      <p>AI가 <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${no}`} target="_blank" rel="noopener noreferrer">증권신고서</a>의 사업의 내용을 읽고 정리 ({fmtYMD(at)}), 비중은 신고서 기준</p>
    </details>
  );
}
