/** 검색엔진과 공유 카드에 보일 페이지별 제목·설명·대표 주소 */
import type { IpoRecord } from './types';
import { fmtComp, fmtKrwBig, fmtWon, MARKET_LABEL, trackLabel } from './format';
import { leadBrokers } from './brokers';
import { addMonths } from './dates';
import { isThin } from './company-summary';

export const SITE = 'https://ipoipoipo.com';
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const page = (path: string, title: string, description: string) => ({ path, title: `${title} | ipoipoipo`, description });

export const PAGES = [
  page('/', '공모주 청약 일정, 공모가, 경쟁률', '이번 주 공모주 청약 일정과 상장 예정 기업, 상장예비심사 결과, 확정공모가와 기관경쟁률을 한 화면에서 볼 수 있습니다. DART, KIND, KRX 공개 자료를 매일 갱신합니다.'),
  page('/calendar/', '공모주 캘린더, 청약일과 상장일 달력', '공모주 수요예측, 청약, 환불, 상장일을 달력으로 정리했습니다. 이번 달 청약 일정과 주관사를 날짜별로 확인할 수 있습니다.'),
  page('/subscriptions/', '이번 달 공모주 청약 일정, 회사별 한눈에 보기', '공모주 청약을 앞둔 회사를 한 줄씩 정리했습니다. 청약일, 희망공모가와 확정공모가, 환불일, 상장일, 주관사를 달마다 볼 수 있습니다.'),
  page('/guide/', '공모주 청약 방법, 균등배정과 환불일', '공모주 청약 순서와 증거금, 균등배정과 비례배정, 중복청약, 환불일을 증권신고서를 근거로 설명합니다.'),
  page('/weekly/', '주간 IPO 리포트', '지난주와 이번 주 국내 IPO 시장을 정리한 주간 리포트입니다. 신규 청구, 심사 승인, 수요예측 결과, 신규 상장을 한 번에 볼 수 있습니다.'),
  page('/overhang/', '오버행, 의무보유 물량 해제 일정', '신규 상장사의 의무보유확약과 보호예수 물량이 언제 얼마나 풀리는지 날짜순으로 보여 줍니다. 공모가 대비 주가도 함께 확인할 수 있습니다.'),
  page('/listings/', '공모주 상장기업 리스트, 공모가와 수익률', '2016년 이후 국내 상장기업의 확정공모가, 공모금액, 기관경쟁률, 첫날 수익률을 연도와 주관사별로 찾아볼 수 있습니다.'),
  page('/queue/', '상장예비심사 대기 현황', '한국거래소 상장예비심사를 받고 있는 기업과 청구일, 지난 심사 기간을 정리했습니다. 코스피와 코스닥 심사 대기 순서를 볼 수 있습니다.'),
  page('/deals/', '유사 딜 찾기, IPO 비교', '업종, 테마, 공모 규모가 비슷한 과거 IPO 사례를 찾아 밸류에이션 방법, 적용 배수, 할인율, 수요예측 결과를 비교합니다.'),
  page('/deals/risks/', '증권신고서 투자위험요소 비교', '증권신고서에 적힌 투자위험요소를 회사와 테마별로 모아 비교합니다. 비슷한 회사가 어떤 위험을 적었는지 찾아볼 수 있습니다.'),
  page('/deals/ratio/', '연도별 상장기업 공모비율과 구주매출', '상장기업의 공모금액을 신주모집과 구주매출로 나누고 공모비율, 구주매출비율을 2016년부터 연도별로 모아 엑셀로 받을 수 있습니다.'),
  page('/deals/estimates/', '기술특례 추정 실적과 실제 실적 비교', '기술특례 상장기업이 증권신고서에 적은 추정 매출과 이익을 상장 뒤 실제 실적과 견주어 얼마나 달성했는지 보여 줍니다.'),
  page('/brokers/', '증권사별 상장예비심사 청구, 승인 순위', '증권사별 상장예비심사 청구 건수와 승인, 미승인, 철회 결과, 승인율을 연도별로 비교한 주관사 순위입니다.'),
  page('/league/', 'IPO 리그테이블, 주관사 인수 순위', '증권사별 IPO 인수금액, 대표주관 건수, 인수수수료 순위를 연도별로 정리한 리그테이블입니다.'),
  page('/compete/', '증권사 업종별 IPO 주관 실적', '바이오, 소프트웨어, 반도체 등 업종별로 어느 증권사가 IPO를 많이 주관했는지와 심사 승인율, 심사 기간을 비교합니다.'),
  page('/holdings/', '주관사 보유 물량, 의무인수 주식', '주관사가 상장 때 의무로 인수한 주식과 신주인수권을 증권사별로 모아 보유 물량과 평가 수익률을 보여 줍니다.'),
  page('/stats/', '공모주 IPO 통계, 연도별 상장 건수와 공모금액', '2016년 이후 국내 IPO의 연도별 상장 건수, 공모금액, 경쟁률, 첫날 수익률을 비교하는 통계입니다.'),
  page('/stats/review/', '상장예비심사 통계, 승인율과 심사 기간', '한국거래소 상장예비심사의 연도별 청구 건수, 승인율, 평균 심사 기간을 정리한 통계입니다.'),
  page('/stats/pricing/', '수요예측 통계, 확정공모가와 기관경쟁률', '공모가가 희망 범위 위에서 정해진 비율, 기관경쟁률, 의무보유확약 비율을 분기와 연도별로 보여 줍니다.'),
  page('/stats/sectors/', '업종, 테마별 IPO 통계', '업종과 테마별 상장 건수, 공모금액, 상장 뒤 수익률을 비교합니다. 바이오, 반도체, 로봇, 2차전지 등을 볼 수 있습니다.'),
  page('/stats/after/', '공모주 상장 후 수익률 통계', '공모주의 첫날, 1개월, 6개월, 1년 뒤 수익률을 경쟁률과 확약 비율 같은 조건별로 나누어 보여 줍니다.'),
  page('/policy/', 'IPO 제도, 공모주 규제 변경 정리', '코너스톤 투자자, 중복상장, 의무보유확약, 상장폐지 요건 등 IPO 제도 변화와 금융당국 발표를 정리했습니다.'),
  page('/disclosures/', '기업 공시 검색', '상장기업과 공모 진행 기업의 DART 공시를 회사 이름으로 찾아봅니다. 증권신고서, 투자설명서, 사업보고서 원문으로 바로 갈 수 있습니다.'),
  page('/ask/', 'AI에게 IPO 묻기', '국내 IPO에 대해 물으면 증권신고서와 공시에서 모은 자료를 근거로 답합니다. 경쟁률, 밸류에이션, 주관사 비교를 질문해 보십시오.'),
];

/** 메인을 공유할 때만 보이는 한 줄. 카톡은 35자쯤에서 자른다. 검색 결과에는 쓰지 않는다 */
const HOME_SHARE = '증권사 실무자가 만든 국내 IPO 정보, 청약 일정과 경쟁률';

const meta = (path: string, title: string, description: string, share = description) => ({
  title, description, alternates: { canonical: path },
  // 공유 카드도 그 페이지의 제목으로. 주소(og:url)는 비워 두어 공유한 주소 그대로 열린다
  openGraph: { type: 'website' as const, siteName: 'ipoipoipo', locale: 'ko_KR', title, description: share, images: [{ url: `${BASE}/og.png?v=3`, width: 1200, height: 630, alt: 'ipoipoipo 국내 IPO 대시보드' }] },
  twitter: { card: 'summary_large_image' as const, title, description: share, images: [`${BASE}/og.png?v=3`] },
});

export function pageMeta(path: string) {
  const p = PAGES.find(x => x.path === path);
  if (!p) throw new Error(`제목이 없는 페이지: ${path}`);
  return meta(p.path, p.title, p.description, path === '/' ? HOME_SHARE : undefined);
}

const day = (d: string) => `${d.slice(0, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)}`;
/** 회사 상세: 그 회사가 실제로 가진 숫자만 쓴다. sameName은 같은 이름의 기록이 또 있을 때 (연도를 붙인다) */
export function companyMeta(r: IpoRecord, sameName = false) {
  const d = r.dates, o = r.offer, leads = leadBrokers(r);
  const offered = !!(o.finalPrice || o.priceBandLow || d.subscriptionStart || d.registrationFiled);
  const when = d.listing ?? d.registrationFiled ?? d.preReviewFiled;
  const year = sameName && when ? ` (${when.slice(0, 4)}년 ${d.listing ? '상장' : d.registrationFiled ? '공모' : '청구'})` : '';
  const what = offered ? `${r.listingType === 'spac_merger' ? '' : '공모주 '}공모가, 수요예측, 상장일` : d.listing ? '상장일, 기업정보' : '상장예비심사';
  const facts = [
    o.finalPrice ? `공모가 ${fmtWon(o.finalPrice)}` : o.priceBandLow && o.priceBandHigh ? `희망공모가 ${o.priceBandLow.toLocaleString('ko-KR')}~${fmtWon(o.priceBandHigh)}` : '',
    o.amountKrw ? `공모금액 ${fmtKrwBig(o.amountKrw)}` : '',
    r.results.institutionalCompetition ? `기관경쟁률 ${fmtComp(r.results.institutionalCompetition)}` : '',
    d.subscriptionStart ? `청약 ${day(d.subscriptionStart)}` : '',
    d.listing ? `상장일 ${day(d.listing)}` : '',
    !offered && !d.listing && d.preReviewFiled ? `${day(d.preReviewFiled)} 상장예비심사 청구` : '',
    leads.length ? `대표주관 ${leads.slice(0, 3).join(', ')}` : '',
  ].filter(Boolean);
  const kind = [MARKET_LABEL[r.market], trackLabel(r)].filter(Boolean).join(' ');
  return { ...(isThin(r) ? { robots: { index: false, follow: true } } : {}), ...meta(`/company/${r.id}/`, `${r.name} ${what}${year} | ipoipoipo`, `${r.name}(${kind}) IPO 정보. ${facts.join(', ')}${facts.length ? '. ' : ''}DART, KIND 공시로 정리한 일정과 심사 결과를 볼 수 있습니다.`) } as ReturnType<typeof meta> & { robots?: { index: boolean; follow: boolean } };
}

/** 상장한 회사가 있는 지난 연도들 (올해는 /listings/ 가 맡는다) */
export const pastYears = (records: IpoRecord[], today: string) => [...new Set(records.map(r => +(r.dates.listing ?? '0').slice(0, 4)))].filter(y => y >= 2016 && y < +today.slice(0, 4)).sort();
export const yearMeta = (y: number, n: number) => meta(`/listings/${y}/`, `${y}년 공모주 상장기업 ${n}곳, 공모가와 수익률 | ipoipoipo`, `${y}년 코스피, 코스닥에 상장한 기업 ${n}곳의 확정공모가, 공모금액, 기관경쟁률, 첫날 수익률과 현재 수익률을 한 표에서 볼 수 있습니다.`);

/** 검색엔진에 알려 줄 전체 주소. 회사는 마지막으로 일이 있었던 날을 함께 적는다 */
export function sitemapEntries(records: IpoRecord[], today: string): { url: string; lastModified?: string }[] {
  const last = (r: IpoRecord) => { const x = Object.values(r.dates).filter((v): v is string => !!v && v <= today).sort().at(-1); return x && x > addMonths(today, -12) ? { lastModified: x } : {}; };
  return [...PAGES.map(p => ({ url: SITE + p.path, lastModified: today })), ...pastYears(records, today).map(y => ({ url: `${SITE}/listings/${y}/` })), ...records.filter(r => !isThin(r)).map(r => ({ url: `${SITE}/company/${encodeURIComponent(r.id)}/`, ...last(r) }))];
}
