'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { chatEndpoint } from '@/lib/chat-endpoint';
import { howToInstall, installPage } from '@/lib/install-help';
import s from './sitefooter.module.css';

/** 바닥글의 관리 링크: 안 읽은 오류 제보가 있으면 진한 검정 굵은 글씨 */
export function AdminLink() {
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    let live = true;
    chatEndpoint().then(u => (u ? fetch(`${u}/reports/unread`, { cache: 'no-store' }).then(r => r.json()) : null))
      .then((x: { n?: number } | null) => { if (live && (x?.n ?? 0) > 0) setFresh(true); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return <Link href="/admin/" className={s.admin} data-new={fresh ? '' : undefined}>관리</Link>;
}

/** 관리 옆 숫자: (오늘 방문) (전체 방문). 서버가 센 값을 화면을 열 때 읽는다 */
export function VisitCount() {
  const [n, setN] = useState<{ today: number; total: number }>();
  useEffect(() => {
    let live = true;
    chatEndpoint().then(u => (u ? fetch(`${u}/visits/count`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)) : null))
      .then((x: { today?: number; total?: number } | null) => { if (live && typeof x?.today === 'number' && typeof x.total === 'number') setN({ today: x.today, total: x.total }); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return n ? <span className={s.admin} data-testid="visits">({n.today.toLocaleString('ko-KR')}) ({n.total.toLocaleString('ko-KR')})</span> : null;
}

/** 오류 제보: 누르면 글 칸이 열리고, 보내면 관리자 화면에 쌓인다 */
export function ReportButton() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<{ ok?: boolean; msg?: string; busy?: boolean }>({});
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) { setState({ msg: '내용을 적어 주세요.' }); return; }
    setState({ busy: true });
    try {
      const u = await chatEndpoint();
      if (!u) throw new Error('제보 서버에 연결하지 못했습니다. 잠시 뒤 다시 보내 주세요.');
      const r = await fetch(`${u}/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, contact, page: location.pathname }) });
      const x = await r.json() as { ok?: boolean; error?: string };
      if (!x.ok) throw new Error(x.error ?? '보내지 못했습니다. 잠시 뒤 다시 보내 주세요.');
      setText(''); setContact(''); setState({ ok: true, msg: '보냈습니다. 확인한 뒤 반영하겠습니다.' });
    } catch (err) { setState({ msg: (err as Error).message }); }
  };
  return (
    <div className={s.report}>
      <button type="button" className={s.reportBtn} aria-expanded={open} onClick={() => setOpen(!open)}>오류 제보·건의사항</button>
      {open && (
        <form onSubmit={send} className={s.reportForm}>
          <textarea aria-label="제보 내용" value={text} maxLength={2000} rows={3} placeholder="틀린 숫자나 날짜, 안 보이는 화면, 있었으면 하는 기능을 적어 주십시오. 지금 보고 있는 페이지 주소는 함께 보내집니다." onChange={e => setText(e.target.value)} />
          <div>
            <input aria-label="연락처 (선택)" value={contact} maxLength={200} placeholder="연락처 (선택, 답이 필요할 때만)" onChange={e => setContact(e.target.value)} />
            <button type="submit" disabled={state.busy}>보내기</button>
          </div>
        </form>
      )}
      {state.msg && <p role="status" className={state.ok ? s.ok : s.err}>{state.msg}</p>}
    </div>
  );
}

/** 휴대폰에 앱처럼 설치하기(홈 화면에 추가): 브라우저가 추가 창을 띄워 주면 그 창을, 아니면 그 브라우저의 방법을 적는다. 창은 layout이 미리 받아 둔 것(__install)을 한 번 쓴다 */
export function InstallButton() {
  const [help, setHelp] = useState('');
  const click = async () => {
    const w = window as { __install?: { prompt: () => Promise<unknown> } }, offer = w.__install;
    if (offer) { w.__install = undefined; setHelp(''); try { await offer.prompt(); return; } catch { /* 창을 못 띄우면 방법을 적는다 */ } }
    const page = installPage(navigator.userAgent); if (page) { window.location.assign(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}${page}`); return; }
    setHelp(h => (h ? '' : howToInstall(navigator.userAgent, navigator.maxTouchPoints ?? 0)));
  };
  return (
    <div className={s.install}>
      <button type="button" className={s.reportBtn} aria-expanded={!!help} onClick={click}>휴대폰에 앱처럼 설치하기</button>
      {help && <p role="status" className={s.help} data-testid="install-help">{help}</p>}
    </div>
  );
}
