'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FitLine } from './FitLine';
import s from './listings.module.css';
import k from './ask.module.css';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const EXAMPLES = ['2025년 이후 로봇 테마 IPO의 기관경쟁률과 첫날 수익률을 비교해 줘', '2차전지 테마 IPO 신고서에 자주 나오는 투자위험은?', '기술특례 딜 중 추정 순이익을 달성한 곳은?'];

declare global { interface Window { turnstile?: { render(el: HTMLElement, o: Record<string, unknown>): string; reset(id: string): void } } }

/** 이 브라우저의 무작위 기록 값 (하루 질문 수를 IP와 함께 센다). 개인정보는 담지 않는다 */
function browserId(): string {
  try {
    let id = localStorage.getItem('ask-id');
    if (!id || !/^[a-z0-9-]{8,64}$/i.test(id)) { id = crypto.randomUUID(); localStorage.setItem('ask-id', id); }
    return id;
  } catch { return ''; }
}

/** AI에게 묻기: 질문을 Worker로 보내고, Claude가 사이트의 공개 데이터에서 찾은 답을 보여 준다 */
export function AskBoard({ filings, years }: { filings: number; years?: [number, number] }) {
  const [endpoint, setEndpoint] = useState<string | null | undefined>(undefined);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ answer?: string; sources?: { id: string; name: string }[]; left?: number; error?: string }>({});

  const [siteKey, setSiteKey] = useState<string>();
  const [token, setToken] = useState('');
  const loading = useRef<Promise<string | null> | null>(null);
  useEffect(() => {
    const cfg = fetch(`${BASE}/chat-endpoint.json`).then(r => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ url?: string; turnstile?: string } | null>;
    loading.current = cfg.then(x => x?.url ?? null);
    cfg.then(x => { setEndpoint(x?.url ?? null); setSiteKey(x?.turnstile); });
  }, []);

  // 봇 확인 (Cloudflare Turnstile): 서버에 사이트 키가 있을 때만
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!siteKey || !box.current) return;
    const el = box.current;
    const draw = () => { if (window.turnstile && widget.current === undefined) widget.current = window.turnstile.render(el, { sitekey: siteKey, appearance: 'interaction-only', callback: setToken, 'expired-callback': () => setToken('') }); };
    if (window.turnstile) { draw(); return; }
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = draw;
    document.head.appendChild(sc);
  }, [siteKey]);

  async function ask(question: string) {
    if (question.trim().length < 2) return;
    setBusy(true); setRes({});
    try {
      const url = endpoint ?? (await loading.current);
      if (!url) { setRes({ error: '아직 준비 중입니다.' }); setBusy(false); return; }
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, cid: browserId(), token }) });
      setRes(await r.json());
      if (siteKey && window.turnstile && widget.current !== undefined) { window.turnstile.reset(widget.current); setToken(''); }   // 토큰은 한 번만 쓸 수 있다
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
      <p className={k.note} data-testid="ask-limits">질문 수에는 한도가 있습니다. 한 사람당 하루 3번, 사이트 전체 하루 30번을 넘으면 그날은 더 물을 수 없고 자정(한국 시간)에 다시 열립니다. 이번 달 이용 금액이 정해 둔 상한에 닿으면 다음 달 1일까지 쉽니다.</p>

      {endpoint === null ? <p className={k.wait}>준비 중입니다. 곧 열립니다.</p> : (
        <form className={k.form} onSubmit={e => { e.preventDefault(); ask(q); }}>
          <textarea aria-label="질문" className={k.box} rows={3} maxLength={500} placeholder="질문을 입력하세요" value={q} onChange={e => setQ(e.target.value)} />
          <button type="submit" className={k.go} disabled={busy || (!!siteKey && !token)}>{busy ? '찾는 중' : '묻기'}</button>
        </form>
      )}
      {siteKey && <div ref={box} data-testid="bot-check" data-sitekey={siteKey} className={k.bot} />}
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
