'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import type { Holding } from '@/lib/holdings';
import { overhangRows } from '@/lib/overhang';
import { DASH, MARKET_LABEL, fmtSignedPct, fmtYMD } from '@/lib/format';
import { leadBrokers } from '@/lib/brokers';
import s from './overhang.module.css';
import { FitLine } from './FitLine';

const WINDOWS = [30, 60, 90];
const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;
const won = (x?: number) => (x == null ? DASH : `${x.toLocaleString('ko-KR')}원`);
const eok = (x: number) => `${(x / 1e8).toFixed(1)}억`;

/** 오버행: 앞으로 풀리는 물량 (기관 확약 해제 · 주관사 물량) */
export function OverhangBoard({ records, holdings, today, asOf }: { records: IpoRecord[]; holdings: Holding[]; today: string; asOf: string }) {
  const [days, setDays] = useState(30);
  const [above, setAbove] = useState(false);
  const all = useMemo(() => overhangRows(records, holdings, today, days), [records, holdings, today, days]);
  const rows = above ? all.filter(r => (r.ret ?? -1) > 0) : all;
  const companies = new Set(rows.map(r => r.id)).size;
  const byId = useMemo(() => new Map(records.map(r => [r.id, leadBrokers(r).join(', ')])), [records]);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>앞으로 {days}일 물량 해제 {rows.length}건</FitLine>
        <p>{companies}개 회사, 기준 {fmtYMD(asOf)}</p>
      </header>
      <div className={s.bar}>
        <div className={s.seg} role="group" aria-label="기간">
          {WINDOWS.map(d => <button key={d} type="button" className={days === d ? s.on : ''} aria-pressed={days === d} onClick={() => setDays(d)}>{d}일</button>)}
        </div>
        <label className={s.check}><input type="checkbox" checked={above} onChange={e => setAbove(e.target.checked)} />공모가보다 높은 종목만</label>
      </div>
      {rows.length ? (
        <div className={s.scroll}>
          <table className={s.table}>
            <thead><tr><th>해제일</th><th>회사</th><th>대표주관</th><th>풀리는 물량</th><th className={s.r}>규모</th><th className={s.r}>공모가</th><th className={s.r}>현재가</th><th className={s.r}>공모가 대비</th></tr></thead>
            <tbody>{rows.map(r => (
              <tr key={`${r.date}-${r.id}-${r.label}`} data-testid="oh-row">
                <td className={s.when}><b>{md(r.date)}</b><span className={r.dday <= 7 ? s.soon : s.wait}>{r.dday === 0 ? '오늘' : `D-${r.dday}`}</span></td>
                <td className={s.company}><Link href={`/company/${r.id}/`}>{r.name}</Link><small>{MARKET_LABEL[r.market]}<span className={s.uwPh}>{byId.get(r.id) ? ` ${byId.get(r.id)}` : ''}</span></small></td>
                <td className={s.uw}>{byId.get(r.id) || DASH}</td>
                <td><span className={`${s.kind} ${r.kind === 'institution' ? s.inst : r.kind === 'warrant' ? s.warrant : ''}`}>{r.label}</span></td>
                <td className={s.r}>{r.kind === 'institution'
                  ? <span className={s.muted}>확약 비율 {((r.lockupRatio ?? 0) * 100).toFixed(1)}%</span>
                  : <><b>{r.shares!.toLocaleString('ko-KR')}주</b>{r.amountKrw != null && <small>{eok(r.amountKrw)}</small>}</>}</td>
                <td className={s.r}>{won(r.offerPrice)}</td>
                <td className={s.r}>{won(r.latest)}{r.latestDate && <small>{md(r.latestDate)}</small>}</td>
                <td className={`${s.r} ${(r.ret ?? 0) > 0 ? s.up : (r.ret ?? 0) < 0 ? s.down : ''}`}><b>{fmtSignedPct(r.ret)}</b></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className={s.empty}>{days}일 안에 풀리는 물량이 없습니다.</p>}
      <p className={s.note} data-testid="oh-note">
        기관 확약 해제는 수요예측에서 의무보유를 확약한 기관이 있던 일반 상장사의 상장일부터 15일·1·3·6개월 뒤입니다. 공시에서 기간별 수량은 아직 모으지 않아 전체 확약 비율만 보여 주며, 날짜는 상장일로 계산해 실제와 하루쯤 다를 수 있습니다.
        주관사 물량(의무인수분·상장 전 투자분·실권주·신주인수권)은 공시로 확인한 수량이며 규모는 취득가 기준입니다. 공모가보다 현재가가 높을수록 팔려는 물량이 나올 가능성이 큽니다.
      </p>
    </main>
  );
}
