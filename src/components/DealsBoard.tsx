'use client';
import { filterOf, toggle } from '@/lib/pick';
import { PickAll } from './PickAll';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { IpoRecord, Market } from '@/lib/types';
import { similarDeals, nameAnchor, relatedDeals, dealSummary, modelStats, brokerCompare, EMPTY_DEAL_FILTER, type ThemeInfo } from '@/lib/pitch';
import { THEME_GROUPS } from '@/lib/themes';
import type { AiPeers } from '@/lib/ai-peers';
import { leadBrokers, DEFAULT_FOCUS } from '@/lib/brokers';
import { DASH, MARKET_LABEL, trackLabel, fmtComp, fmtPct, fmtSignedPct, fmtWon, bandPosition, returnOf, valuationText, gwaWa, reasonWithoutName, bizLine, fmtYMD } from '@/lib/format';
import { GRADE_GROUPS, gradeGroup, gradeStats, gradeText, type TechGrades } from '@/lib/tech-grade';
import { MarketTag } from './MarketTag';
import { PcNote } from './PcNote';
import { useUrlState } from '@/lib/url-state';
import s from './listings.module.css';
import d from './deals.module.css';
import { FilterBar, FilterGroup } from './FilterGroup';
import { FitLine } from './FitLine';
import { XlsxButton } from './XlsxButton';
import { Roll } from './RollNumber';
import { dealSheets } from '@/lib/work-sheets';

const FIRST_YEAR = 2016;
const MARKETS: Market[] = ['KOSPI', 'KOSDAQ', 'KONEX'];
const TOP = 5;
const eok = (x?: number | null) => (x == null ? DASH : `${Math.round(x / 1e8).toLocaleString('ko-KR')}억`);
const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? undefined : Number(v));
const pctPt = (x: number | null) => (x == null ? DASH : `${x.toFixed(1)}%`);
const tone = (x?: number | null) => (x == null ? '' : x >= 0 ? s.up : s.down);

const dealWhy = (x: { name: string; reason: string; filing?: boolean }) => [x.filing && '신고서 비교회사', x.reason && reasonWithoutName(x.reason, x.name)].filter(Boolean).join(', ');

/** 유사 딜 비교: 조건에 맞는 과거 딜, 밸류에이션 방법별 배수·할인율, 증권사 비교 */
export function DealsBoard({ records, today, asOf, themes = {}, peers = {}, grades = {}, sectors = {} }: { sectors?: Record<string, string | undefined>; grades?: TechGrades; records: IpoRecord[]; today: string; asOf: string; themes?: ThemeInfo; peers?: Record<string, AiPeers> }) {
  const thisYear = Number(today.slice(0, 4));
  const [from, setFrom] = useUrlState('since', thisYear - 2, { ok: y => y >= 2016 && y <= thisYear });
  const [markets, setMarkets] = useUrlState<Market[]>('markets', MARKETS, { ok: v => v.every(m => MARKETS.includes(m)) });
  const [minA, setMinA] = useUrlState('min', '');
  const [maxA, setMaxA] = useUrlState('max', '');
  const [q, setQ] = useUrlState('q', '');
  const [theme, setTheme] = useUrlState('theme', '');
  const [grade, setGrade] = useUrlState('grade', '');
  const [like, setLike] = useUrlState('like', '', { ok: id => !!peers[id] });
  // 회사 상세의 '유사 딜에서 비교'에서 넘어오면 주소의 like로 연다 (?like=회사id)
  const byId = useMemo(() => new Map(records.map(r => [r.id, r])), [records]);
  const anchor = like ? peers[like] : undefined;
  // 기준 회사가 있으면 AI가 고른 IPO 딜을 그 순서대로 (다른 조건은 쓰지 않는다)
  const filter = useMemo(() => ({ ...EMPTY_DEAL_FILTER, from, markets: filterOf(MARKETS, markets), minAmount: num(minA), maxAmount: num(maxA), q, themes: theme ? [theme] : [] }), [from, markets, minA, maxA, q, theme]);
  // 회사명을 검색하면 그 회사만이 아니라 비슷한 딜을 찾는다
  const named = useMemo(() => (anchor ? undefined : nameAnchor(records, q)), [anchor, records, q]);
  const related = useMemo(() => (named ? relatedDeals(records, named, filter, today, themes, (peers[named.id]?.similar ?? []).map(x => ({ id: x.id, reason: dealWhy(x) })), sectors) : []), [named, records, filter, today, themes, peers, sectors]);
  const why = useMemo(() => new Map(named ? related.map(x => [x.r.id, x.why] as const) : (anchor?.similar ?? []).map(x => [x.id, dealWhy(x)] as const)), [anchor, named, related]);
  const found = useMemo(() => anchor
    ? anchor.similar.flatMap(x => { const r = byId.get(x.id); return r ? [r] : []; })
    : named ? related.map(x => x.r) : similarDeals(records, filter, today, themes),
    [anchor, byId, named, related, records, filter, today, themes]);
  const rows = useMemo(() => (grade && !anchor ? found.filter(r => grades[r.id] && gradeGroup(grades[r.id]) === grade) : found), [found, grade, anchor, grades]);
  const byGrade = useMemo(() => gradeStats(found, grades), [found, grades]);   // 등급을 골라도 비교표는 그대로 둔다
  const anchorList = useMemo(() => Object.keys(peers).flatMap(id => { const r = byId.get(id); return r ? [r] : []; }).sort((a, b) => a.name.localeCompare(b.name, 'ko')), [peers, byId]);
  // 찾는 회사 자신은 맨 위에 두되 통계에는 넣지 않는다
  const shown = named?.dates.listing && named.dates.listing <= today ? [named, ...rows] : rows;
  const sum = dealSummary(rows);
  const models = modelStats(rows);

  // 증권사 비교: 지금 조건에 맞는 딜에서 대표주관 건수가 많은 순 (같으면 공모금액, 이름 순)
  const cmp = useMemo(() => {
    const all = brokerCompare(rows, [...new Set(rows.flatMap(leadBrokers))])
      .sort((x, y) => y.count - x.count || y.amount - x.amount || x.broker.localeCompare(y.broker, 'ko'));
    return all.slice(0, TOP);
  }, [rows]);
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);

  // 폰에서 접힌 조건 가운데 지금 걸린 것의 수 (기간은 따로 적는다)
  const applied = [minA || maxA, markets.length !== MARKETS.length, theme, grade].filter(Boolean).length;
  return (
    <main className={s.wrap}>
      <header className={s.head}>
        <FitLine>유사 딜 찾기</FitLine>
        <FitLine as="p" className={s.sub} min={11}>{`일반 상장, 상장일 기준, 밸류에이션은 증권신고서 요약표, ${fmtYMD(asOf)} 수집`}</FitLine>
        <XlsxButton title="유사 딜 찾기" asOf={asOf} note={[anchor || named ? ['기준 회사', (anchor ? byId.get(like)?.name : named?.name) ?? ''] : ['검색어', q || '없음'], ...(anchor ? [] : [...(named ? [] : [['기간', `${from}년부터`]]), ['공모금액', minA || maxA ? `${minA || 0}억 ~ ${maxA ? `${maxA}억` : ''}` : '전체'], ['시장', markets.length === MARKETS.length ? '전체' : markets.map(m => MARKET_LABEL[m]).join(', ') || '없음'], ['테마', theme || '전체'], ['기술평가', grade || '전체']] as [string, string][])]}
          sheets={() => dealSheets({ rows: shown, themes, grades, why, models, brokers: cmp, byGrade })} />
      </header>
      <p className={d.wip} data-testid="deals-wip">업데이트 중: 딜 분석은 기능을 더하는 중이라 화면과 항목이 바뀔 수 있습니다.</p>
      <PcNote>휴대폰에서는 딜 목록을 회사·업종·테마·밸류에이션만, 증권사 비교를 딜·상단 이상·첫날만 보여 줍니다. 전체는 PC 화면에서 볼 수 있습니다.</PcNote>

      <FilterBar more={[`${from}년부터`, ...(applied ? [`${applied}개 적용`] : [])]}>
        {anchorList.length > 0 && <FilterGroup label="기준 회사" aria="기준 회사 고르기">
          <select aria-label="기준 회사" className={`${s.sel} ${like ? d.themeOn : ''}`} value={like} onChange={e => setLike(e.target.value)}>
            <option value="">고르지 않음 (조건으로 찾기)</option>
            {anchorList.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </FilterGroup>}
        <FilterGroup label="기간" aria="기간 고르기" more>
          <select aria-label="시작 연도" className={s.sel} value={from} onChange={e => setFrom(Number(e.target.value))}>
            {years.map(y => <option key={y} value={y}>{y}년부터</option>)}
          </select>
        </FilterGroup>
        <FilterGroup label="공모금액" more>
          <input aria-label="공모금액 최소 (억)" className={`${s.search} ${d.amt}`} inputMode="numeric" placeholder="최소 억" value={minA} onChange={e => setMinA(e.target.value)} />
          <span className={d.tilde}>~</span>
          <input aria-label="공모금액 최대 (억)" className={`${s.search} ${d.amt}`} inputMode="numeric" placeholder="최대 억" value={maxA} onChange={e => setMaxA(e.target.value)} />
        </FilterGroup>
        <FilterGroup label="검색">
          <input type="search" aria-label="회사명·업종·제품 검색" className={`${s.search} ${d.qbox}`} placeholder="회사명·업종·제품 검색" value={q} onChange={e => setQ(e.target.value)} />
        </FilterGroup>
        <FilterGroup label="시장" more>
          <PickAll label="시장" all={MARKETS} cur={markets} onPick={setMarkets} className={s.chip} />{MARKETS.map(m => <button key={m} type="button" data-check="filter" aria-pressed={markets.includes(m)} className={`${s.chip} ${markets.includes(m) ? s.on : ''}`} onClick={() => setMarkets(toggle(MARKETS, markets, m))}>{MARKET_LABEL[m]}</button>)}
        </FilterGroup>
        <FilterGroup label="테마" aria="테마 고르기" more>
          <select aria-label="테마" className={`${s.sel} ${theme ? d.themeOn : ''}`} value={theme} onChange={e => setTheme(e.target.value)}>
            <option value="">전체</option>
            {THEME_GROUPS.map(g => <optgroup key={g.group} label={g.group}>{g.themes.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}</optgroup>)}
          </select>
        </FilterGroup>
        <FilterGroup label="기술평가" aria="기술평가 등급 고르기" more>
          <select aria-label="기술평가 등급" className={`${s.sel} ${grade ? d.themeOn : ''}`} value={grade} onChange={e => setGrade(e.target.value)}>
            <option value="">전체</option>
            {GRADE_GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </FilterGroup>
      </FilterBar>

      <div data-box="" className={`${s.avgs} ${d.six}`}><Roll>
        <div data-testid="sum-count"><span>딜 수</span><b>{sum.count}건</b></div>
        <div data-testid="sum-discount"><span>할인율 중간값</span><b>{pctPt(sum.medianDiscount)}</b></div>
        <div><span>기관경쟁률 중간값</span><b>{fmtComp(sum.medianComp)}</b></div>
        <div><span>첫날 수익률 평균</span><b className={tone(sum.avgFirstDay)}>{fmtSignedPct(sum.avgFirstDay)}</b></div>
        <div><span>밴드 상단 이상</span><b>{fmtPct(sum.aboveBand, 0)}</b></div>
        <div title="지금 주가가 공모가보다 낮은 딜의 비율"><span>현재가 공모가 미만</span><b>{fmtPct(sum.belowOffer, 0)}</b></div></Roll>
      </div>

      <div data-boxrow="" className={d.two}>
        <section data-box="" data-testid="models">
          <h2 className={d.h2}>밸류에이션 방법별 배수·할인율 <small>중간값</small></h2>
          {models.length === 0 ? <p className={s.note}>공모가 산정 요약표를 읽은 딜이 없습니다. 수집이 끝나면 채워집니다.</p> : (
            <table className={s.table}>
              <thead><tr><th>밸류에이션 방법</th><th className={s.r}>건수</th><th className={s.r}>배수</th><th className={s.r}>할인율</th></tr></thead>
              <tbody><Roll>{models.map(m => (
                <tr key={m.model} data-testid={`m-${m.model}`}>
                  <td>{m.model}</td><td className={s.r}>{m.count}건</td>
                  <td className={s.r}>{m.medianMultiple == null ? DASH : `${m.medianMultiple.toFixed(1)}배`}</td>
                  <td className={s.r}>{pctPt(m.medianDiscount)}</td>
                </tr>))}
              </Roll></tbody>
            </table>)}
        </section>

        <section data-box="" data-testid="broker-compare">
          <h2 className={d.h2}>증권사 비교 <small>위 조건의 딜에서 대표주관 건수 상위 {TOP}곳, 공동 대표주관은 각각 셈</small></h2>
          <div className={`${s.scroll} ${d.flush}`}>
            <table className={`${s.table} ${d.cmpT}`}>
              <thead><tr><th>증권사</th><th className={s.r}>딜</th><th className={s.r}>공모금액</th><th className={s.r}>상단 이상</th><th className={s.r}>기관경쟁률</th><th className={s.r}>첫날</th><th className={s.r} title="지금 주가가 공모가보다 낮은 딜의 비율">공모가 미만</th></tr></thead>
              <tbody><Roll>{cmp.map(b => (
                <tr key={b.broker} data-testid={`b-${b.broker}`} className={b.broker === DEFAULT_FOCUS ? d.focus : ''}>
                  <td><b>{b.broker}</b></td><td className={s.r}>{b.count}건</td><td className={s.r}>{eok(b.amount)}</td>
                  <td className={s.r}>{fmtPct(b.aboveBand, 0)}</td><td className={s.r}>{fmtComp(b.medianComp)}</td>
                  <td className={`${s.r} ${tone(b.avgFirstDay)}`}>{fmtSignedPct(b.avgFirstDay)}</td><td className={s.r}>{fmtPct(b.belowOffer, 0)}</td>
                </tr>))}
              </Roll></tbody>
            </table>
          </div>
        </section>
      </div>

      {byGrade.length > 0 && (
        <section data-box="" className={d.gradeSec} data-testid="grades">
          <h2 className={d.h2}>기술평가 등급별 비교 <small>등급을 누르면 그 딜만 봄</small></h2>
          <table className={`${s.table} ${d.gradeT}`}>
            <thead><tr><th>등급</th><th className={s.r}>딜</th><th className={s.r}>할인율</th><th className={s.r}>기관경쟁률</th><th className={s.r}>상단 이상</th><th className={s.r}>첫날</th><th className={s.r}>공모가 미만</th></tr></thead>
            <tbody><Roll>{byGrade.map(g => (
              <tr key={g.group}>
                <td><button type="button" className={d.gradeBtn} aria-pressed={grade === g.group} onClick={() => { setLike(''); setGrade(grade === g.group ? '' : g.group); }}>{g.group}</button></td>
                <td className={s.r}>{g.count}건</td><td className={s.r}>{pctPt(g.medianDiscount)}</td><td className={s.r}>{fmtComp(g.medianComp)}</td><td className={s.r}>{fmtPct(g.aboveBand, 0)}</td>
                <td className={`${s.r} ${tone(g.avgFirstDay)}`}>{fmtSignedPct(g.avgFirstDay)}</td><td className={s.r}>{fmtPct(g.belowOffer, 0)}</td>
              </tr>))}
            </Roll></tbody>
          </table>
        </section>)}

      <div data-box="">
      <h2 className={d.h2}>딜 목록 {!anchor && !named && <small>최근 상장 순</small>}</h2>
      {named && (
        <div className={d.likeHead} data-testid="name-head">
          <p><b>{named.name}</b>{gwaWa(named.name)} 비슷한 딜 {rows.length}곳. {rows.length > 0 ? '2016년 이후 상장에서 AI 추천, 같은 테마, 같은 업종(적으면 같은 분야까지) 순으로 찾았고 위 숫자에는 이 회사를 넣지 않았습니다.' : found.length > 0 ? `비슷한 딜 ${found.length}곳 가운데 기술평가 등급이 '${grade}'인 곳이 없습니다.` : '같은 테마나 업종으로 상장한 회사를 찾지 못했습니다.'}</p>
        </div>
      )}
      {anchor && (
        <div className={d.likeHead} data-testid="like-head">
          <p><b>{byId.get(like)?.name}</b>{gwaWa(byId.get(like)?.name ?? '')} 비슷한 IPO 딜 {rows.length}곳 (신고서 비교회사 먼저, 나머지는 AI 추천). 기준 회사를 고르면 기간·금액·시장·테마 조건은 쓰지 않습니다. <button type="button" className={s.reset} onClick={() => setLike('')}>조건으로 찾기</button></p>
          {anchor.peers.length > 0 && <p><span>신고서 비교회사</span> {anchor.peers.join(', ')}</p>}
        </div>
      )}
      {shown.length === 0 ? <p className={s.empty}>조건에 맞는 딜 없음</p> : (
        <div className={s.scroll} data-testid="deals">
          <table className={`${s.table} ${d.dealT}`}>
            <thead><tr>
              <th>회사</th><th>상장일</th><th>사업·테마</th><th className={s.r}>공모금액</th><th className={s.r}>확정공모가</th><th>밸류에이션</th><th>밴드</th>
              <th className={s.r}>기관경쟁률</th><th className={s.r}>일반경쟁률</th><th className={s.r}>첫날</th><th className={s.r}>현재</th><th>대표주관</th>
            </tr></thead>
            <tbody>{shown.map(r => {
              const v = valuationText(r.offer.valuation, r.offer.finalPrice, r.offer);
              const first = returnOf(r, r.prices.firstDayClose), cur = returnOf(r, r.prices.latest);
              const tr = trackLabel(r);
              return (
                <tr key={r.id} className={r.id === named?.id ? d.self : undefined}>
                  <td className={s.name}><Link href={`/company/${r.id}/`} {...(r.name.length > 8 ? { 'data-long': '' } : {})}><span data-testid="deal-name">{r.name}</span></Link>
                    <span className={d.meta} data-testid="deal-meta"><MarketTag market={r.market} />{leadBrokers(r).length > 0 && <span className={d.uw} data-testid="deal-uw">{leadBrokers(r).join('·')}</span>}</span>
                    {tr && <small className={d.tr}>{tr}</small>}{grades[r.id] && <small className={d.tr} data-testid="deal-grade">기술평가 {gradeText(grades[r.id])}</small>}</td>
                  <td>{fmtYMD(r.dates.listing)}</td>
                  <td className={d.biz} data-testid="deal-biz">
                    {themes[r.id]?.t.length ? <span className={d.tags}>{themes[r.id].t.slice(0, 3).map(t => <em key={t}>{t}</em>)}</span> : null}
                    {themes[r.id]?.b && <small className={d.basis} data-testid="theme-basis">테마 근거: {themes[r.id].b}</small>}
                    {(() => { const b = bizLine(r.name, themes[r.id]?.s, r.profile?.mainProducts); return b ? <span className={d.sum} data-testid="deal-sum">{b}</span> : null; })()}
                    <small className={d.kind}>{r.financials?.industry ?? (bizLine(r.name, themes[r.id]?.s, r.profile?.mainProducts) || themes[r.id] ? '' : DASH)}</small>
                    {why.get(r.id) && <span className={d.why} data-testid="deal-why">{why.get(r.id)}</span>}
                  </td>
                  <td className={s.r}>{eok(r.offer.amountKrw)}</td>
                  <td className={s.r}>{fmtWon(r.offer.finalPrice)}</td>
                  <td title={v?.title}>{v ? <>{v.main}{v.sub && <small className={d.tr}>{v.sub.split('\n').map(t => <span key={t} className={d.vl} data-testid="val-line">{t}</span>)}</small>}</> : DASH}</td>
                  <td>{bandPosition(r)?.replace('밴드 ', '') ?? DASH}</td>
                  <td className={s.r}>{fmtComp(r.results.institutionalCompetition)}</td>
                  <td className={s.r}>{fmtComp(r.results.retailCompetition)}</td>
                  <td className={`${s.r} ${tone(first)}`}>{fmtSignedPct(first)}</td>
                  <td className={`${s.r} ${tone(cur)}`}>{fmtSignedPct(cur)}</td>
                  <td className={d.brk}>{leadBrokers(r).join(', ') || DASH}</td>
                </tr>);
            })}</tbody>
          </table>
        </div>)}
      {like && anchor && (anchor.listed?.length ?? 0) > 0 && (
        <section className={d.likeListed} data-testid="like-listed">
          <h2>비슷한 상장사 <small>AI 추천, 국내 상장사 전체에서 사업이 비슷한 곳 (신고서 비교회사와는 별개)</small></h2>
          <ul>{anchor.listed!.map(x => (
            <li key={x.name} data-testid="like-listed-item"><b>{x.name}</b><span className={d.llMeta}>{MARKET_LABEL[x.market]}{x.industry ? `, ${x.industry}` : ''}</span><span className={d.llWhy}>{reasonWithoutName(x.reason, x.name)}</span></li>
          ))}</ul>
        </section>)}
      </div>
      <p className={s.note}>할인율은 실제 적용 할인율(1 − 확정공모가 ÷ 주당 평가가액). 수익률은 확정공모가(수정 공모가) 대비. 테마와 사업 요약은 첫 증권신고서의 사업의 개요에서 뽑은 것이고, 회색 글씨는 KIND 업종입니다.</p>
    </main>
  );
}
