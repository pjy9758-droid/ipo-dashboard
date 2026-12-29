import { splitSum, type OfferSplit } from './offer-split';
import type { IpoRecord, ListingType } from './types';
import type { Cell, Sheet } from './xlsx';
import { MARKET_LABEL, TYPE_LABEL, bandPosition, returnOf, trackLabel, canonModel, appliedDiscount } from './format';
import { leadBrokers, type brokerHistory, type BrokerRow, type Bucket } from './brokers';
import { gradeText, type TechGrades, type gradeStats } from './tech-grade';
import type { ThemeInfo, ModelStat, brokerCompare } from './pitch';
import { lossText, type EstimateRow, type Figures, type brokerAccuracy } from './estimates';
import { riskCategory, type RiskEntry, type RiskRow, type TitleRow } from './risks';
import type { leagueTable } from './league';
import { HOLDING_LABEL, valueHolding, type Holding } from './holdings';
import type { approvalRates, durations, sectorExpertise, sizeShare, themeMatrix, PickCo } from './compete';

/** 실무 화면마다 엑셀에 담을 시트. 화면에서 고른 조건 그대로, 접어 둔 줄까지 모두 담는다. 금액은 억원, 모르는 값은 빈칸 */
const eok = (x?: number | null) => (x == null ? null : x / 1e8);
const mil = (x?: number | null) => (x == null ? null : x / 100);   // 백만원 → 억원
const pp = (x?: number | null) => (x == null ? null : x / 100);    // 12.3(%) → 0.123

/** 마지막 시트: 어떤 조건으로 언제 받은 자료인지 */
export const noteSheet = (rows: [string, string][]): Sheet => ({ name: '안내', cols: [['항목', 'text', 16], ['내용', 'text', 80]], rows: [...rows, ['단위', '금액은 억원, 빈칸은 미확인이거나 해당 없음'], ['출처', 'https://ipoipoipo.com']] });

type Compare = ReturnType<typeof brokerCompare>; type Grades = ReturnType<typeof gradeStats>;
export function dealSheets(x: { rows: IpoRecord[]; themes: ThemeInfo; grades: TechGrades; why: Map<string, string>; models: ModelStat[]; brokers: Compare; byGrade: Grades }): Sheet[] {
  const stat = (b: Compare[number] | Grades[number]): Cell[] => [b.aboveBand, b.medianComp, b.avgFirstDay, b.belowOffer];
  return [
    { name: '딜 목록', cols: [['회사', 'text', 22], ['시장'], ['상장일', 'date'], ['트랙', 'text', 20], ['기술평가'], ['테마', 'text', 24], ['업종', 'text', 28], ['주요 제품', 'text', 36], ['공모금액(억원)', 'num', 14], ['확정공모가(원)', 'int', 14], ['밸류에이션', 'text', 14], ['적용 배수', 'num'], ['주당 평가가액(원)', 'num', 16], ['할인율', 'pct'], ['밴드'], ['기관경쟁률(대 1)', 'num', 15], ['일반경쟁률(대 1)', 'num', 15], ['첫날 수익률', 'pct'], ['현재 수익률', 'pct'], ['대표주관', 'text', 20], ['비슷한 이유', 'text', 60]],
      rows: x.rows.map(r => { const v = r.offer.valuation; return [r.name, r.market && MARKET_LABEL[r.market], r.dates.listing, trackLabel(r), x.grades[r.id] && gradeText(x.grades[r.id]), x.themes[r.id]?.t.join(', '), r.financials?.industry, r.profile?.mainProducts, eok(r.offer.amountKrw), r.offer.finalPrice,
        v && canonModel(v.model), v?.multiple, v?.perShare, pp(appliedDiscount(r.offer.finalPrice, v, r.offer)), bandPosition(r)?.replace('밴드 ', ''), r.results.institutionalCompetition, r.results.retailCompetition, returnOf(r, r.prices.firstDayClose), returnOf(r, r.prices.latest), leadBrokers(r).join(', '), x.why.get(r.id)]; }) },
    { name: '밸류에이션 방법', cols: [['밸류에이션 방법', 'text', 20], ['건수', 'int'], ['배수(중간값)', 'num', 14], ['할인율(중간값)', 'pct', 15]], rows: x.models.map(m => [m.model, m.count, m.medianMultiple, pp(m.medianDiscount)]) },
    { name: '증권사 비교', cols: [['증권사'], ['딜', 'int'], ['공모금액(억원)', 'num', 14], ['상단 이상', 'pct'], ['기관경쟁률(대 1)', 'num', 15], ['첫날 수익률', 'pct'], ['공모가 미만', 'pct']], rows: x.brokers.map(b => [b.broker, b.count, eok(b.amount), ...stat(b)]) },
    { name: '기술평가 등급별', cols: [['등급'], ['딜', 'int'], ['할인율', 'pct'], ['상단 이상', 'pct'], ['기관경쟁률(대 1)', 'num', 15], ['첫날 수익률', 'pct'], ['공모가 미만', 'pct']], rows: x.byGrade.map(g => [g.group, g.count, pp(g.medianDiscount), ...stat(g)]) },
  ];
}

export function riskSheets(x: { rows: RiskRow[]; titles: TitleRow[]; pool: IpoRecord[]; risks: Record<string, RiskEntry>; anchor?: string; gap: RiskRow[]; own: string[] }): Sheet[] {
  return [
    { name: '위험 유형', cols: [['위험 유형', 'text', 26], ['쓴 회사(곳)', 'int'], ['비율', 'pct']], rows: x.rows.map(r => [r.category, r.count, r.share]) },
    { name: '예시 제목', cols: [['위험 유형', 'text', 26], ['회사', 'text', 22], ['제목', 'text', 90]], rows: x.rows.flatMap(r => r.examples.map(e => [r.category, e.name, e.title])) },
    ...(x.anchor ? [
      { name: '빠진 흔한 위험', cols: [['기준 회사', 'text', 20], ['위험 유형', 'text', 26], ['쓴 회사(곳)', 'int'], ['비율', 'pct'], ['예시 제목', 'text', 90]], rows: x.gap.map(r => [x.anchor, r.category, r.count, r.share, r.examples.slice(0, 4).map(e => `${e.name}: ${e.title}`).join(' / ')]) },
      { name: '기준 회사만 쓴 위험', cols: [['기준 회사', 'text', 20], ['위험 유형', 'text', 26], ['제목', 'text', 90]], rows: x.own.map(t => [x.anchor, riskCategory(t), t]) },
    ] as Sheet[] : []),
    ...(x.titles.length ? [{ name: '많이 쓴 제목', cols: [['제목', 'text', 70], ['위험 유형', 'text', 26], ['쓴 회사(곳)', 'int'], ['회사', 'text', 80]], rows: x.titles.map(t => [t.title, t.category, t.count, t.companies.map(c => c.name).join(', ')]) } as Sheet] : []),
    { name: '회사별 위험 제목', cols: [['회사', 'text', 22], ['상장일', 'date'], ['구분'], ['위험 유형', 'text', 26], ['제목', 'text', 90]],
      rows: x.pool.flatMap(r => { const h = x.risks[r.id]; return !h || 'none' in h ? [] : ([['사업위험', h.b], ['회사위험', h.c], ['기타위험', h.e]] as const).flatMap(([k, ts]) => ts.map(t => [r.name, r.dates.listing, k, riskCategory(t), t])); }) },
  ];
}

export function estimateSheets(x: { rows: EstimateRow[]; trackOf: (id: string) => string; brokers: ReturnType<typeof brokerAccuracy> }): Sheet[] {
  const line = (r: EstimateRow, y: { year: string; used: boolean; est: Figures; act: Figures | null; revRate: number | null; netRate: number | null }): Cell[] =>
    [r.name, r.listing, r.brokers.join(', '), x.trackOf(r.id) || '미확인', y.year, y.used ? '사용' : '사용 안 함', mil(y.est.rev), mil(y.act?.rev), y.revRate, mil(y.est.op), mil(y.act?.op), mil(y.est.net), mil(y.act?.net), lossText(y.netRate) ?? y.netRate, r.ok ? '' : '확인 필요'];
  return [
    { name: '추정과 실적', cols: [['회사', 'text', 22], ['상장일', 'date'], ['대표주관', 'text', 20], ['트랙', 'text', 20], ['연도', 'text', 8], ['공모가 산정', 'text', 12], ['추정 매출(억원)', 'num', 15], ['실제 매출(억원)', 'num', 15], ['매출 달성률', 'pct'], ['추정 영업이익(억원)', 'num', 18], ['실제 영업이익(억원)', 'num', 18], ['추정 순이익(억원)', 'num', 17], ['실제 순이익(억원)', 'num', 17], ['순이익 달성률', 'pct', 14], ['비고']],
      rows: x.rows.flatMap(r => [r, ...r.others].sort((a, b) => a.year.localeCompare(b.year, 'ko')).map(y => line(r, y))) },
    { name: '대표주관별 정확도', cols: [['대표주관'], ['회사(곳)', 'int'], ['매출 달성률 중간값', 'pct', 18], ['순이익 달성률 중간값', 'pct', 20], ['순이익 달성 비율', 'pct', 16]], rows: x.brokers.map(b => [b.broker, b.count, b.revMedian, lossText(b.netMedian) ?? b.netMedian, b.hit]) },
  ];
}

/** 엑셀의 회사 목록은 오래된 날부터. 화면의 목록은 최신순으로 정렬돼 있어 뒤집은 사본을 쓴다 */
const oldestFirst = <T,>(list: T[]): T[] => [...list].reverse();

const BUCKET: Record<Bucket, string> = { approved: '승인', rejected: '미승인', withdrawn: '철회', pending: '대기' };
export function brokerSheets(x: { names: string[]; years: { year: number; rows: BrokerRow[] }[]; /** 이름을 눌러 펼친 증권사의 여러 해 이력 */ history?: { broker: string } & ReturnType<typeof brokerHistory> }): Sheet[] {
  const ys = x.years.filter((y, i, a) => a.findIndex(z => z.year === y.year) === i);
  return [
    { name: '심사 청구 순위', cols: [['순위', 'int', 7], ['증권사'], ...ys.flatMap(({ year }) => (['청구', '승인', '미승인', '철회', '대기'].map(k => [`${year}년 ${k}`, 'int', 13]) as Sheet['cols']).concat([[`${year}년 승인율`, 'pct', 14]]))],
      rows: x.names.map((b, i) => [i + 1, b, ...ys.flatMap(({ rows }) => { const r = rows.find(z => z.broker === b); return [r?.filed ?? 0, r?.approved ?? 0, r?.rejected ?? 0, r?.withdrawn ?? 0, r?.pending ?? 0, r?.approvalRate]; })]) },
    { name: '청구 회사', cols: [['증권사'], ['회사', 'text', 24], ['시장'], ['청구일', 'date'], ['결과'], ['트랙', 'text', 20]], rows: ys.flatMap(({ rows }) => x.names.flatMap(b => oldestFirst(rows.find(r => r.broker === b)?.companies ?? []).map(c => [b, c.name, c.market, c.filed, BUCKET[c.bucket], c.track]))) },
    ...(x.history ? [
      { name: `${x.history.broker} 연도별`, cols: [['연도', 'int', 8], ...['청구', '승인', '미승인', '철회', '대기'].map(k => [k, 'int', 9]), ['승인율', 'pct', 12]] as Sheet['cols'], rows: x.history.years.map(y => [y.year, y.filed, y.approved, y.rejected, y.withdrawn, y.pending, y.approvalRate]) },
      { name: `${x.history.broker} 회사`, cols: [['회사', 'text', 24], ['시장'], ['청구일', 'date'], ['결과'], ['트랙', 'text', 20]] as Sheet['cols'], rows: oldestFirst(x.history.years).flatMap(y => oldestFirst(y.companies).map(c => [c.name, c.market, c.filed, BUCKET[c.bucket], c.track])) }] : []),
  ];
}

const ROLE = { lead: '대표주관', co: '공동주관', under: '인수단' } as const;
export function leagueSheets(rows: ReturnType<typeof leagueTable>['rows']): Sheet[] {
  return [
    { name: '리그테이블', cols: [['순위', 'int', 7], ['증권사'], ['인수금액(억원)', 'num', 14], ['점유율', 'pct'], ['대표주관 몫(억원)', 'num', 16], ['공동주관 몫(억원)', 'num', 16], ['인수단 몫(억원)', 'num', 16], ['대표주관(건)', 'int'], ['공동주관(건)', 'int'], ['인수단(건)', 'int'], ['대표 딜 평균(억원)', 'num', 17], ['최대 대표 딜', 'text', 22], ['최대 딜 금액(억원)', 'num', 17], ['인수수수료(억원)', 'num', 16], ['수수료율', 'pct'], ['최근 대표주관', 'text', 22], ['최근 상장일', 'date']],
      rows: rows.map((r, i) => [i + 1, r.broker, eok(r.amount), r.share, eok(r.byRole.lead), eok(r.byRole.co), eok(r.byRole.under), r.deals.lead, r.deals.co, r.deals.under, eok(r.avgLeadDeal), r.largestLead?.name, eok(r.largestLead?.amount), r.fee ? eok(r.fee) : null, r.feeRate, r.recentLead?.name, r.recentLead?.date]) },
    { name: '참여한 상장', cols: [['증권사'], ['회사', 'text', 24], ['상장일', 'date'], ['역할'], ['인수금액(억원)', 'num', 14], ['트랙', 'text', 20]], rows: rows.flatMap(r => oldestFirst(r.dealList).map(d => [r.broker, d.name, d.date, ROLE[d.role], d.amount ? eok(d.amount) : null, d.track])) },
  ];
}

export function holdingSheets(rows: Holding[], prices: Record<string, { latest?: number; latestDate?: string; offerPrice?: number }>): Sheet[] {
  return [{ name: '보유 물량', cols: [['매도 가능일', 'date', 12], ['회사', 'text', 22], ['주관사', 'text', 18], ['구분'], ['수량(주)', 'int'], ['취득가·행사가(원)', 'int', 17], ['현재가(원)', 'int'], ['현재가 기준일', 'date', 14], ['수익률', 'pct'], ['취득금액(억원)', 'num', 14], ['평가손익(억원)', 'num', 14], ['상장일', 'date'], ['행사 마감일', 'date', 12], ['비고', 'text', 60], ['공시', 'text', 60]],
    rows: rows.map(h => { const v = valueHolding(h, prices[h.recordId]); return [h.sellableFrom, h.company, h.broker, HOLDING_LABEL[h.kind], h.shares, v.cost, v.price, v.priceDate, v.ret, eok(h.amountKrw ?? (v.cost ? v.cost * h.shares : undefined)), eok(v.gain), h.listing, h.until, [v.belowStrike && '행사가 미달', h.unconfirmed && '취득 미확인', h.note?.replace(/ · /g, ', ')].filter(Boolean).join(', '), h.source]; }) }];
}

type Matrix = { cols: string[]; rows: { broker: string; total: number; top?: string | null; cells: Record<string, PickCo[]> }[] };
export function competeSheets(x: { sector: ReturnType<typeof sectorExpertise>; theme: ReturnType<typeof themeMatrix>; sizes: ReturnType<typeof sizeShare>; approval: ReturnType<typeof approvalRates>; dur: ReturnType<typeof durations> }): Sheet[] {
  const matrix = (name: string, word: string, m: Matrix): Sheet => ({ name, cols: [['증권사'], ['상장(곳)', 'int', 10], [`주력 ${word}`, 'text', 18], ...m.cols.map(c => [c, 'int', 13] as Sheet['cols'][number])], rows: m.rows.map(r => [r.broker, r.total, r.top, ...m.cols.map(c => r.cells[c]?.length ?? 0)]) });
  const cos = (name: string, word: string, m: Matrix): Sheet => ({ name, cols: [['증권사'], [word, 'text', 18], ['회사', 'text', 24], ['시장']], rows: m.rows.filter(r => r.broker !== '전체').flatMap(r => m.cols.flatMap(c => (r.cells[c] ?? []).map(p => [r.broker, c, p.name, p.market && MARKET_LABEL[p.market]]))) });
  const th: Matrix = { cols: x.theme.cols, rows: [{ broker: '전체', total: x.theme.totals.total, top: x.theme.cols[0], cells: x.theme.totals.companies }, ...x.theme.rows] };
  const se: Matrix = { cols: x.sector.sectors, rows: [{ broker: '전체', total: x.sector.totals.total, top: x.sector.sectors[0], cells: x.sector.totals.companies }, ...x.sector.rows.map(r => ({ ...r, cells: r.companies }))] };
  return [
    matrix('테마별', '테마', th), cos('테마별 회사', '테마', th), matrix('섹터별', '섹터', se), cos('섹터별 회사', '섹터', se),
    { name: '규모별 점유율', cols: [['공모 규모', 'text', 20], ['증권사'], ['딜(건)', 'int'], ['건수 점유율', 'pct'], ['공모금액(억원)', 'num', 14], ['금액 점유율', 'pct']], rows: x.sizes.flatMap(b => b.ranks.map(r => [b.label, r.broker, r.n, r.share, eok(r.amount), r.amountShare])) },
    { name: '예비심사 승인율', cols: [['증권사'], ['결과(건)', 'int'], ['승인', 'int'], ['미승인', 'int'], ['철회', 'int'], ['승인율', 'pct'], ['철회율', 'pct']], rows: x.approval.map(r => [r.broker, r.total, r.approved, r.rejected, r.withdrawn, r.approvalRate, r.withdrawalRate]) },
    { name: '걸린 기간', cols: [['증권사'], ['상장(곳)', 'int'], ['청구→심사 결과(일)', 'num', 18], ['결과→신고서(일)', 'num', 16], ['신고서→상장(일)', 'num', 16], ['청구→상장(일)', 'num', 15]], rows: x.dur.map(r => [r.broker, r.n, r.review, r.toFiling, r.toListing, r.total]) },
  ];
}

export const typesText = (types: ListingType[]) => types.map(t => TYPE_LABEL[t]).join(', ') || '없음';

/** 공모비율: 실무자가 요청한 양식 순서 그대로, 단위 억원 */
export function ratioSheets({ year, rows, all }: { year: string; rows: OfferSplit[]; all: OfferSplit[] }): Sheet[] {
  const cols: Sheet['cols'] = [['회사명', 'text', 24], ['상장일', 'date'], ['공모금액(억원)', 'num', 16], ['신주모집액(억원)', 'num', 16], ['구주매출액(억원)', 'num', 16], ['공모비율', 'pct', 12], ['신주모집비율', 'pct', 13], ['구주매출비율', 'pct', 13], ['공모 시총(억원)', 'num', 16], ['상장주식 중 신주', 'pct', 15], ['상장주식 중 구주', 'pct', 15], ['첫날 유통', 'pct', 12], ['인수수수료율', 'pct', 13], ['인수수수료(억원)', 'num', 16], ['주관사', 'text', 24], ['트랙', 'text', 14]];
  const e = (x: number | null) => (x == null ? '미확인' : x / 1e8), line = (x: OfferSplit): Cell[] => [x.name, x.listing, x.amount / 1e8, e(x.fresh), e(x.old), x.ratio ?? '미확인', x.fresh == null ? '미확인' : x.fresh / x.amount, x.old == null ? '미확인' : x.old / x.amount, e(x.cap), ...[x.fresh, x.old].map(v => (v == null || x.ratio == null ? '미확인' : x.ratio * v / x.amount)), x.free ?? '미확인', x.fee == null ? '미확인' : x.fee / x.amount, e(x.fee), x.lead.join(', '), x.track ?? '미확인'];
  const years = [...new Set(all.map(x => x.listing.slice(0, 4)))].sort().reverse();
  return [{ name: `${year}년`, cols, rows: rows.map(line) }, { name: '전체 연도', cols, rows: [...all].sort((a, b) => b.listing.localeCompare(a.listing, 'ko')).map(line) },
    { name: '연도별 합계', cols: [['연도', 'text', 8], ['회사(곳)', 'int'], ['공모금액(억원)', 'num', 16], ['신주모집액(억원)', 'num', 16], ['구주매출액(억원)', 'num', 16], ['공모비율 중간값', 'pct', 15], ['신주모집비율', 'pct', 13], ['구주매출비율', 'pct', 13], ['구주매출 회사(곳)', 'int', 16], ['신주·구주 미확인(곳)', 'int', 18]],
      rows: years.map(y => { const g = all.filter(x => x.listing.startsWith(y)), t = splitSum(g); return [y, g.length, t.amount / 1e8, t.fresh / 1e8, t.old / 1e8, t.median, t.freshPct, t.freshPct == null ? null : 1 - t.freshPct, t.sellers, t.unknown]; }) }];
}
