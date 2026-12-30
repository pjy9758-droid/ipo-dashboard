'use client';
import { fmtYMD, trackLabel } from '@/lib/format';
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { estimateRows, brokerAccuracy, lossText, medianOf, type EstimatesFile, type Figures, type EstimateRow } from '@/lib/estimates';
import { leadBrokers, sortBrokerNames } from '@/lib/brokers';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';
import { estimateSheets } from '@/lib/work-sheets';
import { FilterBar, FilterGroup } from './FilterGroup';
import { useUrlState, sortParam } from '@/lib/url-state';
import s from './listings.module.css';
import k from './risks.module.css';
import { Roll } from './RollNumber';

const nameKey = (x: string) => x.replace(/\s/g, '').toLowerCase();
const eok = (mil: number | null) => (mil == null ? '—' : `${Math.round(mil / 100).toLocaleString('ko-KR')}억`);
const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const tone = (x: number | null) => (x == null ? '' : x >= 1 ? s.up : s.down);

/** 추정 실적 vs 실제 실적: 신고서 추정 손익과 상장 뒤 사업보고서 실적, 주관사별 달성률 */
/** 실적이 아직 없는 추정 연도: 다음 해 3월 사업보고서가 나와야 대조할 수 있다 */
function waitText(year: string, asOf: string): string {
  const due = `${Number(year) + 1}-03-31`;
  return due >= asOf ? `${Number(year) + 1}년 3월 사업보고서 뒤 확인` : '실적 미수집';
}

type SortKey = 'name' | 'listing' | 'broker' | 'track' | 'estRev' | 'actRev' | 'revRate' | 'estNet' | 'actNet' | 'netRate';
const TEXT_KEYS: SortKey[] = ['name', 'broker', 'track'];   // 글자 칸은 처음 누르면 가나다순, 숫자 칸은 큰 값부터

export function EstimatesBoard({ records, data, asOf }: { records: IpoRecord[]; data: EstimatesFile['byId']; asOf: string }) {
  const all = useMemo(() => estimateRows(records, data, r => leadBrokers(r).length ? leadBrokers(r) : r.offer.underwriters), [records, data]);
  const years = [...new Set(all.map(x => x.listing.slice(0, 4)))].sort();
  const [from, setFrom] = useUrlState('since', '');
  const [open, setOpen] = useState<Set<string>>(new Set());   // 다른 추정 연도를 펼친 회사
  const toggle = (id: string) => setOpen(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const [broker, setBroker] = useUrlState('broker', '');
  const [track, setTrack] = useUrlState('track', '');
  const [q, setQ] = useUrlState('q', ''), find = nameKey(q);   // 검색하는 동안에는 다른 조건과 상관없이 모든 회사에서 찾는다
  const trackOf = useMemo(() => new Map(records.map(r => [r.id, r.track])), [records]);
  const recOf = useMemo(() => new Map(records.map(r => [r.id, r])), [records]);
  const trackOk = (id: string) => !track || (track === 'general' ? trackOf.get(id) === 'general' : !!trackOf.get(id) && trackOf.get(id) !== 'general');
  const [sort, setSort] = useUrlState<{ key: SortKey; dir: 'asc' | 'desc' }>('sort', { key: 'listing', dir: 'desc' }, { ...sortParam(), keep: true });
  const trackText = (id: string) => (recOf.get(id) && trackLabel(recOf.get(id)!)) ?? '';
  const val = (x: EstimateRow, key: SortKey): string | number | null => ({
    name: x.name, listing: x.listing, broker: x.brokers.join(', '), track: trackText(x.id) || null,
    estRev: x.est.rev, actRev: x.act.rev, revRate: x.revRate, estNet: x.est.net, actNet: x.act.net, netRate: x.netRate,
  })[key] ?? null;
  const rows = all.filter(x => find ? nameKey(x.name).includes(find) : (!from || x.listing.slice(0, 4) >= from) && (!broker || x.brokers.includes(broker)) && trackOk(x.id))
    .sort((a, b) => {
      const va = val(a, sort.key), vb = val(b, sort.key);
      if (va == null || vb == null) return va == null && vb == null ? 0 : va == null ? 1 : -1;   // 빈 값은 늘 아래
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'ko');
      return sort.dir === 'asc' ? c : -c;
    });
  const sortBy = (key: SortKey) => setSort(p => (p.key === key ? { key, dir: p.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: TEXT_KEYS.includes(key) ? 'asc' : 'desc' }));
  const th = (key: SortKey, label: string, aria = label, right = false, cls = '') => {
    const on = sort.key === key;
    return (
      <th className={right ? s.r : cls || undefined} aria-sort={on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
        <button type="button" aria-label={aria} className={`${k.sortBtn} ${on ? k.sortOn : ''}`} onClick={() => sortBy(key)}>{label}<span aria-hidden="true" className={k.arrow}>{on ? (sort.dir === 'desc' ? '▼' : '▲') : ''}</span></button>
        {key === 'name' && <button type="button" aria-label="상장일로 정렬" className={`${k.sortBtn} ${k.phOnly} ${sort.key === 'listing' ? k.sortOn : ''}`} onClick={() => sortBy('listing')}>상장일<span aria-hidden="true" className={k.arrow}>{sort.key === 'listing' ? (sort.dir === 'desc' ? '▼' : '▲') : ''}</span></button>}
      </th>
    );
  };
  const net = rows.flatMap(x => (x.netRate == null ? [] : [x.netRate]));
  const rev = rows.flatMap(x => (x.revRate == null ? [] : [x.revRate]));
  const brokers = brokerAccuracy(all.filter(x => (!from || x.listing.slice(0, 4) >= from) && trackOk(x.id)));
  const rcept = (id: string) => { const e = data[id]; return e && !('none' in e) ? e.rcept : ''; };

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>추정 실적 검증</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`증권신고서 추정 손익계산서(AI가 읽음)와 상장 뒤 사업보고서 실적(DART), 단위 억원, ${fmtYMD(asOf)} 수집`}</FitLine>
        <XlsxButton title="추정 실적 검증" asOf={asOf} note={find ? [['검색어', q.trim()]] : [['기간', from ? `${from}년 상장부터` : '전체'], ['상장 트랙', track === 'general' ? '일반' : track ? '기술특례 등 특례' : '전체'], ['대표주관', broker || '전체']]}
          sheets={() => estimateSheets({ rows, trackOf: trackText, brokers })} />
      </header>
      <p className={k.count} data-testid="scope-note">대상은 기술특례 상장사가 대부분: 일반 상장은 지난 실적으로 공모가를 정해 신고서에 추정 실적이 없음</p>

      <div data-box="" className={k.sum}><Roll>
        <div><span>대조한 회사</span><b>{rows.length}곳</b></div>
        <div><span>{find && rows.length === 1 ? '매출 달성률' : '매출 달성률 중간값'}</span><b>{pct(medianOf(rev))}</b></div>
        <div data-testid="es-hit"><span>추정 순이익 달성</span><b>{find && rows.length === 1 && net.length ? (net[0] >= 1 ? '달성' : '미달') : pct(net.length ? net.filter(v => v >= 1).length / net.length : null)}</b></div></Roll>
      </div>

      <FilterBar>
        <FilterGroup label="회사" aria="회사명으로 찾기"><input type="search" aria-label="회사명 검색" className={s.search} placeholder="회사명 검색" value={q} onChange={e => setQ(e.target.value)} /></FilterGroup>
        <FilterGroup label="기간" aria="기간 고르기">
          <select aria-label="시작 연도" className={s.sel} value={from} onChange={e => { setQ(''); setFrom(e.target.value); }}>
            <option value="">전체</option>
            {years.map(y => <option key={y} value={y}>{y}년 상장부터</option>)}
          </select>
        </FilterGroup>
        <FilterGroup label="상장 트랙" aria="상장 트랙 고르기">
          <select aria-label="상장 트랙" className={s.sel} value={track} onChange={e => { setQ(''); setTrack(e.target.value); }}>
            <option value="">전체</option>
            <option value="general">일반</option>
            <option value="special">기술특례 등 특례</option>
          </select>
        </FilterGroup>
        <FilterGroup label="대표주관" aria="대표주관 고르기">
          <select aria-label="대표주관" className={s.sel} value={broker} onChange={e => { setQ(''); setBroker(e.target.value); }}>
            <option value="">전체</option>
            {sortBrokerNames(new Set(all.flatMap(x => x.brokers))).map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </FilterGroup>
      </FilterBar>
      {track && <p className={k.count} data-testid="track-note">트랙을 확인한 회사만: 신고서 위험요소를 읽은 회사(2021년 말 이후 상장)와 신고서에 특례 문구가 있는 회사</p>}

      {rows.length === 0 ? <p className={k.none}>{find ? `‘${q.trim()}’ 검색 결과가 없습니다. 신고서에 추정 실적이 있고 상장 뒤 실적이 나온 회사만 나옵니다.` : '대조한 회사가 없습니다. 수집이 끝나면 채워집니다.'}</p> : (
        <div data-box=""><div className={`${s.scroll} ${k.estBox}`}>
          <table className={`${s.table} ${k.est}`}>
            <thead><tr>{th('name', '회사')}{th('listing', '상장일', '상장일', false, k.phHide)}{th('broker', '대표주관', '대표주관', false, k.phHide)}{th('track', '트랙', '트랙', false, k.phHide)}{th('estRev', '추정 매출', '추정 매출', true)}{th('actRev', '실제 매출', '실제 매출', true)}{th('revRate', '달성률', '매출 달성률', true)}{th('estNet', '추정 순이익', '추정 순이익', true)}{th('actNet', '실제 순이익', '실제 순이익', true)}{th('netRate', '달성률', '순이익 달성률', true)}<th>원문</th></tr></thead>
            <tbody>{rows.map(x => {
              // 접혀 있으면 대표 연도 한 줄, 펼치면 모든 추정 연도를 오래된 해부터 (첫 해는 회사 줄에)
              const me = { year: x.year, used: x.used, est: x.est, act: x.act as Figures | null, revRate: x.revRate, netRate: x.netRate };
              const seq = open.has(x.id) ? [me, ...x.others].sort((p, q) => p.year.localeCompare(q.year, 'ko')) : [me];
              const cells = (y: typeof me, first: boolean) => <>
                <td className={s.r} data-testid={first ? 'est-rev' : undefined} title={y.used ? '공모가 산정에 쓴 연도' : '추정은 했지만 공모가 산정에는 안 쓴 연도'}>{eok(y.est.rev)}<small className={s.yr}><i className={k.cent}>{y.year.slice(0, 2)}</i>{y.year.slice(2)}년 추정</small></td>
                {y.act ? <>
                  <td className={s.r} data-testid={first ? 'act-rev' : undefined}>{eok(y.act.rev)}<small className={s.yr}><i className={k.cent}>{y.year.slice(0, 2)}</i>{y.year.slice(2)}년 실적</small></td><td className={`${s.r} ${tone(y.revRate)}`}>{pct(y.revRate)}</td>
                  <td className={s.r}>{eok(y.est.net)}</td><td className={s.r}>{eok(y.act.net)}</td><td className={`${s.r} ${tone(y.netRate)}`} title={lossText(y.netRate) ? '흑자를 추정했지만 실제로는 순손실' : undefined}>{lossText(y.netRate) ?? pct(y.netRate)}</td>
                </> : <>
                  <td colSpan={2} className={k.wait}>{waitText(y.year, asOf)}</td>
                  <td className={s.r}>{eok(y.est.net)}</td><td colSpan={2} />
                </>}
              </>;
              return (<Fragment key={x.id}>
              <tr data-testid={`es-${x.id}`}>
                <td><Link href={`/company/${x.id}/`}><b>{x.name}</b></Link><small className={k.phMeta} data-testid="es-meta"><span>{fmtYMD(x.listing)}</span><span>{x.brokers.join(', ')}</span><span>{trackText(x.id) || '트랙 미확인'}</span></small>{x.others.length > 0 && <button type="button" className={k.yrBtn} aria-expanded={open.has(x.id)} onClick={() => toggle(x.id)}>다른 연도 {x.others.length}개</button>}</td>
                <td className={k.phHide}>{fmtYMD(x.listing)}</td>
                <td className={k.phHide}>{x.brokers.join(', ')}</td>
                <td data-testid="est-track" className={recOf.get(x.id) && trackLabel(recOf.get(x.id)!) ? k.phHide : `${s.unk} ${k.phHide}`}>{(recOf.get(x.id) && trackLabel(recOf.get(x.id)!)) ?? '미확인'}</td>
                {cells(seq[0], true)}
                <td><a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${rcept(x.id)}`} target="_blank" rel="noopener noreferrer">신고서</a>{x.ok ? '' : ' (확인 필요)'}</td>
              </tr>
              {seq.slice(1).map(o => (
                <tr key={o.year} className={k.sub} data-testid={`es-${x.id}-${o.year}`}>
                  <td /><td className={k.phHide} /><td className={k.phHide} /><td className={k.phHide} />
                  {cells(o, false)}
                  <td />
                </tr>))}
            </Fragment>);
            })}
            </tbody>
          </table>
        </div></div>
      )}

      {!find && brokers.length > 0 && (
        <section data-box="">
          <h2 className={k.h2}>대표주관별 추정 정확도 <small>3건 이상, 공동 대표주관은 각각 셈</small></h2>
          <div className={s.scroll}>
            <table className={s.table}>
              <thead><tr><th>대표주관</th><th className={s.r}>회사</th><th className={s.r}>매출 달성률 중간값</th><th className={s.r}>순이익 달성률 중간값</th><th className={s.r}>순이익 달성 비율</th></tr></thead>
              <tbody><Roll>{brokers.map(b => (
                <tr key={b.broker}><td><b>{b.broker}</b></td><td className={s.r}>{b.count}곳</td><td className={s.r}>{pct(b.revMedian)}</td><td className={s.r} title={lossText(b.netMedian) ? '회사의 절반 이상이 흑자를 추정하고 적자를 냄' : undefined}>{lossText(b.netMedian) ?? pct(b.netMedian)}</td><td className={s.r}>{pct(b.hit)}</td></tr>))}
              </Roll></tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
