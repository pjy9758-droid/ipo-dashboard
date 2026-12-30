'use client';
import { useMemo } from 'react';
import type { OverhangRow } from '@/lib/overhang';
import { clearLabels, peak, weeklyReleases } from '@/lib/overhang-weeks';
import { fmtMD } from '@/lib/format';
import { Roll } from './RollNumber';
import { SlideLine } from './SlideLine';
import s from './releasechart.module.css';

const HEIGHT = 116, eok = (x: number) => Math.round(x / 1e8), comma = (n: number) => n.toLocaleString('ko-KR');
/** 21,112억 → 2조 1,112억원 */
const jo = (n: number) => (n >= 1e4 ? `${comma(Math.floor(n / 1e4))}조${n % 1e4 ? ` ${comma(n % 1e4)}억` : ''}원` : `${comma(n)}억원`);

/** 앞으로 풀리는 물량을 주마다 막대로. 막대를 누르면 아래 목록이 그 주만 남는다 */
export function ReleaseChart({ rows, today, days, inst, onInst, week, onWeek }: { rows: OverhangRow[]; today: string; days: number; inst: boolean; onInst: (v: boolean) => void; week: string; onWeek: (v: string) => void }) {
  const weeks = useMemo(() => weeklyReleases(rows, today, days), [rows, today, days]);
  const v = weeks.map(w => eok(w.inst + w.rest)), max = Math.max(...v, 1), total = eok(weeks.reduce((a, w) => a + w.inst + w.rest, 0));
  // 이름은 가장 큰 두 주에만, 그 주의 절반 넘게가 한 회사 몫일 때
  const named = new Set(weeks.map((_, i) => i).filter(i => v[i] > 0 && weeks[i].topV > (weeks[i].inst + weeks[i].rest) / 2).sort((a, b) => v[b] - v[a]).slice(0, 2));
  const phone = clearLabels(v, 318 / weeks.length, HEIGHT), pc = clearLabels(v, 62, HEIGHT);
  return (
    <section data-box="" className={s.box} data-testid="oh-chart">
      <div className={s.head}>
        <h2>{days}일 동안 풀리는 {inst ? '기관 확약' : '물량'} <Roll>{jo(total)}</Roll></h2>
        <div className={s.seg} role="group" aria-label="풀리는 물량 종류">
          <button type="button" aria-pressed={!inst} onClick={() => onInst(false)}>전체</button>
          <button type="button" aria-pressed={inst} onClick={() => onInst(true)}>기관 확약만</button>
          <SlideLine pick />
        </div>
      </div>
      <p className={s.legend}><span><i className={s.inst} />기관 확약</span>{!inst && <span><i className={s.rest} />주주와 주관사 보호예수</span>}</p>
      <div className={s.bars} data-dense={weeks.length > 10 || undefined}>
        {weeks.map((w, i) => {
          const body = <>
            <span className={s.col} style={{ height: HEIGHT + 34 }}>
              {named.has(i) && peak(v, i, 1) && <small className={peak(v, i, 2) ? '' : s.pcOnly}>{w.top}</small>}
              {(v[i] > 0 || w.n === 0) && <b className={`${phone.has(i) ? '' : s.pcOnly} ${pc.has(i) ? '' : s.phOnly}`}><Roll>{comma(v[i])}</Roll></b>}
              <i data-anim="h" className={s.inst} style={{ height: w.inst / 1e8 / max * HEIGHT }} />
              <i data-anim="h" className={s.rest} style={{ height: w.rest / 1e8 / max * HEIGHT }} />
            </span>
            <span className={s.day}>{fmtMD(w.key)}</span>
          </>;
          return w.n
            ? <button key={w.key} type="button" data-week={w.key} className={s.week} aria-current={week === w.key ? 'true' : undefined} data-dim={(!!week && week !== w.key) || undefined} data-cursor={week === w.key ? '전체 보기' : '목록 보기'}
                aria-label={`${fmtMD(w.key)} 주 ${comma(v[i])}억원, ${w.n}건 보기`} onClick={() => onWeek(week === w.key ? '' : w.key)}>{body}</button>
            : <div key={w.key} data-week={w.key} className={s.week}>{body}</div>;
        })}
      </div>
      <p className={s.note}>날짜는 그 주 월요일, 단위 억원. 주식 수에 최근 종가를 곱한 금액으로, 팔 수 있게 되는 물량이며 실제 매도량이 아님. 신주인수권과 수량을 모르는 물량은 제외.</p>
    </section>
  );
}
