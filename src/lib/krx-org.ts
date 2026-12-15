/**
 * 한국거래소 상장 관련 부서 (2026년 1월 인사 기준). 거래소 공식 조직도는 이 환경에서 열 수 없어
 * 언론 보도로 정리했다. 이름·팀 구성은 바뀔 수 있으니 공식 자료로 확인할 것.
 */
export interface OrgTeam { name: string; head?: string; role?: string; source?: string }
export interface OrgDept { name: string; head?: string; role?: string; source?: string; teams: OrgTeam[]; note?: string }
export interface OrgHq { name: string; depts: OrgDept[] }
export interface OrgSource { id: string; title: string; outlet: string; date: string; url: string }

export const KRX_ORG: { asOf: string; hqs: OrgHq[]; sources: OrgSource[] } = {
  asOf: '2026년 1월 인사',
  hqs: [
    {
      name: '유가증권시장본부',
      depts: [
        { name: '상장부', head: '김성수', role: '유가증권시장 신규상장·상장예비심사', source: 'bell0108',
          teams: [{ name: '상장심사팀', head: '김권일', role: '상장예비심사', source: 'bell0108' }] },
      ],
    },
    {
      name: '코스닥시장본부',
      depts: [
        { name: '상장부', head: '강병모', role: '일반기업 상장예비심사', source: 'bell0108',
          teams: [
            { name: '상장심사1팀', head: '정용조', role: '일반기업 상장예비심사', source: 'bell0108' },
            { name: '상장심사2팀', head: '강세중', role: '일반기업 상장예비심사', source: 'bell0123' },
          ] },
        { name: '기술기업상장부', head: '윤재숙', role: '기술특례 상장예비심사 (2024년 6월 일반 심사와 분리)', source: 'bell0108',
          teams: [
            { name: '기술상장심사1팀', head: '이석우', role: '바이오', source: 'bell0108' },
            { name: '기술상장심사2팀', head: '유병훈', role: 'ICT·서비스', source: 'bell0108' },
            { name: '기술상장심사3팀', head: '이진호', role: '제조업', source: 'bell0108' },
          ],
          note: '팀별 산업은 2024년 6월 발표 기준. 2026년에도 같은지는 확인 안 됨' },
        { name: '상장관리부', role: '상장적격성 실질심사, 공시·회계 등 상장 후 관리 (2019년 신설)', teams: [],
          note: '부서장·팀 구성 확인 안 됨' },
      ],
    },
  ],
  sources: [
    { id: 'bell0108', title: '한국거래소, 상장 심사 라인업 싹 바꿨다', outlet: '더벨', date: '2026-01-08', url: 'https://m.thebell.co.kr/m/newsview.asp?svccode=00&newskey=202601080916495780103434' },
    { id: 'bell0123', title: '거래소, 상장 실무진 라인업 확정…기술기업상장부 전면 개편', outlet: '더벨', date: '2026-01-23', url: 'https://www.thebell.co.kr/free/content/ArticleView.asp?key=202601230936209240109142&lcode=00&page=1&svccode=02' },
    { id: 'hk2406', title: '거래소 앞으로 기술특례 상장 분리 심사한다', outlet: '한국경제', date: '2024-06-27', url: 'https://www.hankyung.com/article/202406275100i' },
  ],
};
