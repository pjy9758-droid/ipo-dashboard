'use client';
import { trackLabel } from '@/lib/format';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { estimateRows, brokerAccuracy, medianOf, type EstimatesFile } from '@/lib/estimates';
import { leadBrokers } from '@/lib/brokers';
import { FitLine } from './FitLine';
import { FilterBar, FilterGroup } from './FilterGroup';
import s from './listings.module.css';
import k from './risks.module.css';

const eok = (mil: number | null) => (mil == null ? '—' : `${Math.round(mil / 100).toLocaleString('ko-KR')}억`);
const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const tone = (x: number | null) => (x == null ? '' : x >= 1 ? s.up : s.down);

/** 추정 실적 vs 실제 실적: 신고서 추정 손익과 상장 뒤 사업보고서 실적, 주관사별 달성률 */
export function EstimatesBoard({ records, data, asOf }: { records: IpoRecord[]; data: EstimatesFile['byId']; asOf: string }) {
  const all = useMemo(() => estimateRows(records, data, r => leadBrokers(r).length ? leadBrokers(r) : r.offer.underwriters), [records, data]);
  const years = [...new Set(all.map(x => x.listing.slice(0, 4)))].sort();
  const [from, setFrom] = useState('');
  const [broker, setBroker] = useState('');
  const [track, setTrack] = useState('');
  const trackOf = useMemo(() => new Map(records.map(r => [r.id, r.track])), [records]);
  const recOf = useMemo(() => new Map(records.map(r => [r.id, r])), [records]);
  const trackOk = (id: string) => !track || (track === 'general' ? trackOf.get(id) === 'general' : !!trackOf.get(id) && trackOf.get(id) !== 'general');
  const rows = all.filter(x => (!from || x.listing.slice(0, 4) >= from) && (!broker || x.brokers.includes(broker)) && trackOk(x.id));
  const net = rows.flatMap(x => (x.netRate == null ? [] : [x.netRate]));
  const rev = rows.flatMap(x => (x.revRate == null ? [] : [x.revRate]));
  const brokers = brokerAccuracy(all.filter(x => (!from || x.listing.slice(0, 4) >= from) && trackOk(x.id)));
  const rcept = (id: string) => { const e = data[id]; return e && !('none' in e) ? e.rcept : ''; };

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>추정 실적 검증</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`증권신고서 추정 손익계산서(AI가 읽음)와 상장 뒤 사업보고서 실적(DART), 단위 억원, ${asOf.slice(5).replace('-', '.')} 수집`}</FitLine>
      </header>
      <p className={k.count} data-testid="scope-note">대상은 기술특례 상장사가 대부분: 일반 상장은 지난 실적으로 공모가를 정해 신고서에 추정 실적이 없음</p>

      <div className={k.sum}>
        <div><span>대조한 회사</span><b>{rows.length}곳</b></div>
        <div><span>매출 달성률 중간값</span><b>{pct(medianOf(rev))}</b></div>
        <div data-testid="es-hit"><span>추정 순이익 달성</span><b>{pct(net.length ? net.filter(v => v >= 1).length / net.length : null)}</b></div>
      </div>

      <FilterBar>
        <FilterGroup label="기간" aria="기간 고르기">
          <select aria-label="시작 연도" className={s.sel} value={from} onChange={e => setFrom(e.target.value)}>
            <option value="">전체</option>
            {years.map(y => <option key={y} value={y}>{y}년 상장부터</option>)}
          </select>
        </FilterGroup>
        <FilterGroup label="상장 트랙" aria="상장 트랙 고르기">
          <select aria-label="상장 트랙" className={s.sel} value={track} onChange={e => setTrack(e.target.value)}>
            <option value="">전체</option>
            <option value="general">일반</option>
            <option value="special">기술특례 등 특례</option>
          </select>
        </FilterGroup>
        <FilterGroup label="대표주관" aria="대표주관 고르기">
          <select aria-label="대표주관" className={s.sel} value={broker} onChange={e => setBroker(e.target.value)}>
            <option value="">전체</option>
            {[...new Set(all.flatMap(x => x.brokers))].sort().map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </FilterGroup>
      </FilterBar>
      {track && <p className={k.count} data-testid="track-note">트랙을 확인한 회사만: 신고서 위험요소를 읽은 회사(2021년 말 이후 상장)와 신고서에 특례 문구가 있는 회사</p>}

      {rows.length === 0 ? <p className={k.none}>대조한 회사가 없습니다. 수집이 끝나면 채워집니다.</p> : (
        <div className={s.scroll}>
          <table className={s.table}>
            <thead><tr><th>회사</th><th>상장일</th><th>대표주관</th><th>트랙</th><th className={s.r}>추정 매출</th><th className={s.r}>실제 매출</th><th className={s.r}>달성률</th><th className={s.r}>추정 순이익</th><th className={s.r}>실제 순이익</th><th className={s.r}>달성률</th><th>원문</th></tr></thead>
            <tbody>{rows.map(x => (
              <tr key={x.id} data-testid={`es-${x.id}`}>
                <td><Link href={`/company/${x.id}/`}><b>{x.name}</b></Link></td>
                <td>{x.listing}</td>
                <td>{x.brokers.join(', ')}</td>
                <td data-testid="est-track" className={recOf.get(x.id) && trackLabel(recOf.get(x.id)!) ? undefined : s.unk}>{(recOf.get(x.id) && trackLabel(recOf.get(x.id)!)) ?? '미확인'}</td>
                <td className={s.r} data-testid="est-rev" title={x.used ? '공모가 산정에 쓴 연도' : '추정은 했지만 공모가 산정에는 안 쓴 연도'}>{eok(x.est.rev)}<small className={s.yr}>{x.year}년 추정{x.used ? '' : ' (참고)'}</small></td>
                <td className={s.r} data-testid="act-rev">{eok(x.act.rev)}<small className={s.yr}>{x.year}년 실적</small></td><td className={`${s.r} ${tone(x.revRate)}`}>{pct(x.revRate)}</td>
                <td className={s.r}>{eok(x.est.net)}</td><td className={s.r}>{eok(x.act.net)}</td><td className={`${s.r} ${tone(x.netRate)}`}>{pct(x.netRate)}</td>
                <td><a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${rcept(x.id)}`} target="_blank" rel="noopener noreferrer">신고서</a>{x.ok ? '' : ' (확인 필요)'}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      )}

      {brokers.length > 0 && (
        <section>
          <h2 className={k.h2}>대표주관별 추정 정확도 <small>3건 이상, 공동 대표주관은 각각 셈</small></h2>
          <div className={s.scroll}>
            <table className={s.table}>
              <thead><tr><th>대표주관</th><th className={s.r}>회사</th><th className={s.r}>매출 달성률 중간값</th><th className={s.r}>순이익 달성률 중간값</th><th className={s.r}>순이익 달성 비율</th></tr></thead>
              <tbody>{brokers.map(b => (
                <tr key={b.broker}><td><b>{b.broker}</b></td><td className={s.r}>{b.count}곳</td><td className={s.r}>{pct(b.revMedian)}</td><td className={s.r}>{pct(b.netMedian)}</td><td className={s.r}>{pct(b.hit)}</td></tr>))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
