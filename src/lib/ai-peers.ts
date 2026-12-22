/** Claude가 증권신고서로 정리한 유사기업 (data/ai-peers.json) */
export interface AiPeers {
  rcept: string;            // 읽은 신고서 접수번호
  at: string;               // 만든 날 (KST)
  model: string;
  method: string;           // 평가 방법 (신고서 그대로)
  multiple: string;         // 적용 배수
  criteria?: string;        // 비교회사 선정 기준 (근거 구절이 원문에 있을 때만)
  peers: string[];          // 신고서의 최종 비교회사 (근거 구절이 원문에 있는 것만)
  excluded: { name: string; reason: string }[];
  similar: { id: string; name: string; reason: string; filing?: boolean }[];   // AI가 고른 비슷한 IPO 딜 (filing: 신고서 비교회사, 화면에서 붙인다)
  listed?: { name: string; market: 'KOSPI' | 'KOSDAQ'; industry: string; reason: string }[];   // AI가 전체 상장사에서 고른 비슷한 회사
}
export interface AiPeersFile { v: number; byId: Record<string, AiPeers> }
