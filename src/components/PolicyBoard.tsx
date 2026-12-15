'use client';
import { useState } from 'react';
import type { PolicyIssue, Target } from '@/lib/policy-issues';
import type { NewsItem, PressRelease } from '@/lib/types';
import s from './policy.module.css';

const TARGETS: Target[] = ['발행사', '주관사', '기관투자자', '일반투자자'];
const fmtDate = (d: string) => d.slice(0, 10).replaceAll('-', '.');
const fileKind = (name: string) => /\.pdf$/i.test(name) ? 'PDF' : /\.hwpx?$/i.test(name) ? 'HWP' : (name.split('.').pop() ?? '파일').toUpperCase();

/** 금융위·금감원·거래소 제도 변화와 쟁점 요약, 최근 관련 보도 */
export function PolicyBoard({ issues, news, press = [] }: { issues: PolicyIssue[]; news: NewsItem[]; press?: PressRelease[] }) {
  const [target, setTarget] = useState<Target | null>(null);
  const shown = target ? issues.filter(i => i.targets.includes(target)) : issues;
  const live = issues.filter(i => i.status !== '발표').length;
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <h1>IPO에 영향을 주는 제도 변화 {issues.length}건, 그중 {live}건 시행 중</h1>
        <p className={s.sub}>금융위원회·금융감독원·한국거래소 발표를 쟁점 위주로 요약. 원문은 각 항목의 출처에서 확인</p>
      </header>
      <section className={s.press} data-testid="press">
        <h2>금융위 보도자료</h2>
        {press.length === 0
          ? <p className={s.empty}>보도자료 수집 전. 하루 두 번 수집할 때 금융위원회 사이트에서 IPO 관련 자료를 새로 채움</p>
          : <ul>{press.slice(0, 12).map(p => (
              <li key={p.url}>
                <time dateTime={p.date}>{fmtDate(p.date)}</time>
                <a className={s.pressTitle} href={p.url} target="_blank" rel="noreferrer">{p.title}</a>
                <span className={s.files}>{p.files.map(f => (
                  <a key={f.url} href={f.url} target="_blank" rel="noreferrer" title={f.name}>{fileKind(f.name)}</a>
                ))}</span>
              </li>
            ))}</ul>}
        <p className={s.note}>제목에 상장·공모·증권신고서 등 IPO 관련 단어가 있는 자료만. 첨부는 원문 파일(PDF·한글)</p>
      </section>
      <div className={s.filters} role="group" aria-label="영향 대상">
        <button type="button" className={target === null ? s.on : ''} onClick={() => setTarget(null)}>전체</button>
        {TARGETS.map(t => (
          <button key={t} type="button" className={target === t ? s.on : ''} aria-pressed={target === t}
            onClick={() => setTarget(target === t ? null : t)}>{t}</button>
        ))}
      </div>
      <div className={s.main}>
        <ol className={s.issues}>
          {shown.map(i => (
            <li key={i.id} className={s.issue} data-testid={`issue-${i.id}`} data-targets={i.targets.join(',')}>
              <div className={s.when}>
                <time dateTime={i.date}>{fmtDate(i.date)}</time>
                <span className={i.status === '발표' ? s.stNote : s.stLive}>{i.status}</span>
              </div>
              <div className={s.body}>
                <p className={s.agency}>{i.agency}</p>
                <h2>{i.title}</h2>
                <ul className={s.points}>{i.points.map(p => <li key={p}>{p}</li>)}</ul>
                <p className={s.impact}><b>IPO 실무 영향</b>{i.impact}</p>
                <p className={s.meta}>
                  <span>대상 {i.targets.join(', ')}</span>
                  <span className={s.links}>출처 {i.sources.map(x => (
                    <a key={x.url} href={x.url} target="_blank" rel="noreferrer">{x.label}</a>
                  ))}</span>
                </p>
              </div>
            </li>
          ))}
        </ol>
        <aside className={s.side} data-testid="policy-news">
          <h3>최근 관련 보도</h3>
          {news.length === 0
            ? <p className={s.empty}>최근 30일 관련 보도 없음. 하루 두 번 수집할 때 새로 채움</p>
            : <ul>{news.slice(0, 12).map(n => (
                <li key={n.url}>
                  <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a>
                  <span>{[n.source, fmtDate(n.published)].filter(Boolean).join(' ')}</span>
                </li>
              ))}</ul>}
          <p className={s.note}>제목에 금융위·금감원·거래소와 IPO 관련 단어가 함께 있는 기사만 모음 (코인·ETF·채권 상장 기사 제외)</p>
        </aside>
      </div>
      <p className={s.foot}>2026-12-15 기준으로 정리. 정부 원문 사이트는 수집 환경에서 열리지 않아 언론 보도와 법률사무소 자료를 근거로 함</p>
    </main>
  );
}
