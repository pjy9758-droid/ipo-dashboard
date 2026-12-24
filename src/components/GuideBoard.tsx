'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { IpoRecord } from '@/lib/types';
import { depositFor, guideStats, subscriptions } from '@/lib/guide';
import { leadBrokers } from '@/lib/brokers';
import { fmtComp, fmtYMD } from '@/lib/format';
import { FitLine } from './FitLine';
import { useKstToday } from './useKstToday';
import s from './guide.module.css';

const DART = (no: string) => `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${no}`;
/** 규정 문구를 확인한 원문 */
const SRC = {
  rule: { label: '덕양에너젠 증권신고서', href: DART('20260119000297') },
  unit: { label: '하나에어로다이내믹스 증권신고서', href: DART('20261109000163') },
  lot: { label: '리센스메디컬 증권발행실적보고서', href: DART('20260324000387') },
  band: { label: 'YTN 2023.6.26', href: 'https://www.ytn.co.kr/_ln/0102_202306261813385692' },
};
const Src = ({ of }: { of: (keyof typeof SRC)[] }) => <p className={s.src} data-testid="guide-src">출처 {of.map(k => <a key={k} href={SRC[k].href} target="_blank" rel="noreferrer">{SRC[k].label}</a>)}</p>;

const span = (a?: string, b?: string) => { if (!a) return '미정'; const x = fmtYMD(a); if (!b || b === a) return x; const y = fmtYMD(b); return `${x}~${a.slice(0, 7) === b.slice(0, 7) ? y.split('.')[2] : y.slice(3)}`; };
const price = (r: IpoRecord): ReactNode => (r.offer.finalPrice ? `${r.offer.finalPrice.toLocaleString('ko-KR')}원` : r.offer.priceBandLow && r.offer.priceBandHigh ? <><span className={s.hope}>희망 </span>{r.offer.priceBandLow.toLocaleString('ko-KR')}~<wbr />{r.offer.priceBandHigh.toLocaleString('ko-KR')}원</> : '미정');
const day = (d?: string) => (d ? fmtYMD(d) : '미정');

function Table({ rows, closed }: { rows: IpoRecord[]; closed?: boolean }) {
  return (
    <table className={s.table}>
      <thead><tr><th>회사</th><th>청약일</th><th>공모가</th><th className={s.pc}>주관사</th><th className={s.pc}>환불일</th><th>{closed ? '일반경쟁률' : '상장일'}</th></tr></thead>
      <tbody>{rows.map(r => (
        <tr key={r.id}><td><Link href={`/company/${r.id}/`}>{r.name}</Link><small className={s.ph} data-testid="ph-broker">{leadBrokers(r).join(', ') || '주관사 미정'}</small></td><td>{span(r.dates.subscriptionStart, r.dates.subscriptionEnd)}<small className={s.ph} data-testid="ph-refund">환불 {day(r.dates.refund ?? r.dates.payment)}</small></td><td>{price(r)}</td>
          <td className={s.pc}>{leadBrokers(r).join(', ') || '미정'}</td><td className={s.pc}>{day(r.dates.refund ?? r.dates.payment)}</td>
          <td>{closed ? (r.results.retailCompetition != null ? fmtComp(r.results.retailCompetition) : '미확인') : day(r.dates.listing)}</td></tr>))}</tbody>
    </table>
  );
}
const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => <li className={s.step}><span className={s.no} aria-hidden>{n}</span><div><h3>{title}</h3>{children}</div></li>;

/** 공모주 청약 안내: 지금 할 수 있는 청약과 순서, 배정 방식. 규정은 증권신고서 문구, 숫자는 올해 자료로 적는다 */
export function GuideBoard({ records, today: buildToday }: { records: IpoRecord[]; today: string }) {
  const today = useKstToday(buildToday), sub = subscriptions(records, today), st = guideStats(records, today);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>공모주 청약 방법과 일정</FitLine>
        <p className={s.sub}>공모주는 회사가 증시에 상장하면서 일반에 파는 주식입니다. 정해진 청약일에 증권사에서 신청하고, 배정받은 주식은 상장일부터 팔 수 있습니다.</p>
      </header>

      <section data-testid="guide-coming">
        <h2>앞으로 청약할 공모주</h2>
        {sub.coming.length ? <Table rows={sub.coming} /> : <p className={s.none}>지금 잡힌 청약 일정이 없습니다. 증권신고서가 나오면 여기에 올라옵니다.</p>}
        <p className={s.note}>일정은 증권신고서 기준이며 정정신고서가 나오면 바뀔 수 있습니다. <Link href="/calendar/">공모 캘린더에서 달력으로 보기</Link></p>
      </section>
      {sub.closed.length > 0 && <section><h2>최근 30일 안에 끝난 청약</h2><Table rows={sub.closed} closed /></section>}

      <section>
        <h2>공모주 청약 순서</h2>
        <ol className={s.steps}>
          <Step n={1} title="청약을 받는 증권사 계좌 만들기">
            <p>공모주는 주관사와 인수회사로 참여한 증권사에서만 청약할 수 있습니다. 청약 첫날 전 영업일까지 만든 계좌만 받는 증권사도 있어 미리 준비해야 합니다.</p><Src of={['unit']} /></Step>
          <Step n={2} title="공모가와 회사 확인하기">
            <p>기관 수요예측이 끝나면 공모가가 정해집니다. 회사 이름을 누르면 희망공모가, 기관경쟁률, 의무보유확약 비율, 상장 첫날 유통물량을 볼 수 있습니다.</p></Step>
          <Step n={3} title="증거금 넣고 청약하기">
            <p>일반 투자자의 증거금은 보통 청약금액의 50%{'\u2060'}입니다. 공모가 8,000원짜리를 10주 청약하면 {depositFor(8000, 10).toLocaleString('ko-KR')}원이 필요합니다. 최소 청약은 10주나 20주처럼 증권사마다 다르고, 청약 수수료도 증권사가 따로 정합니다.</p>
            {st.withDays > 0 && <p>{st.year}년 상장한 일반 기업 {st.withDays}곳 가운데 {st.twoDays}곳은 청약을 이틀 동안 받았습니다.</p>}<Src of={['rule', 'unit']} /></Step>
          <Step n={4} title="배정 결과와 환불 확인하기">
            <p>배정받지 못한 만큼의 증거금은 환불일에 돌아오며 이자는 붙지 않습니다.{st.refundMin != null && ` ${st.year}년에는 청약 마감 ${st.refundMin === st.refundMax ? `${st.refundMin}일` : `${st.refundMin}~${st.refundMax}일`} 뒤에 환불했습니다. 주말과 공휴일이 끼면 길어집니다.`}</p><Src of={['rule']} /></Step>
          <Step n={5} title="상장일부터 거래하기">
            <p>상장 첫날 주가는 공모가의 60~400% 안에서 움직입니다. 공모가가 10,000원이면 6,000원에서 40,000원 사이입니다.</p><Src of={['band']} /></Step>
        </ol>
      </section>

      <section>
        <h2>균등배정과 비례배정</h2>
        <div className={s.two}>
          <div><h3>균등배정</h3><p>일반 투자자 몫의 절반 이상은 최소 증거금을 낸 모든 사람에게 똑같이 기회를 줍니다. 청약한 사람이 주식보다 많으면 추첨합니다.</p>
            <p>리센스메디컬은 한 증권사에서 균등 물량 87,500주에 251,427건이 들어와 추첨으로 나눴습니다. 1주를 받을 확률이 약 {Math.round(87_500 / 251_427 * 100)}%였습니다.</p></div>
          <div><h3>비례배정</h3><p>나머지는 청약한 주식 수에 비례해 나눕니다. 증거금을 많이 넣을수록 많이 받습니다.</p>
            <p>비례 경쟁률이 1,000:1이면 1,000주를 청약해야 1주를 받는 셈입니다.{st.medianRetail != null && ` ${st.year}년 일반경쟁률의 중간값은 ${fmtComp(st.medianRetail)}입니다.`}</p></div>
        </div>
        <Src of={['rule', 'lot']} />
        <p className={s.note}><Link href="/#calc">증거금으로 몇 주를 받을지 계산하기</Link></p>
      </section>

      <section>
        <h2>꼭 알아둘 점</h2>
        <ul className={s.points}>
          <li><b>한 공모주는 증권사 한 곳에서만 청약합니다.</b> 여러 증권사에 넣는 중복청약은 가장 먼저 접수된 청약만 인정합니다. 한 증권사에서 여러 계좌로 넣으면 전부 무효가 됩니다.</li>
          {st.listed > 0 && <li><b>공모주도 손해를 볼 수 있습니다.</b> {st.year}년 상장한 일반 기업 {st.listed}곳 가운데 {st.below}곳은 첫날 공모가보다 낮은 값에 마쳤습니다. <Link href="/stats/after/">상장 후 수익률 통계 보기</Link></li>}
          <li><b>상장 뒤에 풀리는 주식도 봅니다.</b> 기존 주주와 기관이 묶어 둔 주식은 정해진 날부터 시장에 나올 수 있습니다. <Link href="/overhang/">물량 해제 일정 보기</Link></li>
        </ul>
        <Src of={['rule']} />
        <p className={s.note}>청약 자격과 수량, 수수료는 증권사와 종목마다 다릅니다. 청약 전에 증권신고서와 해당 증권사 공지를 확인해야 합니다.</p>
      </section>
    </main>
  );
}
