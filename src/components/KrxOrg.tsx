import type { KRX_ORG as Org } from '@/lib/krx-org';
import s from './krxorg.module.css';

/** 거래소 상장 관련 부서 조직도 */
export function KrxOrg({ org }: { org: typeof Org }) {
  const src = (id?: string) => org.sources.find(x => x.id === id);
  const cite = (id?: string) => {
    const x = src(id);
    return x ? <a href={x.url} target="_blank" rel="noreferrer" className={s.cite} aria-label={`출처: ${x.outlet} ${x.date}`}>{x.outlet}</a> : null;
  };
  const teams = org.hqs.flatMap(h => h.depts).reduce((a, d) => a + d.teams.length, 0);
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <h1>거래소 상장 심사 조직</h1>
        <p className={s.sub} data-testid="org-asof">
          {org.asOf} 기준 · 상장 관련 부서 {org.hqs.reduce((a, h) => a + h.depts.length, 0)}곳, 심사팀 {teams}곳 · 언론 보도로 정리, 거래소 공식 조직도 아님
        </p>
      </header>
      <div className={s.root}><span>한국거래소</span></div>
      <div className={s.hqs}>
        {org.hqs.map(h => (
          <section key={h.name} className={s.hq} data-testid={`hq-${h.name}`}>
            <h2>{h.name}</h2>
            {h.depts.map(d => (
              <div key={d.name} className={s.dept}>
                <div className={s.deptHead}>
                  <b>{d.name}</b>
                  {d.head && <span className={s.person}>부장 {d.head} {cite(d.source)}</span>}
                </div>
                {d.role && <p className={s.role}>{d.role}</p>}
                {d.teams.length > 0 && (
                  <ul className={s.teams}>
                    {d.teams.map(t => (
                      <li key={t.name}>
                        <b>{t.name}</b>
                        {t.role && <span className={s.tag}>{t.role}</span>}
                        {t.head && <span className={s.person}>팀장 {t.head} {cite(t.source)}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {d.note && <p className={s.note}>△ {d.note}</p>}
              </div>
            ))}
          </section>
        ))}
      </div>
      <section className={s.sources}>
        <h3>출처</h3>
        <ul>
          {org.sources.map(x => <li key={x.id}><a href={x.url} target="_blank" rel="noreferrer">{x.outlet}, {x.title}</a> <span>{x.date}</span></li>)}
        </ul>
        <p>인사 발령으로 부서장·팀장이 바뀔 수 있음. 연락 전 거래소 대표번호나 KIND 공지로 담당 부서를 확인할 것.</p>
      </section>
    </main>
  );
}
