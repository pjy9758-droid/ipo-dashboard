import type { IpoRecord } from './types';

/** 증권신고서 투자위험요소 제목 (data/risks.json): b 사업위험, c 회사위험, e 기타위험 */
export type RiskHeadings = { b: string[]; c: string[]; e: string[] };
export type RiskEntry = RiskHeadings | { none: true };

/** 위험 유형: 위에서부터 먼저 맞는 것 (자금 조달이 원재료 '조달'보다 먼저) */
const CATS: [string, RegExp][] = [
  ['기술특례·이익 미실현', /기술성장|기술특례|특례\s?(상장|적용)|이익\s?미실현/],
  ['관리종목·상장폐지', /관리\s?종목|상장\s?폐지/],
  ['자금 조달·공모자금', /자금\s?조달|공모\s?자금|추가\s?자금/],
  ['수익성·추정 실적', /수익성|추정\s?손익|추정\s?실적|적자|손실|성장성/],
  ['재무안정성·유동성', /재무\s?안정|유동성|차입|부채/],
  ['현금흐름', /현금\s?흐름/],
  ['매출채권·재고', /매출\s?채권|재고/],
  ['경기·전방산업', /경기|전방|업황|목표\s?시장|시장\s?성장|수요/],
  ['경쟁 심화', /경쟁/],
  ['매출처 편중', /편중|의존|매출처|거래처|고객|거래\s?관계/],
  ['원재료·공급망', /원재료|원자재|공급망|외주|조달|부품\s?수급/],
  ['정책·규제', /정책|규제|법규|법령|인허가|승인|정부\s?(지원|정책)/],
  ['지식재산권', /지적\s?재산|지식\s?재산|특허/],
  ['생산·설비·납기', /설비|증설|공장|생산\s?능력|시설\s?투자|납기|수주|양산|품질/],
  ['기술·제품 개발', /기술|연구\s?개발|개발|대체|진부화|임상|파이프라인/],
  ['신규·해외 사업', /신규\s?사업|신사업|해외|사업\s?확장|사업\s?다각화/],
  ['환경·안전', /환경|안전|화학/],
  ['핵심 인력', /인력|인재/],
  ['지배구조·경영권', /경영권|지배|최대주주|경영\s?(안정|독립)|독립성/],
  ['내부통제·공시', /내부\s?회계|내부\s?정보|공시|위법/],
  ['특수관계 거래', /특수\s?관계|관계\s?회사/],
  ['소송·분쟁', /소송|분쟁|우발/],
  ['환율', /환율|외환/],
  ['주식보상', /주식\s?보상|주식매수선택권/],
];

export function riskCategory(title: string): string {
  return CATS.find(([, re]) => re.test(title))?.[0] ?? '그 밖의 위험';
}

export interface RiskRow { category: string; count: number; share: number; examples: { id: string; name: string; title: string }[] }

/** 회사들이 신고서에 쓴 위험(사업·회사위험)을 유형별로: 쓴 회사 비율 순, 유형마다 예시 제목 */
export function riskBenchmark(records: IpoRecord[], risks: Record<string, RiskEntry>, maxExamples = 4): { companies: number; rows: RiskRow[] } {
  const by = new Map<string, { ids: Set<string>; examples: RiskRow['examples'] }>();
  let companies = 0;
  for (const r of records) {
    const h = risks[r.id];
    if (!h || 'none' in h) continue;
    companies++;
    for (const title of [...h.b, ...h.c]) {
      const cat = riskCategory(title);
      const g = by.get(cat) ?? { ids: new Set<string>(), examples: [] };
      if (!g.ids.has(r.id) && g.examples.length < maxExamples) g.examples.push({ id: r.id, name: r.name, title });
      g.ids.add(r.id);
      by.set(cat, g);
    }
  }
  const rows = [...by].map(([category, g]) => ({ category, count: g.ids.size, share: companies ? g.ids.size / companies : 0, examples: g.examples }));
  return { companies, rows: rows.sort((a, b) => b.count - a.count || a.category.localeCompare(b.category)) };
}
