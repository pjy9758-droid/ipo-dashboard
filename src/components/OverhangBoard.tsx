'use client';
import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import type { FloatEntry } from '@/lib/float';
import type { Holding } from '@/lib/holdings';
import { overhangRows } from '@/lib/overhang';
import { DASH, MARKET_LABEL, fmtSignedPct, fmtYMD } from '@/lib/format';
import { leadBrokers } from '@/lib/brokers';
import { useUrlState } from '@/lib/url-state';
import { SlideLine } from './SlideLine';
import s from './overhang.module.css';
import { FitLine } from './FitLine';
import { Roll } from './RollNumber';
import { ReleaseChart } from './ReleaseChart';
import { mondayOf } from '@/lib/overhang-weeks';
import { XlsxButton } from './XlsxButton';
import { TableBox } from './TableBox';

const WINDOWS = [30, 60, 90];
const key = (x: string) => x.replace(/\s/g, '').toLowerCase();
const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;
const won = (x?: number) => (x == null ? DASH : `${x.toLocaleString('ko-KR')}원`);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const eok = (x: number) => `${(x / 1e8).toFixed(1)}억`;

/** 오버행: 앞으로 풀리는 물량 (기관 확약 해제 · 주관사 물량) */
export function OverhangBoard({ records, holdings, float, today, asOf }: { records: IpoRecord[]; holdings: Holding[]; float?: Record<string, FloatEntry>; today: string; asOf: string }) {
  const [days, setDays] = useUrlState('days', 30, { ok: v => WINDOWS.some(w => w === v) });
  const [above, setAbove] = useUrlState('above', false);
  const [q, setQ] = useUrlState('q', '');
  const [inst, setInst] = useUrlState('inst', false);
  const [week, setWeek] = useUrlState('week', '');   // 그래프에서 고른 주 (월요일)
  const before = useRef(days);   // 검색을 지우면 돌아갈 기간
  /** 이름을 찾을 때는 가장 긴 기간으로 넓힌다: 30일 뒤에 풀리는 회사가 '없음'으로 보이지 않게 */
  const search = (v: string) => { if (!key(q) && key(v)) { before.current = days; setDays(WINDOWS[WINDOWS.length - 1]); } else if (key(q) && !key(v)) setDays(before.current); setQ(v); };
  const all = useMemo(() => overhangRows(records, holdings, today, days, float), [records, holdings, today, days, float]);
  const inChart = useMemo(() => all.filter(r => (!above || (r.ret ?? -1) > 0) && key(r.name).includes(key(q))), [all, above, q]);
  const wide = useMemo(() => (inst ? inChart.filter(r => r.kind === 'institution') : inChart), [inChart, inst]);
  const ofWeek = week ? wide.filter(r => mondayOf(r.date) === week) : [], rows = ofWeek.length ? ofWeek : wide, picked = ofWeek.length ? week : '';   // 조건을 바꿔 그 주에 남은 것이 없으면 전체
  const charted = inChart.some(r => r.kind !== 'warrant' && r.shares && r.latest);
  const companies = new Set(wide.map(r => r.id)).size;
  const byId = useMemo(() => new Map(records.map(r => [r.id, leadBrokers(r).join(', ')])), [records]);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>앞으로 {days}일 물량 해제 {wide.length}건</FitLine>
        <p><Roll>{companies}개 회사</Roll>, 기준 {fmtYMD(asOf)}</p>
        <XlsxButton title="오버행" asOf={asOf} note={[['기간', `앞으로 ${days}일`], ['검색어', q || '없음'], ['공모가 위만', above ? '예' : '아니오'], ['종류', inst ? '기관 확약만' : '전체'], ...(picked ? [['주', `${picked}부터 한 주`] as [string, string]] : [])]} sheets={async () => (await import('@/lib/page-sheets')).overhangSheets(rows, byId)} />
      </header>
      <div className={s.bar}>
        <input type="search" aria-label="기업명 검색" className={s.search} placeholder="기업명 검색" value={q} onChange={e => search(e.target.value)} />
        <div className={s.seg} role="group" aria-label="기간">
          {WINDOWS.map(d => <button key={d} type="button" className={days === d ? s.on : ''} aria-pressed={days === d} onClick={() => setDays(d)}>{d}일</button>)}
          <SlideLine pick />
        </div>
        <label className={s.check}><input type="checkbox" checked={above} onChange={e => setAbove(e.target.checked)} />공모가보다 높은 종목만</label>
      </div>
      {charted && <ReleaseChart rows={wide} today={today} days={days} inst={inst} onInst={setInst} week={picked} onWeek={setWeek} />}
      {picked && <p className={s.picked}><b>{md(picked)} 주에 풀리는 물량 {rows.length}건</b><button type="button" onClick={() => setWeek('')}>전체 보기</button></p>}
      {rows.length ? (
        <div data-box=""><TableBox className={s.scroll}>
          <table className={s.table}>
            <thead><tr><th>해제일</th><th>회사</th><th>대표주관</th><th>풀리는 물량</th><th className={s.r}>규모</th><th className={s.r}>공모가</th><th className={s.r}>현재가</th><th className={s.r}>공모가 대비</th></tr></thead>
            <tbody>{rows.map(r => (
              <tr key={`${r.date}-${r.id}-${r.label}`} data-testid="oh-row">
                <td className={s.when}><b>{md(r.date)}</b><span className={r.dday <= 7 ? s.soon : s.wait}>{r.dday === 0 ? '오늘' : `D-${r.dday}`}</span></td>
                <td className={s.company}><Link href={`/company/${r.id}/`}>{r.name}</Link><small>{MARKET_LABEL[r.market]}<span className={s.uwPh}>{byId.get(r.id) ? ` ${byId.get(r.id)}` : ''}</span></small></td>
                <td className={s.uw}>{byId.get(r.id) || DASH}</td>
                <td><span className={`${s.kind} ${r.kind === 'institution' ? s.inst : r.kind === 'warrant' ? s.warrant : ''}`}>{r.label}</span><small className={s.sizePh} data-testid="oh-ph">{r.shares == null ? `확약 비율 ${((r.lockupRatio ?? 0) * 100).toFixed(1)}%` : `${r.shares.toLocaleString('ko-KR')}주${r.share != null ? ` (${pct(r.share)})` : ''}`}</small></td>
                <td className={s.r}>{r.shares == null
                  ? <span className={s.muted}>확약 비율 {((r.lockupRatio ?? 0) * 100).toFixed(1)}%</span>
                  : <><b>{r.shares.toLocaleString('ko-KR')}주</b>{r.share != null && <small>전체의 {pct(r.share)}</small>}{r.amountKrw != null && <small>{eok(r.amountKrw)}</small>}</>}</td>
                <td className={s.r}>{won(r.offerPrice)}</td>
                <td className={s.r}>{won(r.latest)}{r.latestDate && <small>{md(r.latestDate)}</small>}</td>
                <td className={`${s.r} ${(r.ret ?? 0) > 0 ? s.up : (r.ret ?? 0) < 0 ? s.down : ''}`}><b>{fmtSignedPct(r.ret)}</b></td>
              </tr>
            ))}</tbody>
          </table>
        </TableBox></div>
      ) : <p className={s.empty}>{key(q) ? `‘${q.trim()}’ 검색 결과가 없습니다. ${days}일 안에 물량이 풀리는 회사만 나옵니다.` : `${days}일 안에 풀리는 물량이 없습니다.`}</p>}
      <p className={s.note} data-testid="oh-note">
        주식 수는 증권신고서의 유통가능물량·보호예수 표, 기관 확약은 증권발행실적보고서의 실제 배정 수량 기준. 표를 읽지 못한 회사는 확약 비율만 표시. 비율은 상장예정주식 대비이며 상장 뒤 증자·분할은 미반영.
        주관사 물량(의무인수분, 상장 전 투자분, 실권주, 신주인수권)은 공시로 확인한 수량이고 금액은 취득가 기준. 상장 전 투자분은 기존 주주 물량에도 들어 있을 수 있음. 날짜는 상장일로 계산해 실제와 하루쯤 다를 수 있음.
      </p>
    </main>
  );
}
