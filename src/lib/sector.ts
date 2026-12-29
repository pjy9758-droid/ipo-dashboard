import type { IpoRecord } from './types';
import { returnOf } from './format';
import { median as medianOf } from './pricing';
import { medianInstitutionalCompetition } from './stats';
import { groupOf, THEMES } from './themes';

/** 한국표준산업분류(KSIC) 코드를 IPO 통계용 섹터로 묶는다. 앞자리가 가장 길게 맞는 규칙을 쓴다 */
export const SECTORS = ['바이오·헬스케어', '반도체', '2차전지', '전자·전기장비', 'IT·소프트웨어', '기계·운송장비',
  '화학·소재', '소비재·유통', '콘텐츠·미디어', '금융', '기타'] as const;
export type Sector = typeof SECTORS[number];

const RULES: [string, Sector][] = [
  // 바이오·헬스케어: 의약품(21), 의료용 기기(271), 자연과학·공학 연구개발(701, 상장 바이오 회사 대부분), 보건(86)
  ['21', '바이오·헬스케어'], ['271', '바이오·헬스케어'], ['701', '바이오·헬스케어'], ['86', '바이오·헬스케어'],
  // 반도체: 반도체(261), 반도체 제조용 기계(29271)
  ['261', '반도체'], ['29271', '반도체'],
  // 2차전지: 축전지(28202), 일차전지(28201)
  ['28202', '2차전지'], ['28201', '2차전지'],
  // 소비재: 화장품(2042)은 화학(20)보다 먼저
  ['2042', '소비재·유통'],
  ['20', '화학·소재'], ['22', '화학·소재'], ['23', '화학·소재'], ['24', '화학·소재'],
  ['26', '전자·전기장비'], ['28', '전자·전기장비'], ['273', '전자·전기장비'],
  ['58', 'IT·소프트웨어'], ['61', 'IT·소프트웨어'], ['62', 'IT·소프트웨어'], ['63', 'IT·소프트웨어'],
  ['25', '기계·운송장비'], ['27', '기계·운송장비'], ['29', '기계·운송장비'], ['30', '기계·운송장비'], ['31', '기계·운송장비'],
  ['10', '소비재·유통'], ['11', '소비재·유통'], ['13', '소비재·유통'], ['14', '소비재·유통'], ['15', '소비재·유통'],
  ['32', '소비재·유통'], ['33', '소비재·유통'], ['46', '소비재·유통'], ['47', '소비재·유통'], ['55', '소비재·유통'], ['56', '소비재·유통'],
  ['59', '콘텐츠·미디어'], ['60', '콘텐츠·미디어'], ['90', '콘텐츠·미디어'], ['91', '콘텐츠·미디어'],
  ['64', '금융'], ['65', '금융'], ['66', '금융'],
];
const SORTED = [...RULES].sort((a, b) => b[0].length - a[0].length);

export function sectorOf(code?: string): Sector | undefined {
  if (!code) return undefined;
  return SORTED.find(([p]) => code.startsWith(p))?.[1] ?? '기타';
}


export interface SectorRow {
  sector: Sector | '미분류'; count: number; amount: number;
  medianInst: number | null; avgFirstDay: number | null; avgCurrent: number | null; medFirstDay: number | null; medCurrent: number | null;
  companies: IpoRecord[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fin = (x: number | undefined): x is number => x != null && Number.isFinite(x);

/** 섹터별 상장 통계 (일반·스팩합병 상장, 오늘까지 상장). year 가 있으면 그해 상장만. 수요예측·수익률은 일반 상장만 */
export function sectorStats(records: IpoRecord[], codes: Record<string, string>, year: number | null, today: string): SectorRow[] {
  const listed = records.filter(r => (r.listingType === 'general' || r.listingType === 'spac_merger') && r.dates.listing
    && r.dates.listing <= today && (year === null || r.dates.listing.startsWith(String(year))));
  const groups = new Map<SectorRow['sector'], IpoRecord[]>();
  for (const r of listed) {
    const s = sectorOf(codes[r.id]) ?? '미분류';
    groups.set(s, [...(groups.get(s) ?? []), r]);
  }
  const order = (s: SectorRow['sector']) => (s === '미분류' ? 99 : SECTORS.indexOf(s));
  return [...groups].map(([sector, rs]) => {
    const gen = rs.filter(r => r.listingType === 'general');
    return {
      sector, count: rs.length, amount: rs.reduce((a, r) => a + (r.offer.amountKrw ?? 0), 0),
      medianInst: gen.length ? medianInstitutionalCompetition(gen) : null,
      avgFirstDay: mean(gen.map(r => returnOf(r, r.prices.firstDayClose)).filter(fin)),
      avgCurrent: mean(gen.map(r => returnOf(r, r.prices.latest)).filter(fin)),
      medFirstDay: medianOf(gen.map(r => returnOf(r, r.prices.firstDayClose)).filter(fin)), medCurrent: medianOf(gen.map(r => returnOf(r, r.prices.latest)).filter(fin)),
      companies: [...rs].sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!, 'ko')),
    };
  }).sort((a, b) => (a.sector === '미분류' ? 1 : 0) - (b.sector === '미분류' ? 1 : 0) || b.count - a.count || order(a.sector) - order(b.sector));
}

export interface ThemeRow {
  theme: string; group: string; count: number; amount: number;
  medianInst: number | null; avgFirstDay: number | null; avgCurrent: number | null; medFirstDay: number | null; medCurrent: number | null; companies: IpoRecord[];
}

/** 테마별 상장 (첫 증권신고서 사업 내용으로 붙인 테마). 회사마다 대표 테마 하나 (불러올 때 정함). 상장 많은 테마부터 */
export function themeStats(records: IpoRecord[], themes: Record<string, string[]>, year: number | null, today: string): { rows: ThemeRow[]; covered: number; listed: number } {
  const listed = records.filter(r => (r.listingType === 'general' || r.listingType === 'spac_merger') && r.dates.listing
    && r.dates.listing <= today && (year === null || r.dates.listing.startsWith(String(year))));
  const groups = new Map<string, IpoRecord[]>();
  for (const r of listed) for (const t of themes[r.id] ?? []) groups.set(t, [...(groups.get(t) ?? []), r]);
  const rows = [...groups].map(([theme, rs]) => {
    const gen = rs.filter(r => r.listingType === 'general');
    return {
      theme, group: groupOf(theme) ?? '', count: rs.length, amount: rs.reduce((a, r) => a + (r.offer.amountKrw ?? 0), 0),
      medianInst: gen.length ? medianInstitutionalCompetition(gen) : null,
      avgFirstDay: mean(gen.map(r => returnOf(r, r.prices.firstDayClose)).filter(fin)),
      avgCurrent: mean(gen.map(r => returnOf(r, r.prices.latest)).filter(fin)),
      medFirstDay: medianOf(gen.map(r => returnOf(r, r.prices.firstDayClose)).filter(fin)), medCurrent: medianOf(gen.map(r => returnOf(r, r.prices.latest)).filter(fin)),
      companies: [...rs].sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!, 'ko')),
    };
  }).sort((a, b) => b.count - a.count || THEMES.indexOf(a.theme) - THEMES.indexOf(b.theme));
  return { rows, covered: listed.filter(r => (themes[r.id] ?? []).length).length, listed: listed.length };
}
