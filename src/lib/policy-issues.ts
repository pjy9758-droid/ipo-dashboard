/**
 * IPO 시장에 영향을 주는 금융위·금감원·거래소 제도 변화 (손으로 정리, 2026-12-15 기준).
 * 정부 원문 사이트는 수집 환경에서 열리지 않아 언론 보도와 법률사무소 자료로 정리했다.
 * 새 발표가 나오면 맨 앞에 추가한다 (날짜 내림차순). 매일 아침 수집이 더하거나 고친 것은 data/policy-issues.json 에 따로 쌓여 화면에서 합쳐진다.
 */
export type Target = '발행사' | '주관사' | '기관투자자' | '일반투자자';
export interface PolicySource { label: string; url: string }
export interface PolicyIssue {
  id: string;
  date: string;          // 발표일 또는 시행일 (YYYY-MM-DD)
  agency: string;        // 발표 기관
  status: '시행' | '시행 예정' | '발표';
  title: string;
  points: string[];      // 쟁점 요약
  impact: string;        // IPO 실무 영향
  targets: Target[];
  sources: PolicySource[];
  auto?: boolean;        // 아침 수집에서 AI가 원문을 읽고 더한 쟁점
  press?: string[];      // 금융위 보도자료 글번호 (fsc.go.kr/no010101/<번호>), 앞쪽 우선
}

/** 이미 실린 쟁점에 자동으로 덧붙인 것 */
export interface PolicyUpdate { points: string[]; sources: PolicySource[]; status?: PolicyIssue['status']; at?: string; /** 사실이 바뀌어 갈아 끼운 항목: 예전 문장 → 새 문장 */ swaps?: Record<string, string>; impact?: string }
/** 손으로 적은 쟁점에 자동으로 더하거나 고친 것을 합친다 (최신순) */
export function mergePolicy(base: PolicyIssue[], f: { added: PolicyIssue[]; updates: Record<string, PolicyUpdate> }): PolicyIssue[] {
  return [...base, ...f.added].map(i => { const u = f.updates[i.id]; return u ? { ...i, status: u.status ?? i.status, impact: u.impact ?? i.impact, points: [...i.points, ...u.points].map(p => u.swaps?.[p] ?? p), sources: [...i.sources, ...u.sources] } : i; }).sort((a, b) => b.date.localeCompare(a.date, 'ko'));
}

export const POLICY_ISSUES: PolicyIssue[] = [
  {
    id: 'pre-demand-cornerstone',
    date: '2026-11-13', agency: '금융위원회', status: '시행',
    title: '사전수요예측·코너스톤투자자 제도 시행',
    points: [
      '증권신고서 제출 전 주관사가 전문투자자에게 희망 가격·물량을 미리 물을 수 있음 (복수 투자자 원칙, 차별적 정보 제공 금지)',
      '코너스톤투자자는 공모 물량 일부를 미리 배정받고 6~12개월 보호예수',
      '참여 요건: 사전 청약 물량의 20배 이상 자기자본·위탁재산, 사모운용사·일임업자는 위탁재산 300억원 이상',
      '대주주·특수관계인 등 이해관계 기관과는 계약 금지',
    ],
    impact: '밴드 산정 전에 수요를 확인할 수 있어 공모가 산정 방식과 주관사 영업 일정이 바뀜. 첫 적용 사례는 아직 확인되지 않음',
    targets: ['주관사', '기관투자자', '발행사'],
    press: ['88071', '87440', '86769'],
    sources: [
      { label: '데일리안 (입법예고)', url: 'https://www.dailian.co.kr/news/view/1672705/' },
      { label: '법률신문', url: 'https://www.lawtimes.co.kr/news/articleView.html?idxno=230114' },
    ],
  },
  {
    id: 'filing-correction-tiers',
    date: '2026-08-28', agency: '금융감독원', status: '시행',
    title: '증권신고서 정정요구 차등화와 미흡 사실 공개',
    points: [
      '충실한 신고서는 빠르게 심사, 정정요구 뒤에도 중요사항 보완이 미흡하면 그 사실을 적은 정정요구서를 DART에 공개',
      '2026년 1~8월 정정요구 비율 22.8% (2025년 연간 6.9%)',
      '주관사에 충분한 실사와 자금 사용 목적 설명을 요청',
    ],
    impact: '정정이 반복되면 공개되므로 주관사 실사 품질이 시장에 드러남. 최초 신고서 완성도가 일정의 변수',
    targets: ['주관사', '발행사'],
    sources: [
      { label: '비즈워치', url: 'https://news.bizwatch.co.kr/article/market/2026/08/27/0038/' },
      { label: '아주경제', url: 'https://www.ajunews.com/view/20260828095347482' },
      { label: '아시아경제', url: 'https://view.asiae.co.kr/article/2026082714022415371' },
    ],
  },
  {
    id: 'duplicate-listing',
    date: '2026-08-03', agency: '금융위원회, 한국거래소', status: '시행',
    title: '중복상장(자회사 상장) 제도 개선',
    points: [
      '모회사 일반주주를 고려하지 않는 비대칭적 중복상장 금지',
      '모회사 이사회에 주주 영향평가, 보호방안, 주주동의 확인, 결의·통지, 공시 의무',
      '물적분할 자회사는 3%룰을 준용한 주주동의 필수',
      '위반 시 제재금 최대 10억원, 매매거래정지 1일',
    ],
    impact: '대기업 자회사 IPO는 모회사 주주동의 절차가 일정의 관문이 됨. 해외 상장에도 같은 의무',
    targets: ['발행사', '주관사'],
    press: ['87456', '87260'],
    sources: [
      { label: '뉴시스', url: 'https://www.newsis.com/view/NISX20260706_0003697201' },
      { label: '삼일PwC 이슈브리프', url: 'https://www.pwc.com/kr/ko/insights/issue-brief/samilpwc_duplicate-listing-guidelines.pdf' },
    ],
  },
  {
    id: 'kosdaq-delisting',
    date: '2026-07-02', agency: '한국거래소', status: '시행',
    title: '코스닥 상장폐지 요건 강화, 특례상장 유예 조건부로',
    points: [
      '기술·이익미실현 특례 기업의 매출액·손실 상장폐지 유예는 기업가치 제고계획을 공시할 때만 유지',
      '특례 상장 후 5년 안에 주된 사업목적을 바꾸면 실질심사 대상',
      '주가 1,000원 미만이 이어지면 관리종목·상장폐지 요건 신설',
      '시가총액 요건 단계적 상향 (자료마다 시점이 달라 원문 확인 필요)',
    ],
    impact: '특례 상장 기업의 상장 후 부담이 커져 공모가 산정과 상장 이후 관리 계획을 더 깐깐하게 봄',
    targets: ['발행사', '주관사', '일반투자자'],
    press: ['86875'],
    sources: [
      { label: '파이낸셜뉴스', url: 'https://www.fnnews.com/news/202607021744081070' },
      { label: '경향신문', url: 'https://www.khan.co.kr/article/202607022030025' },
    ],
  },
  {
    id: 'kosdaq-tech-review',
    date: '2026-01-05', agency: '한국거래소', status: '발표',
    title: '코스닥 업종별 맞춤형 기술특례 심사',
    points: [
      'AI, 에너지(신재생·ESS), 우주 분야부터 업종별 기술심사 기준 도입, 첨단로봇·K콘텐츠·사이버보안 추가',
      '업종별 기술 자문역 도입 예정',
      '같은 발표에서 상장폐지 요건 강화를 함께 예고',
    ],
    impact: '해당 업종 기술특례 청구는 심사 기준이 명확해지는 대신 업종 밖 기업은 기존 방식',
    targets: ['발행사', '주관사'],
    sources: [
      { label: '네이트 뉴스 (언론 전재)', url: 'https://news.nate.com/view/20260105n33937' },
    ],
  },
  {
    id: 'lockup-40',
    date: '2026-01-01', agency: '금융위원회, 금융투자협회', status: '시행',
    title: '의무보유확약 우선배정 40%, 미달 시 주관사 1% 취득',
    points: [
      '기관 배정 물량 중 의무보유확약 기관 우선배정 비중이 2025년 30%에서 2026년 40%로',
      '확약 비중이 40%에 못 미치면 주관사가 공모물량 1%(최대 30억원)를 취득해 6개월 보유',
      '수요예측 참여 자격 강화와 참여제한 중심 제재 (2025년 1월 개선방안)',
    ],
    impact: '확약이 부족한 딜은 주관사 자기자본이 묶임. 주관사 물량 화면의 "1% 의무취득분"이 이 규정',
    targets: ['주관사', '기관투자자'],
    press: ['83895'],
    sources: [
      { label: '인베스트조선', url: 'https://www.investchosun.com/m/article.html?contid=2025012180033' },
      { label: '한국금융경제신문', url: 'https://www.kfenews.co.kr/news/articleView.html?idxno=640807' },
      { label: '법무법인 태평양', url: 'https://www.bkl.co.kr/newsLetter/itemUrl.do?itemNo=5917' },
    ],
  },
];
