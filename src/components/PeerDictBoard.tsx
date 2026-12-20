'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord } from '@/lib/types';
import type { AiPeers } from '@/lib/ai-peers';
import { peerDictionary, exclusionReasons, type PeerEntry } from '@/lib/peer-dict';
import { FilterBar, FilterGroup } from './FilterGroup';
import { FitLine } from './FitLine';
import s from './listings.module.css';
import p from './peerdict.module.css';

const SHOW = 30;   // 처음엔 많이 쓰인 30곳만, 더 보기로 전체
const x2 = (n: number) => String(Number(n.toFixed(2)));

/** 방법별 배수 범위: 'PER 18.99~40.96배' */
function ranges(e: PeerEntry): string {
  const by = new Map<string, number[]>();
  for (const u of e.uses) if (u.method && u.multiple != null) by.set(u.method, [...(by.get(u.method) ?? []), u.multiple]);
  return [...by.entries()].map(([m, xs]) => { const lo = Math.min(...xs), hi = Math.max(...xs); return `${m} ${lo === hi ? x2(lo) : `${x2(lo)}~${x2(hi)}`}배`; }).join(', ');
}

/** 비교회사 사전: 증권신고서에 적힌 비교회사가 어느 공모에 몇 번, 어떤 배수로 쓰였나 + 기준에서 빠진 후보의 사유 */
export function PeerDictBoard({ peers, records, asOf }: { peers: Record<string, AiPeers>; records: IpoRecord[]; asOf: string }) {
  const all = useMemo(() => peerDictionary(peers, records), [peers, records]);
  const reasons = useMemo(() => exclusionReasons(peers, records), [peers, records]);
  const methods = useMemo(() => [...new Set(all.flatMap(e => e.methods))].sort(), [all]);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [more, setMore] = useState(false);
  const rows = all.filter(e => (!q.trim() || e.name.includes(q.trim()) || e.uses.some(u => u.company.includes(q.trim())))
    && (!picked.length || e.uses.some(u => picked.includes(u.method))));
  const shown = more || q ? rows : rows.slice(0, SHOW);
  const offerings = Object.keys(peers).filter(id => records.some(r => r.id === id)).length;

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>비교회사 사전</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`증권신고서 공모가 산정에 쓰인 비교회사, 공모 ${offerings}곳에서 ${all.length}개사, ${asOf.slice(5).replace('-', '.')} 기준`}</FitLine>
      </header>
      <p className={p.wip} data-testid="peers-wip">업데이트 중: 2025년 이후 공모부터 모았고, 더 이전 공모와 항목을 늘려 가는 중입니다. 명단은 신고서 원문과 대조해 확인된 것만 싣습니다.</p>

      <FilterBar>
        <FilterGroup label="검색">
          <input aria-label="비교회사·공모회사 검색" className={s.search} placeholder="비교회사·공모회사" value={q} onChange={e => setQ(e.target.value)} />
        </FilterGroup>
        {methods.length > 1 && <FilterGroup label="방법" aria="평가 방법">
          {methods.map(m => <button key={m} type="button" data-check="filter" aria-pressed={picked.includes(m)} onClick={() => setPicked(picked.includes(m) ? picked.filter(x => x !== m) : [...picked, m])}>{m}</button>)}
        </FilterGroup>}
      </FilterBar>

      {rows.length === 0 ? <p className={s.empty}>맞는 비교회사 없음</p> : (
        <div className={s.scroll}>
          <table className={`${s.table} ${p.dict}`}>
            <thead><tr><th>비교회사</th><th className={s.r}>쓰인 공모</th><th>배수 범위</th><th>쓰인 곳 (최근 순)</th></tr></thead>
            <tbody>{shown.map(e => (
              <tr key={e.name} data-testid="peer-row">
                <td className={s.name}><b data-testid="peer-name">{e.name}</b>{e.foreign && <small className={p.foreign}>해외</small>}</td>
                <td className={s.r}>{e.count}건</td>
                <td>{ranges(e) || '-'}</td>
                <td className={p.uses}>{e.uses.map((u, i) => <span key={u.id}>{i > 0 && ', '}<Link href={`/company/${u.id}/`}>{u.company}</Link></span>)}</td>
              </tr>))}</tbody>
          </table>
        </div>)}
      {!more && !q && rows.length > SHOW && <button type="button" className={p.more} onClick={() => setMore(true)}>전체 {rows.length}개사 보기</button>}

      {reasons.length > 0 && (
        <section className={p.ex} data-testid="excluded">
          <h2>기준에서 빠진 후보와 사유</h2>
          <p className={p.exSub}>신고서가 비교회사 후보에서 뺀 회사와 그 이유를 사유별로 묶었습니다. 새 공모의 비교회사 선정 논리를 쓸 때 참고할 수 있습니다.</p>
          {reasons.map(g => (
            <details key={g.kind} data-testid="reason-group">
              <summary>{g.kind} {g.items.length}건</summary>
              <ul>{g.items.map((x, i) => <li key={`${x.id}-${x.name}-${i}`}><Link href={`/company/${x.id}/`}>{x.company}</Link>: <b>{x.name}</b> {x.reason}</li>)}</ul>
            </details>
          ))}
        </section>
      )}
      <p className={s.note}>배수는 각 공모가 실제로 적용한 평균 배수입니다 (비교회사 한 곳의 배수가 아님). 명단은 Claude가 증권신고서에서 뽑고 원문 대조로 확인했으며, 사유 묶음은 글자 규칙으로 나눈 것이라 일부 섞일 수 있습니다.</p>
    </main>
  );
}
