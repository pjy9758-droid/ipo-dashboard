import { fmtYMD } from '@/lib/format';
import { floatRows, instApplied, type FloatEntry } from '@/lib/float';
import s from './float.module.css';
import c from './company.module.css';

const n = (x: number) => `${x.toLocaleString('ko-KR')}주`;

/** 상장일부터 시점마다 새로 풀리는 주식과 누적 유통가능 비율. 표를 읽지 못한 회사는 미확인으로 적는다 */
export function FloatBox({ entry, filing, listing, today }: { entry?: FloatEntry; filing?: string; listing?: string; today: string }) {
  if (!entry) return (
    <section className={c.full} data-testid="float">
      <h2>유통가능물량과 보호예수</h2>
      <p className={s.note}>미확인. {filing ? <><a href={filing} target="_blank" rel="noopener noreferrer">증권신고서</a>의 표를 자동으로 읽지 못함</> : '증권신고서 제출 전'}</p>
    </section>
  );
  const rows = floatRows(entry, listing, today), inst = instApplied(entry), lock = entry.inst?.lock;
  return (
    <section className={c.full} data-testid="float">
      <h2>유통가능물량과 보호예수 <small className={c.unit}>상장예정주식 {n(entry.total)} 기준</small></h2>
      <table className={s.table}>
        <thead><tr><th>상장 후</th><th>풀리는 날</th><th>새로 풀리는 주식</th><th>누적 유통가능</th><th>누구 물량</th></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.m} data-testid="float-row" className={r.past ? s.past : undefined}>
            <th scope="row">{r.label}</th>
            <td className={s.date}>{r.date ? fmtYMD(r.date) : '상장일 미정'}{r.dday != null && r.dday > 0 && <em>D-{r.dday.toLocaleString('ko-KR').replace(/,/g, '')}</em>}</td>
            <td className={s.add}>{n(r.added)}</td>
            <td className={s.cum}><span className={s.bar} aria-hidden="true"><i data-anim="w" style={{ width: `${Math.min(100, r.pct * 100).toFixed(1)}%` }} /></span><b>{(r.pct * 100).toFixed(1)}%</b><small>{n(r.cum)}</small></td>
            <td className={s.who}>{r.m === 0 ? '바로 팔 수 있는 주식' : r.who.join(', ') || '미확인'}</td>
          </tr>))}</tbody>
      </table>
      <p className={s.note}>
        <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${entry.no}`} target="_blank" rel="noopener noreferrer">증권신고서</a> 표 기준.{' '}
        {inst ? '기관 확약분은 증권발행실적보고서의 실제 배정 수량으로 반영. ' : !entry.inst ? '기관 확약분은 배정 결과가 공시되면 반영. ' : !lock ? '기관 확약분은 미확인. ' : !Object.keys(lock).length ? '기관 확약 배정 없음. ' : '기관 확약분은 신고서 표에 이미 반영. '}
        {entry.left ? `${n(entry.left)}는 풀리는 시점 미확인. ` : ''}주식매수선택권 행사와 상장 뒤 증자·분할은 미반영
      </p>
    </section>
  );
}
