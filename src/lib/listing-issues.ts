/** 상장 과정에서 있었던 일(t)과 회사가 한 조치(a). d는 신고서를 낸 때 이미 마쳤는지 */
export interface ListingIssue { t: string; a: string; d: boolean }
/** 회사 id → 읽은 신고서 번호와 이슈 (읽었지만 없으면 빈 목록) */
export type ListingIssues = Record<string, { no: string; list: ListingIssue[] }>;
