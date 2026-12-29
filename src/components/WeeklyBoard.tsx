'use client';
import { MetaLine } from './MetaLine';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { weekStartOf, weeklyReport } from '@/lib/weekly';
import { byOutcome } from '@/lib/outcome-groups';
import { addDays } from '@/lib/dates';
import { CAL_KINDS } from '@/lib/calendar';
import { leadBrokers } from '@/lib/brokers';
import { DASH, MARKET_LABEL, STAGE_LABEL, bandPosition, fmtComp, fmtSignedPct, returnOf, fmtYMD } from '@/lib/format';
import { useUrlState } from '@/lib/url-state';
import s from './weekly.module.css';
import { FitLine } from './FitLine';
import { Roll } from './RollNumber';
import { XlsxButton } from './XlsxButton';

const md = (d?: string) => (d ? `${Number(d.slice(5, 7))}.${Number(d.slice(8))}` : DASH);
const won = (x?: number) => (x == null ? DASH : `${x.toLocaleString('ko-KR')}원`);
const pct = (x?: number) => (x == null ? DASH : `${(x * 100).toFixed(1)}%`);
const eok = (x?: number) => (x == null ? DASH : `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`);
const sign = (x?: number | null) => (x == null ? '' : x > 0 ? s.up : x < 0 ? s.down : '');
const OUTCOME: Record<string, string> = { approved: '승인', rejected: '미승인', withdrawn: '철회' };

function Name({ r }: { r: IpoRecord }) {
  return <td className={s.name}><Link href={`/company/${r.id}/`}>{r.name}</Link><small><MetaLine parts={[MARKET_LABEL[r.market], leadBrokers(r).join(', ')]} /></small></td>;
}
function Section({ id, title, rows, head, children }: { id: string; title: string; rows: number; head: string[]; children: ReactNode }) {
  return (
    <section data-box="" className={s.sec} data-testid={id}>
      <h2>{title} <small><Roll>{rows}곳</Roll></small></h2>
      {rows ? (
        <div className={s.scroll}><table className={s.table}>
          <thead><tr>{head.map((h, i) => <th key={h} className={i > 1 ? s.r : ''}>{h}</th>)}</tr></thead>
          <tbody>{children}</tbody>
        </table></div>
      ) : <p className={s.none}>없음</p>}
    </section>
  );
}

/** 휴대폰에서 숨기는 칸 (1부터). 날짜·회사·핵심 결과만 남겨 표가 잘리지 않게 */
const PHONE_HIDE: Record<string, number[]> = { 'wk-demand': [3, 4, 7], 'wk-subscription': [3, 4], 'wk-listed': [3, 4], 'wk-filed': [3, 4], 'wk-results': [4] };
const PHONE_CSS = `@media (max-width: 640px) { ${Object.entries(PHONE_HIDE).flatMap(([id, cols]) => cols.flatMap(c => [`[data-testid="${id}"] th:nth-child(${c})`, `[data-testid="${id}"] td:nth-child(${c})`])).join(', ')} { display: none; } }`;

/** 주간 리포트: 한 주(월~일)의 수요예측·청약·상장·심사·신고서와 다음 주 일정 */
export function WeeklyBoard({ records, today, asOf }: { records: IpoRecord[]; today: string; asOf: string }) {
  const thisWeek = weekStartOf(today);
  const [start, setStart] = useUrlState('week', thisWeek, { ok: v => /^\d{4}-\d{2}-\d{2}$/.test(v) && weekStartOf(v) === v });
  const w = useMemo(() => weeklyReport(records, start), [records, start]);
  const sm = w.summary;
  const parts = [
    `상장 ${sm.listed}곳${sm.avgFirstDay != null ? ` (첫날 평균 ${fmtSignedPct(sm.avgFirstDay)})` : ''}`,
    `수요예측 ${sm.demand}곳${sm.medianInst != null ? ` (기관경쟁률 중간값 ${fmtComp(sm.medianInst)})` : ''}`,
    `신고서 제출 ${sm.filed}곳`, `예비심사 청구 ${sm.preReview}곳`,
    `심사 결과 승인 ${sm.approved}, 미승인 ${sm.rejected}, 철회 ${sm.withdrawn}`,
  ];
  return (
    <main className={s.wrap}>
      <style>{PHONE_CSS}</style>
      <header className={s.head}>
        <FitLine>주간 리포트 {md(w.start)} ~ {md(w.end)}</FitLine>
        <div className={s.nav}>
          <button type="button" onClick={() => setStart(addDays(start, -7))}>지난 주</button>
          <button type="button" className={start === thisWeek ? s.on : ''} onClick={() => setStart(thisWeek)}>이번 주</button>
          <button type="button" onClick={() => setStart(addDays(start, 7))} disabled={start >= addDays(thisWeek, 28)}>다음 주</button>
        </div>
        <p className={s.summary} data-testid="wk-summary"><Roll>{parts.flatMap((x, i) => [...(i ? [' '] : []), <span key={i}>{x}{i < parts.length - 1 ? ',' : ''}</span>])}</Roll></p>
        <FitLine as="p" className={s.asOf} min={10}>{`${fmtYMD(asOf)} 기준, 수요예측·청약은 그 주에 끝난 공모`}</FitLine>
        {start > thisWeek && <p className={s.planned} data-testid="wk-planned">앞으로의 주: 지금까지 잡힌 일정 기준 예정이며, 결과(경쟁률·수익률)는 아직 없음</p>}
        <XlsxButton title="주간 리포트" asOf={asOf} note={[['기간', `${fmtYMD(w.start)} ~ ${fmtYMD(w.end)}`]]} sheets={async () => (await import('@/lib/page-sheets')).weeklySheets(w)} />
      </header>

      <Section id="wk-demand" title="수요예측 결과" rows={w.demand.length} head={['종료일', '회사', '희망공모가', '확정공모가', '밴드 위치', '기관경쟁률', '확약 비율']}>
        {w.demand.map(r => <tr key={r.id}><td>{md(r.dates.demandForecastEnd ?? r.dates.demandForecastStart)}</td><Name r={r} />
          <td className={s.r}>{r.offer.priceBandLow ? `${won(r.offer.priceBandLow)}~${(r.offer.priceBandHigh ?? 0).toLocaleString('ko-KR')}` : DASH}</td>
          <td className={s.r}><b>{won(r.offer.finalPrice)}</b></td><td className={s.r}>{bandPosition(r)?.replace('밴드 ', '') ?? DASH}</td>
          <td className={s.r}><b>{fmtComp(r.results.institutionalCompetition)}</b></td><td className={s.r}>{pct(r.results.lockupRatio)}</td></tr>)}
      </Section>
      <Section id="wk-subscription" title="청약 결과" rows={w.subscription.length} head={['종료일', '회사', '확정공모가', '공모금액', '일반경쟁률', '상장 예정']}>
        {w.subscription.map(r => <tr key={r.id}><td>{md(r.dates.subscriptionEnd ?? r.dates.subscriptionStart)}</td><Name r={r} />
          <td className={s.r}>{won(r.offer.finalPrice)}</td><td className={s.r}>{eok(r.offer.amountKrw)}</td>
          <td className={s.r}><b>{fmtComp(r.results.retailCompetition)}</b></td><td className={s.r}>{md(r.dates.listing)}</td></tr>)}
      </Section>
      <Section id="wk-listed" title="신규 상장" rows={w.listed.length} head={['상장일', '회사', '확정공모가', '첫날 종가', '첫날 수익률', '현재 수익률']}>
        {w.listed.map(r => { const f = returnOf(r, r.prices.firstDayClose), c = returnOf(r, r.prices.latest); return (
          <tr key={r.id}><td>{md(r.dates.listing)}</td><Name r={r} /><td className={s.r}>{won(r.offer.finalPrice)}</td><td className={s.r}>{won(r.prices.firstDayClose)}</td>
            <td className={`${s.r} ${sign(f)}`}><b>{fmtSignedPct(f)}</b></td><td className={`${s.r} ${sign(c)}`}>{fmtSignedPct(c)}</td></tr>); })}
      </Section>
      <Section id="wk-filed" title="증권신고서 제출" rows={w.filed.length} head={['제출일', '회사', '희망공모가', '공모금액', '수요예측']}>
        {w.filed.map(r => <tr key={r.id}><td>{md(r.dates.registrationFiled)}</td><Name r={r} />
          <td className={s.r}>{r.offer.priceBandLow ? `${won(r.offer.priceBandLow)}~${(r.offer.priceBandHigh ?? 0).toLocaleString('ko-KR')}` : DASH}</td>
          <td className={s.r}>{eok(r.offer.amountKrw)}</td><td className={s.r}>{md(r.dates.demandForecastStart)}</td></tr>)}
      </Section>
      <Section id="wk-prereview" title="예비심사 청구" rows={w.preReview.length} head={['청구일', '회사', '지금 단계']}>
        {w.preReview.map(r => <tr key={r.id}><td>{md(r.dates.preReviewFiled)}</td><Name r={r} /><td className={s.r}>{STAGE_LABEL[r.reviewOutcome === 'approved' ? 'approved' : 'pre_review']}</td></tr>)}
      </Section>
      <Section id="wk-results" title="심사 결과" rows={w.results.length} head={['결과일', '회사', '결과', '청구일']}>
        {byOutcome(w.results, r => r.reviewOutcome).map((g, _, all) => <Fragment key={g.label}>{all.length > 1 && <tr data-group=""><th colSpan={4} className={s.grp}>{g.label} {g.rows.length}곳</th></tr>}{g.rows.map(r => <tr key={r.id}><td>{md(r.dates.reviewResult)}</td><Name r={r} />
          <td className={`${s.r} ${s[`o_${r.reviewOutcome}`] ?? ''}`}><b>{OUTCOME[r.reviewOutcome!]}</b></td><td className={s.r}>{md(r.dates.preReviewFiled)}</td></tr>)}</Fragment>)}
      </Section>
      <section data-box="" className={s.sec} data-testid="wk-next">
        <h2>다음 주 일정 <small>{md(addDays(w.start, 7))} ~ {md(addDays(w.start, 13))} 시작</small></h2>
        {w.next.length ? <ul className={s.next}>{w.next.map(e => (
          <li key={`${e.id}-${e.kind}`}><span>{md(e.start)}{e.end !== e.start ? `~${md(e.end)}` : ''}</span><b className={s[e.kind]}>{CAL_KINDS.find(k => k.key === e.kind)!.label}</b>
            <Link href={`/company/${e.id}/`}>{e.name}</Link></li>))}</ul> : <p className={s.none}>없음</p>}
      </section>
    </main>
  );
}
