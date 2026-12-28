'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FitLine } from './FitLine';
import s from './listings.module.css';
import k from './ask.module.css';
import { XlsxButton } from './XlsxButton';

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
export function AskBoard({ filings, years, asOf = '' }: { asOf?: string; filings: number; years?: [number, number] }) {
  const [endpoint, setEndpoint] = useState<string | null | undefined>(undefined);
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState('');   // 지금 답의 질문 (답이 나온 뒤 입력칸을 고쳐도 엑셀에는 물은 것이 담기게)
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
    setBusy(true); setRes({}); setAsked(question);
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
        <XlsxButton title="AI에게 묻기" asOf={asOf} note={[]} disabled={!res.answer} sheets={async () => (await import('@/lib/page-sheets')).askSheets(asked, res.answer ?? '', (res.sources ?? []).map(x => x.name))} />
      </header>
      <p className={k.note} data-testid="ask-note">미리 수집한 {years ? `${years[0]}~${years[1]}년 ` : ''}증권신고서 {filings.toLocaleString('ko-KR')}건의 데이터를 확인해서 답변을 작성합니다. AI(Claude)가 공개 자료만 근거로 답하며, 틀릴 수 있으니 원문을 확인하세요. 투자 권유 아님. 질문은 한 사람당 하루 3번까지입니다.</p>

      {endpoint === null ? <p className={k.wait}>준비 중입니다. 곧 열립니다.</p> : (
        <form data-box="" className={k.form} onSubmit={e => { e.preventDefault(); ask(q); }}>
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
      {busy && <p className={`${k.wait} ${k.waiting}`} role="status"><span className={k.spin} data-testid="ask-spinner" aria-hidden="true" />자료를 찾고 있습니다. 10~30초 걸릴 수 있습니다.</p>}
      {res.error && <p role="alert" className={k.err}>{res.error}</p>}
      {res.answer && (
        <section data-box="" className={k.answer} data-testid="ask-answer">
          <div className={k.text}>{res.answer}</div>
          {res.sources && res.sources.length > 0 && <p className={k.src}>자세히 보기: {res.sources.map((x, i) => <span key={x.id}>{i > 0 && ', '}<Link href={`/company/${x.id}/`}>{x.name}</Link></span>)}</p>}
          {res.left != null && <p className={k.left} data-testid="ask-left">오늘 남은 질문 {res.left}번</p>}
        </section>
      )}
    </main>
  );
}
