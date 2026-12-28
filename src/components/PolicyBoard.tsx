'use client';
import { fmtYMD } from '@/lib/format';
import type { PolicyIssue } from '@/lib/policy-issues';
import type { NewsItem, PressRelease } from '@/lib/types';
import s from './policy.module.css';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';

const fmtDate = (d: string) => fmtYMD(d);
const FSC_PAGE = (no: string) => `https://www.fsc.go.kr/no010101/${no}`;
/** 쟁점에 붙일 보도자료 첨부 하나: 연결된 글 중 수집된 첫 글의 PDF (없으면 첫 파일, 수집 전이면 글 페이지) */
function pressFile(ids: string[] | undefined, press: PressRelease[]) {
  if (!ids?.length) return undefined;
  for (const no of ids) {
    const p = press.find(x => x.url.endsWith(`/${no}`));
    if (!p) continue;
    const f = p.files.find(x => /\.pdf$/i.test(x.name)) ?? p.files[0];
    return { href: f?.url ?? p.url, kind: f ? fileKind(f.name) : '원문', title: `${fmtDate(p.date)} ${p.title}` };
  }
  return { href: FSC_PAGE(ids[0]), kind: '원문', title: '금융위원회 보도자료' };
}
const fileKind = (name: string) => /\.pdf$/i.test(name) ? 'PDF' : /\.hwpx?$/i.test(name) ? 'HWP' : (name.split('.').pop() ?? '파일').toUpperCase();

/** 금융위·금감원·거래소 제도 변화와 쟁점 요약, 최근 관련 보도 */
export function PolicyBoard({ issues, news, press = [], asOf = '', checked = '2026-12-15' }: { asOf?: string; /** 새 발표를 마지막으로 확인한 날 */ checked?: string; issues: PolicyIssue[]; news: NewsItem[]; press?: PressRelease[] }) {
  const shown = issues;
  const live = issues.filter(i => i.status !== '발표').length;
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>제도 변화 {issues.length}건, 시행 중 {live}건</FitLine>
        <FitLine as="p" className={s.sub} min={11}>금융위·금감원·거래소 발표를 쟁점별로 요약, 원문은 각 출처에서</FitLine>
        <XlsxButton title="정책·규제" asOf={asOf} note={[]} sheets={async () => (await import('@/lib/page-sheets')).policySheets(issues, press, news)} />
      </header>
      <div data-boxrow="" className={s.main}>
        <ol data-box="" className={s.issues}>
          {shown.map(i => { const pf = pressFile(i.press, press); return (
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
                  {pf && <a className={s.pressFile} data-testid="press-file" href={pf.href} target="_blank" rel="noreferrer" title={pf.title}>
                    금융위 보도자료 <b>{pf.kind}</b></a>}
                </p>
              </div>
            </li>
          ); })}
        </ol>
        <aside data-box="" className={s.side} data-testid="policy-news">
          <h3>최근 관련 보도</h3>
          {news.length === 0
            ? <p className={s.empty}>최근 30일 관련 보도 없음. 다음 수집 때 새로 채움</p>
            : <ul>{news.slice(0, 12).map(n => (
                <li key={n.url}>
                  <a href={n.url} target="_blank" rel="noreferrer">{n.title}</a>
                  <span>{[n.source, fmtDate(n.published)].filter(Boolean).join(' ')}</span>
                </li>
              ))}</ul>}
          <p className={s.note}>제목에 금융위·금감원·거래소와 IPO 관련 단어가 함께 있는 기사만 모음 (코인·ETF·채권 상장 기사 제외)</p>
        </aside>
      </div>
      <p className={s.foot}>{fmtYMD(checked)} 기준. 쟁점 요약은 금융위 보도자료, 언론 보도, 법률사무소 자료를 근거로 하고, 매일 아침 새로 나온 자료를 AI가 읽고 더함</p>
    </main>
  );
}
