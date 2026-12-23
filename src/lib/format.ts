import type { IpoRecord, ListingTrack, ListingType, Market, Stage } from './types';

export const DASH = '—';
export const MARKET_LABEL: Record<Market, string> = { KOSPI: '코스피', KOSDAQ: '코스닥', KONEX: '코넥스' };
export const TYPE_LABEL: Record<ListingType, string> = { general: '일반', spac: '스팩', reit: '리츠', transfer: '이전상장', spac_merger: '스팩합병', relisting: '재상장' };
export const TRACK_LABEL: Record<ListingTrack, string> = { general: '일반', tech: '기술특례', growth: '성장성 추천', unprofitable: '이익미실현', bizmodel: '사업모델 특례' };
/** 상장 트랙. 일반 상장은 DART 신고서에서 확인한 특례 트랙만, 스팩·리츠·이전상장 등은 그 유형 */
export function trackLabel(r: IpoRecord): string | undefined {
  if (r.listingType !== 'general') return TYPE_LABEL[r.listingType];
  // '일반'은 신고서 위험요소를 읽고 특례 제목이 없던 회사만 (못 읽은 회사는 트랙 없음)
  return r.track ? TRACK_LABEL[r.track] : undefined;
}
export const STAGE_LABEL: Record<Stage, string> = {
  pre_review: '예비심사 중', approved: '심사 승인', filed: '신고서 제출', demand_forecast: '수요예측',
  subscription: '청약', listing_scheduled: '상장 예정', listed: '상장', rejected: '미승인', withdrawn: '철회',
};

const n1 = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const n0 = new Intl.NumberFormat('ko-KR');

export const fmtComp = (x?: number | null) => (x == null ? DASH : `${n1.format(x)}:1`);
export const fmtPct = (x?: number | null, digits = 1) => (x == null ? DASH : `${(x * 100).toFixed(digits)}%`);
export const fmtSignedPct = (x?: number | null) => (x == null ? DASH : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`);
export const fmtWon = (x?: number | null) => (x == null ? DASH : `${n0.format(x)}원`);
export const fmtMD = (d?: string) => (d ? `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}` : DASH);

/** 사이트의 날짜 표기: 25.11.13 (2000년 전은 헷갈리지 않게 1997.3.2). 날짜가 아닌 글자('수집 전')는 그대로 */
export const fmtYMD = (d?: string) => (!d ? DASH : /^\d{4}-\d\d-\d\d/.test(d) ? `${d < '2000' ? d.slice(0, 4) : d.slice(2, 4)}.${fmtMD(d)}` : d);
/** 문장 안의 2026-12-23을 사이트 표기로 */
export const shortDates = (text: string) => text.replace(/\b\d{4}-\d\d-\d\d(?!\d)/g, d => fmtYMD(d));

/** 큰 금액: 1조 이상 '4.8조원', 아니면 '3,200억원' */
export function fmtKrwBig(x: number): string {
  if (x >= 1e12) return `${(x / 1e12).toFixed(1)}조원`;
  return `${n0.format(Math.round(x / 1e8))}억원`;
}

/** 백만원 단위 금액을 억원으로 (1억 미만은 백만원 그대로) */
export function fmtMil(x: number | undefined): string {
  if (x == null) return DASH;
  if (x === 0) return '0';
  if (Math.abs(x) < 100) return `${n0.format(x)}백만`;
  return `${n0.format(Math.round(x / 100))}억`;
}

/** 희망공모가 범위 안 확정공모가 위치 */
export function bandPosition(r: IpoRecord): string | undefined {
  const { finalPrice: p, priceBandLow: lo, priceBandHigh: hi } = r.offer;
  if (p == null || lo == null || hi == null) return undefined;
  if (p > hi) return '밴드 상단 초과';
  if (p === hi) return '밴드 상단';
  if (p > lo) return '밴드 내';
  if (p === lo) return '밴드 하단';
  return '밴드 하단 미만';
}

/** 수익률 기준 공모가. KIND 주가는 상장 뒤 분할·병합에 맞춰 고친 값이라 공모가도 KIND '(수정) 공모가'로 맞춘다 */
export const offerBase = (r: IpoRecord): number | undefined => r.prices.adjOfferPrice ?? r.offer.finalPrice;
/** 공모가 대비 수익률 (예: 0.5 = +50%) */
export const returnOf = (r: IpoRecord, px?: number): number | undefined => {
  const b = offerBase(r);
  return b && px ? px / b - 1 : undefined;
};

/** 밸류에이션 방법 이름 하나로: 'PER(주가수익비율)' → 'PER', 'EV / EBITDA' → 'EV/EBITDA' */
export const canonModel = (m: string) => m.replace(/\s*\(.*?\)\s*/g, '').replace(/\s*\/\s*/g, '/').trim();

/** 실제 적용 할인율(%) = 1 − 확정공모가 ÷ 주당 평가가액. 확정공모가 전에는 알 수 없다 */
type Band = { priceBandLow?: number; priceBandHigh?: number };
/** 주당 평가가액이 비었으면 희망공모가 상·하단과 신고서 할인율 범위로 되짚는다. 두 값이 3% 넘게 어긋나면 모르는 것으로 둔다 */
const impliedPerShare = (p: number, v: import('./types').Valuation, b: Band): number | undefined => {
  if (!v.discount || !b.priceBandLow || !b.priceBandHigh) return undefined;
  const hi = b.priceBandHigh / (1 - v.discount[0] / 100), lo = b.priceBandLow / (1 - v.discount[1] / 100);
  if (Math.abs(hi / lo - 1) >= 0.03) return undefined;
  const at = b.priceBandHigh > b.priceBandLow ? Math.min(1, Math.max(0, (p - b.priceBandLow) / (b.priceBandHigh - b.priceBandLow))) : 1;
  return lo + (hi - lo) * at;   // 상단이면 신고서의 낮은 할인율, 하단이면 높은 할인율이 그대로 나온다
};
export const appliedDiscount = (finalPrice?: number, v?: import('./types').Valuation, band: Band = {}): number | undefined => {
  if (!finalPrice || !v) return undefined;
  const per = v.perShare ?? impliedPerShare(finalPrice, v, band);
  return per ? (1 - finalPrice / per) * 100 : undefined;
};

/** 밸류에이션 한 칸: 방법 'EV/EBITDA', 그 아래 '17.9배' / '할인 18.0%' (줄바꿈으로 나눔), 마우스 설명 */
export function valuationText(v?: import('./types').Valuation, finalPrice?: number, band?: Band): { main: string; sub: string; title: string } | undefined {
  if (!v) return undefined;
  const disc = appliedDiscount(finalPrice, v, band);
  // 확정 전에는 신고서에 적힌 할인율 범위
  const range = !finalPrice && v.discount ? `할인 ${v.discount[0].toFixed(1)}~${v.discount[1].toFixed(1)}%` : undefined;
  return {
    main: canonModel(v.model),
    sub: [v.multiple != null && `${v.multiple.toFixed(1)}배`, disc != null ? `할인 ${disc.toFixed(1)}%` : range].filter(Boolean).join('\n'),
    title: [canonModel(v.model), v.basis, v.multiple != null && `배수 ${v.multiple}배`, v.perShare != null && `주당 평가가액 ${v.perShare.toLocaleString('ko-KR')}원`,
      disc != null && `적용 할인율 ${disc.toFixed(1)}% (확정공모가 ÷ 주당 평가가액)`, range && `신고서 할인율 범위 ${range.replace('할인 ', '')}`].filter(Boolean).join(', '),
  };
}

/** 일정 연기 설명: '수요예측 12.8 → 1.15 · 청약 12.17 → 1.26 · 희망공모가 18,000~20,000원 → 15,000~18,000원' */
export function postponedText(r: IpoRecord): string | undefined {
  const p = r.postponed; if (!p) return undefined;
  const md = (d?: string) => (d ? `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}` : undefined);
  const parts: string[] = [];
  if (p.demandForecastStart && r.dates.demandForecastStart) parts.push(`수요예측 ${md(p.demandForecastStart)} → ${md(r.dates.demandForecastStart)}`);
  if (p.subscriptionStart && r.dates.subscriptionStart) parts.push(`청약 ${md(p.subscriptionStart)} → ${md(r.dates.subscriptionStart)}`);
  if (p.priceBandLow && p.priceBandHigh && r.offer.priceBandLow && r.offer.priceBandHigh)
    parts.push(`희망공모가 ${n0.format(p.priceBandLow)}~${n0.format(p.priceBandHigh)}원 → ${n0.format(r.offer.priceBandLow)}~${n0.format(r.offer.priceBandHigh)}원`);
  return parts.join(', ');
}


/** 이름 뒤에 붙일 '과'/'와' (받침 있으면 과). 한글로 끝나지 않으면 '과(와)' */
export function gwaWa(name: string): string {
  const c = name.trim().slice(-1).charCodeAt(0);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return '과(와)';
  return (c - 0xac00) % 28 ? '과' : '와';
}

/** AI 추천 이유 앞에 붙은 "회사명:"을 뗀다 (이름은 바로 앞에 이미 보임) */
export function reasonWithoutName(reason: string, name: string): string {
  const t = reason.trimStart();
  return t.startsWith(name) && /^\s*[:：]/.test(t.slice(name.length)) ? t.slice(name.length).replace(/^\s*[:：]\s*/, '') : reason;
}

const GLOSSARY = /용어|해설|약어|이해도를\s*제고/;
/** 문장 앞에 붙은 절 제목: '가. 사업의 내용', '(1) 사업의 개황', '1) 산업의 특성' */
export const SECTION_HEAD = /^(\(?[0-9가-하]{1,2}[.)]\s*)?(사업의\s*(내용|개요|개황)|사업\s*(개요|개황)|산업의\s*특성|개요|개황)\s*/;
/** 저장된 한 줄 사업 요약 중 용어 해설·잘린 문장은 보이지 않게 */
export function cleanBizSummary(s: string | undefined): string {
  const t = (s ?? '').trim();
  if (!t || GLOSSARY.test(t) || !/[다요]\.$/.test(t)) return '';
  return stripLeadHeading(t);
}

const MARK = /^\(?([0-9]{1,2}|[가나다라마바사아자차카타파하])[.)]\s*/;
/** 문장 앞의 '(중략)', '가. ○○ 현황 (1) ○○' 같은 제목을 떼고 회사 설명이 시작하는 곳부터 */
export function stripLeadHeading(text: string): string {
  let t = text.trim().replace(/^\(중략\)\s*/, '');
  if (!MARK.test(t)) return t.replace(SECTION_HEAD, '');
  const at = t.slice(0, 80).search(/당사|동사|\(주\)|㈜/);
  if (at > 0) { let i = at; while (i > 0 && !/\s/.test(t[i - 1])) i--; return t.slice(i); }
  for (let k = 0; k < 4 && MARK.test(t); k++)
    t = t.replace(/^\(?([0-9]{1,2}|[가나다라마바사아자차카타파하])[.)]\s*[가-힣 ]{0,16}?(현황|개황|특성|개요|소개|영역|분야|내용)\s*/, '');
  return t.replace(MARK, '');
}

/** 앞 문단 끝이 붙었거나 절 제목이 앞에 오면, 괄호 밖에서 회사를 주어로 시작하는 곳부터 */
export function companyStart(text: string, name: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const bare = name.replace(/^\(주\)|^㈜|\(주\)$|㈜$/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lead = new RegExp(`^((㈜|\\(주\\)|주식회사)\\s*)?(${bare}|당사|동사)`);
  if (!t || !bare || lead.test(t)) return t;
  const re = new RegExp(`(주식회사\\s*${bare}\\s*\\(이하)|((㈜|\\(주\\))?${bare}(㈜|\\(주\\))?\\s*(은|는|이|가)\\s)|((^|\\s)(당\\s?사|동사)\\s*(는|가|의|에서)\\s)`, 'g');
  for (const m of t.matchAll(re)) {
    const at = m.index! + (m[0].startsWith(' ') ? 1 : 0);
    const before = t.slice(0, at);
    if ((before.match(/\(/g)?.length ?? 0) > (before.match(/\)/g)?.length ?? 0)) continue;   // 괄호 안
    return t.slice(at);
  }
  return t;
}

/**
 * 딜 목록 한 줄 사업 요약: 깨끗한 요약 → 회사명·당사로 시작하는데 중간에 잘린 문장은 …를 붙여 살림
 * → 용어 해설·산업 설명이면 KIND 주요 제품 → 그것도 없으면 빈 값
 */
export function bizLine(name: string, summary: string | undefined, mainProducts?: string): string {
  summary = companyStart(summary ?? '', name);
  if (/참고하시기\s*바랍니다/.test(summary)) summary = '';   // 다른 절을 가리키는 문장
  const clean = cleanBizSummary(summary);
  if (clean) return clean;
  const raw = (summary ?? '').replace(/\s+/g, ' ').trim();
  if (raw && !/용어|해설|약어|이해도를\s*제고/.test(raw)) {
    const bare = name.replace(/^\(주\)|^㈜|\(주\)$/g, '');
    const at = raw.search(new RegExp(`(㈜|\\(주\\))?${bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|당사|동사`));
    if (at >= 0 && at <= 20) {
      const s = raw.slice(at).replace(/[\s,·]+$/, '');
      return s.length > 90 ? `${s.slice(0, 90).replace(/\s+\S*$/, '')}…` : `${s}…`;
    }
  }
  return mainProducts ? `주요 제품: ${mainProducts}` : '';
}

/** 이름에 받침에 맞는 조사를 붙인다 ('을/를', '은/는', '이/가'). 한글로 끝나지 않으면 '을(를)'처럼 둘 다 */
export function josa(name: string, pair: '을/를' | '은/는' | '이/가' | '과/와'): string {
  const [withB, without] = pair.split('/');
  const c = name.trim().slice(-1).charCodeAt(0);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return `${name}${withB}(${without})`;
  return name + ((c - 0xac00) % 28 ? withB : without);
}

/** 최대주주 이름: 주식회사·(주)·유한회사 표시는 뺀다 */
export const holderName = (n: string) => n.replace(/\(주\)|㈜|\(유\)|주식회사|유한회사/g, '').replace(/\s+/g, ' ').trim();

/** 띄어쓰기 없는 긴 회사 이름을 두 줄로 나눌 자리: 기업인수목적·스팩 앞, 아니면 끝 네 글자 앞 (한 글자만 떨어지지 않게) */
export function breakName(n: string): string[] {
  const tail = n.endsWith('기업인수목적') ? 6 : n.endsWith('스팩') ? 2 : n.length > 9 && !/\s/.test(n) ? 4 : 0;
  return tail ? [n.slice(0, -tail), n.slice(-tail)] : [n];
}
