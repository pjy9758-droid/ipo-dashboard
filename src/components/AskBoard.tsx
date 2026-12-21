'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FitLine } from './FitLine';
import s from './listings.module.css';
import k from './ask.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const EXAMPLES = ['2025년 이후 로봇 테마 IPO의 기관경쟁률과 첫날 수익률을 비교해 줘', '2차전지 테마 IPO 신고서에 자주 나오는 투자위험은?', '기술특례 딜 중 추정 순이익을 달성한 곳은?'];

/** AI에게 묻기: 질문을 Worker로 보내고, Claude가 사이트의 공개 데이터에서 찾은 답을 보여 준다 */
export function AskBoard({ filings, years }: { filings: number; years?: [number, number] }) {
  const [endpoint, setEndpoint] = useState<string | null | undefined>(undefined);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ answer?: string; sources?: { id: string; name: string }[]; left?: number; error?: string }>({});

  const loading = useRef<Promise<string | null> | null>(null);
  useEffect(() => {
    loading.current = fetch(`${BASE}/chat-endpoint.json`).then(r => (r.ok ? r.json() : null)).then((x: { url?: string } | null) => x?.url ?? null).catch(() => null);
    loading.current.then(setEndpoint);
  }, []);

  async function ask(question: string) {
    if (question.trim().length < 2) return;
    setBusy(true); setRes({});
    try {
      const url = endpoint ?? (await loading.current);
      if (!url) { setRes({ error: '아직 준비 중입니다.' }); setBusy(false); return; }
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question }) });
      setRes(await r.json());
    } catch { setRes({ error: '연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }); }
    setBusy(false);
  }

  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>AI에게 묻기</FitLine>
        <FitLine as="p" className={s.sub} min={11}>사이트에 모은 증권신고서·DART·KIND 자료에서 AI가 찾아 답합니다</FitLine>
      </header>
      <p className={k.note} data-testid="ask-note">미리 수집한 {years ? `${years[0]}~${years[1]}년 ` : ''}증권신고서 {filings.toLocaleString('ko-KR')}건의 데이터를 확인해서 답변을 작성합니다. AI(Claude)가 공개 자료만 근거로 답하며, 틀릴 수 있으니 원문을 확인하세요. 투자 권유 아님. 질문은 한 사람당 하루 3번까지입니다.</p>

      {endpoint === null ? <p className={k.wait}>준비 중입니다. 곧 열립니다.</p> : (
        <form className={k.form} onSubmit={e => { e.preventDefault(); ask(q); }}>
          <textarea aria-label="질문" className={k.box} rows={3} maxLength={500} placeholder="질문을 입력하세요" value={q} onChange={e => setQ(e.target.value)} />
          <button type="submit" className={k.go} disabled={busy}>{busy ? '찾는 중' : '묻기'}</button>
        </form>
      )}
      {endpoint !== null && !res.answer && !busy && (
        <div className={k.examples} role="group" aria-labelledby="ask-ex-label">
          <span id="ask-ex-label" className={k.exLabel}>예시 질문</span>
          {EXAMPLES.map(x => <button key={x} type="button" className={k.ex} onClick={() => { setQ(x); ask(x); }}><span aria-hidden="true" className={k.exQ}>Q</span>{x}</button>)}
        </div>
      )}
      {busy && <p className={k.wait}>자료를 찾고 있습니다. 10~30초 걸릴 수 있습니다.</p>}
      {res.error && <p role="alert" className={k.err}>{res.error}</p>}
      {res.answer && (
        <section className={k.answer} data-testid="ask-answer">
          <div className={k.text}>{res.answer}</div>
          {res.sources && res.sources.length > 0 && <p className={k.src}>자세히 보기: {res.sources.map((x, i) => <span key={x.id}>{i > 0 && ', '}<Link href={`/company/${x.id}/`}>{x.name}</Link></span>)}</p>}
          {res.left != null && <p className={k.left} data-testid="ask-left">오늘 남은 질문 {res.left}번</p>}
        </section>
      )}
    </main>
  );
}
