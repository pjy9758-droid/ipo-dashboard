'use client';
import { toggle as flip } from '@/lib/pick';
import { PickAll } from './PickAll';
import { byOutcome } from '@/lib/outcome-groups';
import { openYear } from '@/lib/dates';
import { MetaLine } from './MetaLine';
import { Fragment, useEffect, useState } from 'react';
import { ALL_TYPES } from '@/lib/yearly';
import { TYPE_LABEL, fmtYMD } from '@/lib/format';
import type { ListingType } from '@/lib/types';
import { DEFAULT_FOCUS, sortBrokerNames } from '@/lib/brokers';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import { brokerHistory, brokerTable, MAIN_BROKERS, type BrokerRow, type Bucket } from '@/lib/brokers';
import { StackBar, StackLegend } from './StackBar';
import { useUrlState } from '@/lib/url-state';
import s from './brokers.module.css';
import { FilterBar, FilterGroup } from './FilterGroup';
import { PcNote } from './PcNote';
import { FitLine } from './FitLine';
import { BrokerHistory } from './BrokerHistory';
import h from './brokerhistory.module.css';
import { XlsxButton } from './XlsxButton';
import { TableBox } from './TableBox';
import { Roll } from './RollNumber';
import { brokerSheets, typesText } from '@/lib/work-sheets';

const n = (x: number) => (x ? String(x) : '–');
const rankText = (r: { rank: number; tied: boolean }) => `${r.tied ? '공동 ' : ''}${r.rank}위`;

type Kind = 'filed' | 'approved';
type Pick = { broker: string; side: 0 | 1; kind: Kind };
const BUCKET_LABEL: Record<Bucket, string> = { approved: '승인', rejected: '미승인', withdrawn: '철회', pending: '대기' };

function Count({ value, label, open, onClick }: { value: number; label: string; open: boolean; onClick: () => void }) {
  if (!value) return <>{n(0)}</>;
  return (
    <button type="button" className={`${s.countBtn} ${open ? s.countOn : ''}`} aria-expanded={open} aria-label={`${label} ${value}건 종목 보기`} onClick={onClick}>
      <Roll>{n(value)}</Roll>
    </button>
  );
}

function YearCells({ row, home, now, label, open, onPick }: {
  row?: BrokerRow; home: boolean; now: boolean; label: string; open?: Kind; onPick: (k: Kind) => void;
}) {
  const r = row;
  const z = (x: number) => (x ? '' : s.zero);
  return (
    <>
      <td className={`${s.num} ${s.first} ${z(r?.filed ?? 0)}`}><Count value={r?.filed ?? 0} label={`${label} 청구`} open={open === 'filed'} onClick={() => onPick('filed')} />{home && r?.filed ? <small className={s.rank}>{rankText(r.filedRank)}</small> : null}</td>
      <td className={`${s.num} ${s.strong} ${z(r?.approved ?? 0)}`}>
        <Count value={r?.approved ?? 0} label={`${label} 승인`} open={open === 'approved'} onClick={() => onPick('approved')} />
        {home && r?.approved ? <small className={s.rank}>{rankText(r.approvedRank)}</small> : null}
      </td>
      <td className={s.result}>
        <StackBar live parts={[
          { label: '승인', value: r?.approved ?? 0, tone: 'ok' },
          { label: '미승인', value: r?.rejected ?? 0, tone: 'alert' },
          { label: '철회', value: r?.withdrawn ?? 0, tone: 'mid' },
          { label: '대기', value: r?.pending ?? 0, tone: 'light' },
        ]} />
      </td>
      <td className={`${s.rate} ${now ? s.now : ''}`}>
        {r?.approvalRate != null ? (
<b data-testid="rate"><Roll>{Math.round(r.approvalRate * 100)}%</Roll></b>
        ) : <b data-testid="rate" className={s.zero}>–</b>}
      </td>
    </>
  );
}

const FIRST_YEAR = 2016;

/** 증권사별 예비심사 청구·결과. 기본은 전년 / 올해, 두 해를 골라 비교할 수 있다 */
type Sort = { side: 0 | 1; key: 'filed' | 'approved' | 'rate' | 'name'; dir: 'desc' | 'asc' };

export function BrokerBoard({ records, today, asOf }: { records: IpoRecord[]; today: string; asOf: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [types, setTypes] = useUrlState<ListingType[]>('type', ALL_TYPES, { ok: v => v.every(t => ALL_TYPES.includes(t)) });
  const [yearA, setYearA] = useUrlState('y1', openYear(today) - 1, { ok: y => y >= FIRST_YEAR && y <= thisYear });
  const [year, setYear] = useUrlState('y2', openYear(today), { ok: y => y >= FIRST_YEAR && y <= thisYear });
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);
  const prev = brokerTable(records, yearA, types).rows, cur = brokerTable(records, year, types).rows;
  const picker = (label: string, value: number, set: (y: number) => void) => (
    <select aria-label={label} className={s.year} value={value} onChange={e => set(Number(e.target.value))}>
      {years.map(y => <option key={y} value={y}>{y}년</option>)}
    </select>
  );
  const find = (rows: BrokerRow[], b: string) => rows.find(r => r.broker === b);
  const v = (rows: BrokerRow[], b: string, k: 'approved' | 'filed') => find(rows, b)?.[k] ?? 0;
  // 정렬: 처음엔 왼쪽 연도 승인 많은 순. 칸 이름을 누르면 그 칸으로, 한 번 더 누르면 반대로
  const [sort, setSort] = useUrlState<Sort>('sort', { side: 0, key: 'approved', dir: 'desc' }, { keep: true, write: x => `${x.side}.${x.key}.${x.dir}`, read: raw => { const m = raw.match(/^([01])\.(filed|approved|rate|name)\.(asc|desc)$/); return m ? { side: Number(m[1]) as 0 | 1, key: m[2] as Sort['key'], dir: m[3] as Sort['dir'] } : undefined; } });
  const val = (b: string, x: Sort) => x.key === 'name' ? 0 : x.key === 'rate' ? (find(x.side ? cur : prev, b)?.approvalRate ?? -1) : v(x.side ? cur : prev, b, x.key);
  const sorted = [...new Set([...MAIN_BROKERS, ...prev.map(r => r.broker), ...cur.map(r => r.broker)])]
    .sort((a, b) => {
      const d = sort.dir === 'desc' ? 1 : -1;
      if (sort.key === 'name') return sort.dir === 'asc' ? a.localeCompare(b, 'ko') : b.localeCompare(a, 'ko');
      // 같으면 왼쪽 승인 → 왼쪽 청구 → 오른쪽 승인 → 오른쪽 청구 → 이름
      return d * (val(b, sort) - val(a, sort)) || v(prev, b, 'approved') - v(prev, a, 'approved') || v(prev, b, 'filed') - v(prev, a, 'filed')
        || v(cur, b, 'approved') - v(cur, a, 'approved') || v(cur, b, 'filed') - v(cur, a, 'filed') || a.localeCompare(b, 'ko');
    });
  const sortBy = (side: 0 | 1, key: Sort['key']) => setSort(x => x.side === side && x.key === key
    ? { ...x, dir: x.dir === 'desc' ? 'asc' : 'desc' } : { side, key, dir: key === 'name' ? 'asc' : 'desc' });
  // 빈칸뿐인 줄 접기: 주요 증권사가 아니고, 두 해 합쳐 청구 1건 이하이며 승인이 없는 곳
  const small = (b: string) => !MAIN_BROKERS.includes(b) && v(prev, b, 'filed') + v(cur, b, 'filed') <= 1 && v(prev, b, 'approved') + v(cur, b, 'approved') === 0;
  const [showSmall, setShowSmall] = useState(false);
  const folded = sorted.filter(small);
  const brokers = showSmall ? sorted : sorted.filter(b => !small(b));
  const yy = (y: number) => String(y).slice(2);
  // 강조할 증권사: 처음엔 강조 없음. '강조 안 함'을 고르면 표 1위를 제목에 쓰고 줄은 강조하지 않는다
  const [focus, setFocus] = useUrlState('focus', DEFAULT_FOCUS);
  const head1 = focus || brokers[0], none = !prev.length && !cur.length;   // 고른 조건에 맞는 청구가 하나도 없음
  const [pick, setPick] = useState<Pick | null>(null);
  const [hist, setHist] = useUrlState('broker', '', { keep: true });   // 이름을 눌러 심사 이력을 펼친 증권사
  // 상세는 한 번에 하나만: 건수를 누르면 이력이, 이름을 누르면 종목 목록이 닫힌다
  const toggle = (broker: string, side: 0 | 1, kind: Kind) => {
    setHist(''); setPick(p => (p && p.broker === broker && p.side === side && p.kind === kind ? null : { broker, side, kind }));
  };
  const showHist = (broker: string) => { setPick(null); setHist(hist === broker ? '' : broker); };
  // 빈 곳을 누르면 닫는다. 누를 수 있는 것과 상세 안쪽은 빈 곳이 아니고, 글자를 긁어 고른 것도 누른 것으로 치지 않는다
  const opened = !!pick || !!hist;
  useEffect(() => {
    if (!opened) return;
    const close = (e: MouseEvent) => {
      if ((e.target as Element).closest?.('a, button, select, input, label, [data-detail]') || window.getSelection()?.toString()) return;
      setPick(null); setHist('');
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [opened, setHist]);
  // 휴대폰에선 연도 줄을 숨기고 칸 이름에 연도를 붙인다 (청구·승인만 남김)
  const sortTh = (side: 0 | 1, key: Sort['key'], label: string, y: number | null, className?: string) => {
    const on = sort.key === key && (key === 'name' || sort.side === side);
    return (
      <th className={className} aria-label={y != null ? `${yy(y)}년 ${label}` : label} aria-sort={on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
        <button type="button" aria-label={y != null ? `${yy(y)}년 ${label}` : label} className={`${s.sortBtn} ${on ? s.sortOn : ''}`} onClick={() => sortBy(side, key)}>
          {y != null && <span className={key === 'rate' ? s.srOnly : s.yTag}>{yy(y)}년 </span>}{label}
          <span aria-hidden="true" className={s.arrow}>{on ? (sort.dir === 'desc' ? '▼' : '▲') : ''}</span>
        </button>
      </th>
    );
  };
  const head = (y: number, side: 0 | 1) => (
    <>{sortTh(side, 'filed', '청구', y, s.first)}{sortTh(side, 'approved', '승인', y)}<th className={s.resultH}>심사 결과</th>{sortTh(side, 'rate', '승인율', y, s.rateH)}</>
  );
  const sortText = sort.key === 'name' ? `증권사 가나다 순${sort.dir === 'desc' ? '(역순)' : ''}`
    : `${yy(sort.side ? year : yearA)}년 ${{ filed: '청구', approved: '승인', rate: '승인율' }[sort.key]} ${sort.key === 'rate' ? (sort.dir === 'desc' ? '높은' : '낮은') : (sort.dir === 'desc' ? '많은' : '적은')} 순`;
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        {/* 두 해를 '건수(순위)'로 나란히. 휴대폰에서 줄이 바뀌면 연도 단위로 */}
        {none ? <FitLine>증권사별 심사 청구 순위</FitLine> : <FitLine>{head1} {[[yearA, prev], [year, cur]].map(([y, rows], i) => { const r = find(rows as BrokerRow[], head1); return (
          <span key={i} className={s.yearPart} data-testid={i ? 'home-badge' : undefined}><span className={i ? s.hl : undefined}>{yy(y as number)}년 승인 {r?.approved ?? 0}건</span>{r?.approved ? `(${rankText(r.approvedRank)})` : ''}{i ? '' : ', '}</span>
        ); })}</FitLine>}
        <FitLine as="p" className={s.sub} min={11}>증권사별 예비심사 청구·심사 결과, {sortText} (칸 이름을 누르면 정렬, 증권사를 누르면 지난 결과)</FitLine>
        <XlsxButton title="심사 청구 순위" asOf={asOf} note={[['비교 연도', `${yearA}년, ${year}년`], ['상장 유형', typesText(types)], ['정렬', sortText]]}
          sheets={() => brokerSheets({ names: sorted, years: [{ year: yearA, rows: prev }, { year, rows: cur }], ...(hist ? { history: { broker: hist, ...brokerHistory(records, hist, FIRST_YEAR, thisYear, types) } } : {}) })} />
      </header>
      <PcNote>휴대폰에서는 두 연도의 청구·승인 건수만 보여 줍니다. 심사 결과 막대와 승인율은 PC 화면에서 볼 수 있습니다.</PcNote>
      <FilterBar>
        <FilterGroup label="연도" aria="비교 연도">
          {picker('비교 연도 1', yearA, setYearA)}<span className={s.pickWord}>과</span>{picker('비교 연도 2', year, setYear)}<span className={s.pickWord}>비교</span>
        </FilterGroup>
        <FilterGroup label="강조" aria="강조할 증권사 고르기">
          <select aria-label="강조할 증권사" className={s.year} value={focus} onChange={e => setFocus(e.target.value)}>
            <option value="">강조 안 함</option>
            {sortBrokerNames(brokers).map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </FilterGroup>
        <FilterGroup label="유형" aria="셀 상장 유형">
          <span className={s.types} data-testid="broker-types"><PickAll label="유형" all={ALL_TYPES} cur={types} onPick={setTypes} />{ALL_TYPES.map(t => <button key={t} type="button" data-check="filter" aria-pressed={types.includes(t)}
            onClick={() => setTypes(flip(ALL_TYPES, types, t))}>{TYPE_LABEL[t]}</button>)}</span>
        </FilterGroup>
      </FilterBar>
      {none ? <p className={s.empty}>{types.length ? '고른 연도와 유형에 맞는 청구 없음' : '상장 유형을 하나 이상 고르면 순위가 나옵니다'}</p> : <div data-box="">
      <div className={s.legendRow}>
        <StackLegend items={[{ label: '승인', tone: 'ok' }, { label: '미승인', tone: 'alert' }, { label: '철회', tone: 'mid' }, { label: '대기', tone: 'light' }]} />
      </div>
      <TableBox className={s.scroll}>
        <table className={s.table}>
          <thead>
            <tr className={s.years}>
              <th rowSpan={2} className={s.idx} />{(() => { const th = sortTh(0, 'name', '증권사', null, s.broker); return <th {...th.props} rowSpan={2} />; })()}
              <th colSpan={4} className={s.first}>{yy(yearA)}년 누적</th>
              <th rowSpan={2} className={s.gap} aria-hidden="true" />
              <th colSpan={4} className={`${s.first} ${s.cur}`}>{yy(year)}년 누적</th>
            </tr>
            <tr className={s.cols}>{head(yearA, 0)}{head(year, 1)}</tr>
          </thead>
          <tbody>
            {brokers.map((b, i) => {
              const op = pick?.broker === b ? pick : null;
              const opRow = op ? find(op.side === 0 ? prev : cur, b) : undefined;
              const picked = (opRow?.companies ?? []).filter(c => op?.kind === 'filed' || c.bucket === 'approved').reverse();   // 1월부터
              return (
                <Fragment key={b}>
                  <tr data-testid={`row-${b}`} className={b === focus ? s.home : ''}>
                    <td className={s.idx}>{i + 1}</td>
                    <th className={s.broker}><button type="button" className={h.name} aria-label={`${b} 심사 이력 보기`} aria-expanded={hist === b} data-cursor="심사 이력 보기" onClick={() => showHist(b)}>{b}</button></th>
                    <YearCells row={find(prev, b)} home={b === focus} now={false} label={`${yy(yearA)}년`}
                      open={op?.side === 0 ? op.kind : undefined} onPick={k => toggle(b, 0, k)} />
                    <td className={s.gap} data-gap="1" aria-hidden="true" />
                    <YearCells row={find(cur, b)} home={b === focus} now label={`${yy(year)}년`}
                      open={op?.side === 1 ? op.kind : undefined} onPick={k => toggle(b, 1, k)} />
                  </tr>
                  {hist === b && <tr className={s.picksRow} data-detail=""><td colSpan={11}><BrokerHistory records={records} broker={b} types={types} from={FIRST_YEAR} to={thisYear} /></td></tr>}
                  {op && (
                    <tr className={s.picksRow} data-detail="">
                      <td />
                      <td colSpan={10} data-testid={`picks-${b}`}>
                        <p className={s.picksHead}>{b}, {yy(op.side === 0 ? yearA : year)}년 {op.kind === 'filed' ? '청구' : '승인'} {picked.length}건</p>
                        {byOutcome(picked, c => c.bucket).map(g => (
                          <section key={g.label} className={h.group}>
                            {op.kind === 'filed' && <h4>{g.label} {g.rows.length}건</h4>}
                            <ul className={s.picks}>
                              {g.rows.map(c => (
                                <li key={c.id}>
                                  <Link href={`/company/${c.id}/`}>{c.name}</Link>
                                  <MetaLine parts={[c.market, `${fmtYMD(c.filed)} 청구`, c.track, <em key="b" className={s[`b_${c.bucket}`]}>{BUCKET_LABEL[c.bucket]}</em>]} />
                                </li>
                              ))}
                            </ul>
                          </section>))}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {folded.length > 0 && (
          <button type="button" className={s.more} onClick={() => setShowSmall(x => !x)}>
            {showSmall ? '접기' : `청구 1건 이하 증권사 ${folded.length}곳 더 보기`}
          </button>
        )}
      </TableBox>
      </div>}
      <p className={s.note}>
        KIND 상장예비심사기업 기준({fmtYMD(asOf)}), 청구일이 속한 해로 집계, 위에서 고른 상장 유형만 셈 ·
        공동주관은 각 증권사에 하나씩, 이름이 바뀐 증권사의 옛 이름은 지금 회사로 합산, 공모철회·상장철회·승인효력기간만료는 심사 승인으로 셈, “–”는 0건, 승인율은 대기 제외
      </p>
    </main>
  );
}
