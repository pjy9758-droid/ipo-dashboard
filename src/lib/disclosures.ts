import type { Disclosure } from './types';

/** DART 공시통합검색의 공시 종류 (펀드·자산유동화는 IPO 회사와 관계가 적어 뺀다) */
export const DISCLOSURE_KINDS = ['정기공시', '주요사항보고', '발행공시', '지분공시', '기타공시', '외부감사관련', '거래소공시', '공정위공시'] as const;
export type DisclosureKind = typeof DISCLOSURE_KINDS[number];

/**
 * 보고서명·제출인·비고로 공시 종류를 정한다. DART 목록에는 종류가 따로 오지 않는다.
 * 비고는 DART 공시검색 API의 표시: 유·코·넥·채는 한국거래소 소관, 공은 공정거래위원회 소관.
 * 이름만으로 종류가 정해지는 정기·주요사항·지분 공시를 먼저 가린다 (거래소가 주주로서 낸 지분 공시도 있다).
 */
export function classifyDisclosure(d: { title: string; filer?: string; rm?: string }): DisclosureKind {
  const t = d.title.replace(/^(\[[^\]]*\])+/, '').replace(/\s/g, '');
  if (d.rm?.includes('공')) return '공정위공시';
  if (/^(사업|반기|분기)보고서/.test(t)) return '정기공시';
  if (t.startsWith('주요사항보고서')) return '주요사항보고';
  if (/대량보유|소유상황보고서|공개매수|의결권대리행사/.test(t)) return '지분공시';
  if (/[유코넥채]/.test(d.rm ?? '') || /거래소|시장본부/.test(d.filer ?? '')) return '거래소공시';
  if (/증권신고서|투자설명서|증권발행실적보고서|일괄신고|소액공모|철회신고서/.test(t)) return '발행공시';
  if (/감사보고서|감사인/.test(t)) return '외부감사관련';
  return '기타공시';
}

export interface DisclosureRow extends Disclosure { recordId: string; company: string }

/** 회사명(공백·대소문자 무시)과 종류로 거르고 최신순으로 */
export function searchDisclosures<T extends DisclosureRow>(rows: T[], q: string, kinds: DisclosureKind[]): T[] {
  const key = q.replace(/\s/g, '').toLowerCase();
  return rows
    .filter(r => !key || r.company.replace(/\s/g, '').toLowerCase().includes(key))
    .filter(r => !kinds.length || kinds.includes(classifyDisclosure(r)))
    .sort((a, b) => b.rceptNo.localeCompare(a.rceptNo, 'ko'));
}

/** 회사별 10년치 파일 한 줄: [접수번호, 보고서명, 제출인(회사 자신이면 비움), 비고]. 날짜는 접수번호 앞 8자리 */
export type HistoryItem = [string, string, string?, string?];
export interface HistoryFile { name: string; items: HistoryItem[] }

export function decodeHistory(f: HistoryFile, recordId: string): DisclosureRow[] {
  return f.items.map(([no, title, filer, rm]) => ({ recordId, company: f.name, rceptNo: no, date: `${no.slice(0, 4)}-${no.slice(4, 6)}-${no.slice(6, 8)}`, title,
    ...(filer ? { filer } : {}), ...(rm ? { rm } : {}) }));
}

/** 공시 검색에서 이름으로 찾을 수 있는 회사: IPO 회사는 기록의 이름, 그 밖의 상장사는 받아 둘 때 적어 둔 이름. 가나다 순 */
export function historyCompanies(index: Record<string, { through: string; n: number; name?: string }>, names: Map<string, string>): { id: string; name: string; n: number }[] {
  return Object.entries(index).flatMap(([id, x]) => {
    const name = names.get(id) ?? x.name;
    return name && x.n > 0 ? [{ id, name, n: x.n }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
