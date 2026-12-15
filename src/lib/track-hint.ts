import type { IpoRecord, ListingTrack, NewsItem } from './types';

/** 기사 제목에 나오는 트랙 표현. 특정 트랙을 먼저 본다 (기술특례 기사에 '특례'만 있는 경우 등) */
const PATTERNS: [ListingTrack, RegExp][] = [
  ['bizmodel', /사업모델\s*특례/],
  ['growth', /성장성\s*(추천|특례)/],
  ['unprofitable', /이익\s*미실현/],
  ['tech', /기술\s*(특례|성장\s*기업|평가\s*특례)/],
];

/** 증권신고서 전 회사의 트랙을 그 회사 이름이 들어간 기사 제목으로 짐작한다 */
export function trackFromHeadlines(name: string, news: NewsItem[]): ListingTrack | undefined {
  for (const x of news) {
    if (!x.title.includes(name)) continue;
    for (const [t, re] of PATTERNS) if (re.test(x.title)) return t;
  }
  return undefined;
}

/** 공시로 트랙을 모르는 회사에만 기사로 짐작한 트랙(trackHint)을 붙인다 */
export function withTrackHints(records: IpoRecord[], companyNews: Record<string, NewsItem[]>): IpoRecord[] {
  return records.map(r => {
    if (r.track || r.listingType !== 'general') return r;
    const hint = trackFromHeadlines(r.name, companyNews[r.id] ?? []);
    return hint ? { ...r, trackHint: hint } : r;
  });
}
