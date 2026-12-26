/** 회사가 하는 사업 하나: k 키워드, d 설명, s 매출 비중 (신고서에 있을 때만) */
export interface Biz { k: string; d: string; s?: string }
/** 회사 id → 읽은 신고서 번호, 만든 날, 사업 목록 (data/business.json) */
export type BizEntry = { no: string; at: string; list: Biz[] };
export type BizFile = { v: number; byId: Record<string, BizEntry> };
