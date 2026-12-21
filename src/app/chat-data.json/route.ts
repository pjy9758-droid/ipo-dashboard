import { loadRecords, loadRisks, loadEstimates, loadThemeInfo } from '@/lib/data';
import { buildChatData } from '@/lib/chat-data';

export const dynamic = 'force-static';

/** 신고서 Q&A(클라우드플레어 Worker)가 읽는 공개 데이터 (빌드할 때 만든다) */
export function GET() {
  return Response.json(buildChatData(loadRecords(), loadRisks(), loadEstimates(), loadThemeInfo()));
}
