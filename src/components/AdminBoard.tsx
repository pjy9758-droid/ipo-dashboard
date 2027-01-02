'use client';
import { fmtYMD } from '@/lib/format';
import { pageRows } from '@/lib/page-names';
import { chatEndpoint } from '@/lib/chat-endpoint';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { decryptJson, type AdminPack } from '@/lib/admin-crypto';
import type { AdminStats } from '@/lib/admin-stats';
import s from './admin.module.css';
import { countedVisitors, type CountedVisits } from '@/lib/visits';
import { FitLine } from './FitLine';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

interface Run { createdAt: string; event: string; status: string; conclusion: string; minutes?: number }
interface Visitors { daily: { date: string; views: number; visits: number; exact?: true }[]; pages: { path: string; views: number }[]; devices: { type: string; views: number }[]; since?: string }
interface ChatUsage { month: string; questions: number; costUsd: number; avgUsd: number; refused: number; refusals: { day: string; kind: string }[] }
interface Sample { at: string; companies: number; values: number; bad: { name: string; what: string }[]; unread: number }
interface Payload { builtAt: string; stats: AdminStats; runs?: Run[]; samples?: Sample[]; visitors?: Visitors | { error: string }; chat?: ChatUsage | { error: string } }
const KIND_LABEL: Record<string, string> = { dev: '개발 요청', advice: '투자 권유', offtopic: 'IPO 무관' };

const TYPE: Record<string, string> = { general: '일반', spac: '스팩', spac_merger: '스팩합병', reit: '리츠', transfer: '이전상장', relisting: '재상장' };
const EVENT: Record<string, string> = { schedule: '예약', workflow_dispatch: '제시간·수동', push: '배포만' };
const DEVICE: Record<string, string> = { desktop: 'PC', mobile: '휴대폰', tablet: '태블릿' };
/** 한국 시간 '12.22 16:42' (분까지) */
const kst = (iso: string) => { const t = new Date(Date.parse(iso) + 9 * 3600_000).toISOString(); return `${Number(t.slice(5, 7))}.${t.slice(8, 10)} ${t.slice(11, 16)}`; };
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const md = (d: string) => `${Number(d.slice(5, 7))}.${d.slice(8, 10)}`;
const result = (r: Run) => r.status !== 'completed' ? '진행 중' : r.conclusion === 'success' ? '성공' : r.conclusion === 'cancelled' ? '취소' : '실패';

const hex = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
interface Report { at: string; page: string; text: string; contact?: string }

/** 사이트 바닥글 '오류 제보'로 들어온 글. 채팅 서버에서 관리자 키(비밀번호로 만든 값)로만 받는다 */
function ReportsBox({ pw }: { pw: string }) {
  const [list, setList] = useState<{ items: Report[]; unread: number } | null | 'err'>(null);
  const [base, setBase] = useState<{ url: string; key: string }>();
  useEffect(() => {
    let live = true;
    (async () => {
      const url = await chatEndpoint();
      if (!url) { if (live) setList('err'); return; }
      const key = await hex(`${pw}:chat-stats`);
      setBase({ url, key });
      const r = await fetch(`${url}/reports`, { headers: { 'x-stats-key': key }, cache: 'no-store' });
      const x = r.ok ? await r.json() as { items: Report[]; unread: number } : null;
      if (live) setList(Array.isArray(x?.items) ? x : 'err');
    })().catch(() => live && setList('err'));
    return () => { live = false; };
  }, [pw]);
  const readAll = async () => {
    if (!base || !list || list === 'err') return;
    const r = await fetch(`${base.url}/reports/read`, { method: 'POST', headers: { 'x-stats-key': base.key } });
    if (r.ok) setList({ ...list, unread: 0 });
  };
  return (
    <section data-box="" className={s.sec} data-testid="admin-reports">
      <h2>오류 제보·건의사항 {list && list !== 'err' && <small>{list.items.length}건, 안 읽음 {list.unread}건</small>}
        {list && list !== 'err' && list.unread > 0 && <button type="button" className={s.readAll} onClick={readAll}>모두 읽음</button>}</h2>
      {list === null ? <p className={s.muted}>불러오는 중</p> : list === 'err' ? <p className={s.muted}>제보를 불러오지 못했습니다. 채팅 서버 배포와 ADMIN_PASSWORD를 확인하십시오.</p>
        : list.items.length === 0 ? <p className={s.muted}>아직 없음</p> : (
        <table className={`${s.table} ${s.reports}`}><thead><tr><th>받은 때</th><th>페이지</th><th>내용</th><th>연락처</th></tr></thead>
          <tbody>{list.items.slice(0, 100).map((x, i) => (
            <tr key={x.at + i} data-testid={i < list.unread ? 'report-new' : undefined} className={i < list.unread ? s.newRow : undefined}>
              <td className={s.when}>{kst(x.at)}</td><td className={s.when}><Link href={x.page || '/'}>{pageRows([{ path: x.page || '/', views: 1 }])[0].name}</Link></td><td className={s.reportText}>{x.text}</td><td>{x.contact ?? ''}</td>
            </tr>))}</tbody></table>)}
    </section>
  );
}

/** 시바 장애물 넘기 1위의 한마디. 누구나 보는 글이라 여기서 내릴 수 있다 */
function SayBox({ pw }: { pw: string }) {
  const [say, setSay] = useState(''), [note, setNote] = useState('');
  useEffect(() => {
    let live = true;
    (async () => { const url = await chatEndpoint(); if (!url) return; const r = await fetch(`${url}/shiba/run`, { cache: 'no-store' }); const x = r.ok ? await r.json() as { say?: string } : {}; if (live) setSay(x.say ?? ''); })().catch(() => {});
    return () => { live = false; };
  }, []);
  const clear = async () => {
    try { const r = await fetch(`${await chatEndpoint()}/shiba/run/say/clear`, { method: 'POST', headers: { 'x-stats-key': await hex(`${pw}:chat-stats`) } }); if (!r.ok) throw 0; setSay(''); setNote('내렸습니다. 이 글을 쓴 사람은 오늘 다시 쓸 수 없습니다.'); }
    catch { setNote('내리지 못했습니다. 잠시 뒤 다시 눌러 주십시오.'); }
  };
  return (
    <section data-box="" className={s.sec} data-testid="admin-say">
      <h2>시바 게임 1위 한마디</h2>
      {say && <p>“{say}”<button type="button" className={s.readAll} onClick={clear}>내리기</button></p>}
      {(note || !say) && <p className={s.muted}>{note || '오늘은 아직 없음'}</p>}
    </section>
  );
}

export function AdminBoard() {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [data, setData] = useState<Payload>();
  const [counted, setCounted] = useState<ReturnType<typeof countedVisitors>>();
  // 방문자: 들어오는 순간 서버에서 실제 숫자를 읽는다. 못 읽을 때만 배포 때 담아 둔 값을 보여 준다
  useEffect(() => {
    if (!data) return;
    let live = true;
    (async () => {
      const url = await chatEndpoint();
      if (!url) return;
      const r = await fetch(`${url}/visits`, { headers: { 'x-stats-key': await hex(`${pw}:chat-stats`) }, cache: 'no-store' });
      if (r.ok && live) setCounted(countedVisitors(await r.json() as CountedVisits));
    })().catch(() => {});
    return () => { live = false; };
  }, [data, pw]);

  async function open(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const res = await fetch(`${BASE}/admin.enc.json`, { cache: 'no-store' });
      if (!res.ok) { setErr('관리자 데이터가 아직 없습니다. GitHub에 ADMIN_PASSWORD를 넣고 다시 배포하면 생깁니다.'); return; }
      const pack = await res.json() as AdminPack;
      try { setData(await decryptJson<Payload>(pack, pw)); } catch { setErr('비밀번호가 맞지 않습니다.'); }
    } finally { setBusy(false); }
  }

  if (!data) return (
    <main className={s.wrap}>
      <form className={s.lock} onSubmit={open}>
        <FitLine>관리자</FitLine>
        <label htmlFor="admin-pw">비밀번호</label>
        <input id="admin-pw" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} autoFocus />
        <button type="submit" disabled={busy || !pw}>{busy ? '여는 중' : '들어가기'}</button>
        {err && <p role="alert" className={s.err}>{err}</p>}
        <Link href="/" className={s.back}>홈으로</Link>
      </form>
    </main>
  );

  const { stats, runs = [], visitors, chat } = data;
  const c = chat && 'month' in chat ? chat : undefined;
  const v = counted ?? (visitors && 'daily' in visitors ? visitors : undefined);
  const last30 = v?.daily.slice(-30) ?? [];
  const lastEst = v?.daily.filter(d => !d.exact).at(-1)?.date;
  const about = (n: number, d: { exact?: boolean }) => `${d.exact || !n ? '' : '약 '}${n.toLocaleString()}`;
  const maxDay = Math.max(1, ...last30.map(d => Math.max(d.views, d.visits)));
  const sum = (k: 'views' | 'visits') => last30.reduce((a, d) => a + d[k], 0);
  const all = (k: 'views' | 'visits') => v?.daily.reduce((a, d) => a + d[k], 0) ?? 0;
  return (
    <main className={s.wrap}>
      <FitLine>관리자 <small>{kst(data.builtAt)} 기준</small></FitLine>

      <ReportsBox pw={pw} />
      <SayBox pw={pw} />

      <section data-box="" className={s.sec} data-testid="chat-usage">
        <h2>AI에게 묻기 {c && <small>{c.month}</small>}</h2>
        {!c ? <p className={s.muted}>{chat && 'error' in chat ? `불러오지 못함: ${chat.error}` : '아직 기록 없음'}</p> : <>
          <dl className={s.kpis}>
            <div><dt>질문</dt><dd>{c.questions.toLocaleString()}건</dd></div>
            <div><dt>쓴 비용</dt><dd>${c.costUsd.toFixed(2)}</dd></div>
            <div><dt>질문당 평균</dt><dd>{c.questions ? `$${c.avgUsd.toFixed(3)}` : '–'}</dd></div>
            <div><dt>거절</dt><dd>{c.refused.toLocaleString()}건</dd></div>
          </dl>
          {c.refusals.length > 0 && <table className={s.table}><thead><tr><th>날짜</th><th>종류</th></tr></thead>
            <tbody>{c.refusals.slice(0, 30).map((x, i) => <tr key={i}><td>{md(x.day)}</td><td>{KIND_LABEL[x.kind] ?? x.kind}</td></tr>)}</tbody></table>}
        </>}
      </section>

      <section data-box="" className={s.sec} data-testid="visitors">
        <h2>방문자 {counted && <small>{md(counted.daily[0].date)}부터 한 건씩 센 값, 지금 기준</small>}</h2>
        {!v ? <p className={s.muted}>{visitors && 'error' in visitors ? `불러오지 못함: ${visitors.error}` : '방문자 통계 설정 전 (Cloudflare 웹 애널리틱스)'}</p> : <>
          <div className={s.kpis}>
            <div><b>{sum('views').toLocaleString()}</b><span>최근 30일 조회</span></div><div><b>{sum('visits').toLocaleString()}</b><span>최근 30일 방문</span></div>
            <div><b>{all('views').toLocaleString()}</b><span>{v.daily[0] ? `${md(v.daily[0].date)}부터 누적 조회` : '누적 조회'}</span></div>
            {counted && <div data-testid="installs" title="추가한 뒤 지운 것은 알 수 없음. 같은 기기에서 다시 추가하면 한 번만 셈"><b>{counted.installs.total.toLocaleString()}</b><span>홈 화면에 추가한 기기<br />{[`오늘 ${counted.installs.today.toLocaleString()}`, ...counted.installs.by.map(x => `${x.label} ${x.n.toLocaleString()}`)].join(', ')}</span></div>}
          </div>
          {lastEst && <p className={s.muted} data-testid="est-note">{md(lastEst)}까지는 10단위 추정치, 그 뒤는 한 건씩 센 값</p>}
          <p className={s.legend} data-testid="chart-legend"><i data-k="views" />조회 <i data-k="visits" />방문</p>
          <div className={s.days} aria-label="일별 조회">
            {last30.map(d => (
              <div key={d.date} className={s.day} title={`${d.date} 조회 ${d.views}, 방문 ${d.visits}`}>
                <div className={s.pair}>
                  <span className={s.col}><em>{d.views.toLocaleString()}</em><i data-k="views" style={{ height: `${Math.round((d.views / maxDay) * 100)}%` }} /></span>
                  <span className={s.col}><em>{d.visits.toLocaleString()}</em><i data-k="visits" style={{ height: `${Math.round((d.visits / maxDay) * 100)}%` }} /></span>
                </div>
                <span className={s.dlabel}>{Number(d.date.slice(8))}<small>{WEEK[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</small></span>
              </div>
            ))}
          </div>
          <div className={s.dailyBox} data-testid="daily">
            <table className={s.table}><thead><tr><th>날짜</th><th>요일</th><th className={s.r}>조회</th><th className={s.r}>방문</th></tr></thead>
              <tbody>{[...v.daily].reverse().map(d => <tr key={d.date}><td>{md(d.date)}</td><td>{WEEK[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}</td><td className={s.r}>{about(d.views, d)}</td><td className={s.r}>{about(d.visits, d)}</td></tr>)}</tbody></table>
          </div>
          {!counted && <p className={s.muted}>{v.since ? `아래 두 표는 ${md(v.since)}부터 한 건씩 센 값` : '아래 두 표는 최근 30일, 10단위 추정치'}</p>}
          {counted && <>
            <h3 className={s.sub}>들어온 경로 <small>최근 30일</small></h3>
            {!counted.from.length ? <p className={s.muted}>아직 없음</p> : <table className={s.table} data-testid="admin-from"><thead><tr><th>경로</th><th className={s.r}>오늘</th><th className={s.r}>30일</th><th className={s.r}>비율</th></tr></thead>
              <tbody>{counted.from.slice(0, 20).map(x => <tr key={x.name}><td>{x.name}</td><td className={s.r}>{x.today.toLocaleString()}</td><td className={s.r}>{x.views.toLocaleString()}</td><td className={s.r}>{Math.round(x.views / counted.from.reduce((n, y) => n + y.views, 0) * 100)}%</td></tr>)}</tbody></table>}
            <p className={`${s.muted} ${s.fromNote}`}>주소 뒤에 <code>?from=단톡방</code>처럼 이름을 붙여 보내면 &#39;링크: 단톡방&#39;으로 따로 셉니다.</p></>}
          <div className={s.two}>
            <table className={s.table} data-testid="admin-pages"><thead><tr><th>많이 본 페이지</th><th>메뉴</th><th className={s.r}>조회</th><th className={s.r}>비율</th></tr></thead>
              <tbody>{pageRows(v.pages).slice(0, 10).map(p => <tr key={p.path}><td title={p.path}>{p.name}</td><td className={s.muted}>{p.group}</td><td className={s.r}>{about(p.views, { exact: !!v.since })}</td><td className={s.r}>{Math.round(p.share * 100)}%</td></tr>)}</tbody></table>
            <table className={s.table} data-testid="admin-devices"><thead><tr><th>기기</th><th className={s.r}>조회</th><th className={s.r}>비율</th></tr></thead>
              <tbody>{v.devices.map(d => <tr key={d.type}><td>{DEVICE[d.type] ?? d.type}</td><td className={s.r}>{about(d.views, { exact: !!v.since })}</td><td className={s.r}>{Math.round(d.views / Math.max(1, v.devices.reduce((n, x) => n + x.views, 0)) * 100)}%</td></tr>)}</tbody></table>
          </div>
        </>}
      </section>

      <section data-box="" className={s.sec}>
        <h2>데이터 채움 <small>2016년 이후 일반·스팩합병 상장 {stats.listed.toLocaleString()}곳</small></h2>
        <ul className={s.cov}>
          {stats.coverage.map(c => {
            const p = c.total ? c.filled / c.total : 0;
            return <li key={c.label} data-testid={`cov-${c.label}`}><span>{c.label}</span><div className={s.bar}><i style={{ width: `${p * 100}%` }} data-low={p < 0.5 || undefined} /></div><b>{c.filled.toLocaleString()} / {c.total.toLocaleString()}</b><em>{(p * 100).toFixed(0)}%</em></li>;
          })}
        </ul>
        <p className={s.muted}>전체 {stats.total.toLocaleString()}건, {Object.entries(stats.byType).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${TYPE[k] ?? k} ${n}`).join(', ')}</p>
      </section>

      {!!data.samples?.length && <section data-box="" className={s.sec} data-testid="samples">
        <h2>원문 대조 <small>매주 무작위 30곳의 화면 값이 공시에 그대로 있는지</small></h2>
        <table className={s.table}><thead><tr><th>날짜</th><th className={s.r}>회사</th><th className={s.r}>확인한 값</th><th className={s.r}>못 찾은 값</th><th className={s.r}>비율</th></tr></thead>
          <tbody>{data.samples.slice(0, 8).map(x => <tr key={x.at}><td className={s.when}>{fmtYMD(x.at)}</td><td className={s.r}>{x.companies}</td><td className={s.r}>{x.values.toLocaleString()}</td><td className={s.r}>{x.bad.length}</td><td className={s.r}>{(x.bad.length / Math.max(1, x.values) * 100).toFixed(1)}%</td></tr>)}</tbody></table>
        {data.samples[0].bad.length > 0 && <p className={s.muted}>{data.samples[0].bad.slice(0, 10).map(b => `${b.name}: ${b.what}`).join(', ')}</p>}
      </section>}

      <section data-box="" className={s.sec} data-testid="runs">
        <h2>수집 이력 <small>최근 {runs.length}번</small></h2>
        {runs.length === 0 ? <p className={s.muted}>이력 없음</p> :
          <table className={s.table}><thead><tr><th>시작</th><th>종류</th><th>결과</th><th>걸린 시간</th></tr></thead>
            <tbody>{runs.map(r => <tr key={r.createdAt}><td className={s.when}>{kst(r.createdAt)}</td><td>{EVENT[r.event] ?? r.event}</td><td data-result={result(r)}>{result(r)}</td><td>{r.minutes != null ? `${r.minutes}분` : '-'}</td></tr>)}</tbody></table>}
      </section>

      <section data-box="" className={s.sec}>
        <h2>빈칸이 많은 회사 <small>최근 2년 일반 상장 중 핵심 칸 2개 이상 빔, {stats.gaps.length}곳</small></h2>
        {stats.gaps.length === 0 ? <p className={s.muted}>없음</p> :
          <table className={s.table}><thead><tr><th>회사</th><th>상장일</th><th>빈 칸</th></tr></thead>
            <tbody>{stats.gaps.slice(0, 40).map(g => <tr key={g.id}><td><Link href={`/company/${g.id}/`}>{g.name}</Link></td><td>{fmtYMD(g.listing)}</td><td>{g.missing.join(', ')}</td></tr>)}</tbody></table>}
      </section>
    </main>
  );
}
