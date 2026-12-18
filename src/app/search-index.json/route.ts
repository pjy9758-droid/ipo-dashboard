import { loadRecords } from '@/lib/data';
import { buildSearchIndex } from '@/lib/search';
import { todayKst } from '@/lib/dates';

export const dynamic = 'force-static';

/** 상단 검색창이 처음 쓰일 때 받는 회사 목록 (빌드할 때 만든다) */
export function GET() {
  return Response.json(buildSearchIndex(loadRecords(), todayKst()));
}
