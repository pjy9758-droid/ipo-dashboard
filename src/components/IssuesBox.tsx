import type { ListingIssue } from '@/lib/listing-issues';
import { fmtYMD } from '@/lib/format';
import s from './company.module.css';

/** 상장 과정에서 문제로 다뤄진 일과 회사의 조치. 증권신고서에 적힌 것만 */
export function IssuesBox({ no, list }: { no: string; list: ListingIssue[] }) {
  return (
    <section className={s.issues} data-testid="issues">
      <h2>상장 과정의 이슈와 조치 <small className={s.unit}>증권신고서에 적힌 것만, {fmtYMD(`${no.slice(0, 4)}-${no.slice(4, 6)}-${no.slice(6, 8)}`)} 신고서 기준</small></h2>
      <dl>{list.map(x => <div key={x.t + x.a}><dt>{x.t}</dt><dd><span>{x.a}</span><em data-done={x.d ? '' : undefined}>{x.d ? '마침' : '약속'}</em></dd></div>)}</dl>
      <p className={s.note}>신고서 문장을 AI가 짧게 옮긴 것. 약속은 신고서를 낸 때 아직 이행 전이던 것으로, 그 뒤 이행했는지는 담지 않음. <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${no}`} target="_blank" rel="noreferrer">신고서 보기</a></p>
    </section>
  );
}
