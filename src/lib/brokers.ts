import type { IpoRecord, ListingType } from './types';
import { COUNTED } from './yearly';
import { MARKET_LABEL, trackLabel } from './format';

/** 증권사 정식 이름 → 짧은 이름. 옛 이름(신한금융투자, 하나금융투자, KB투자증권, 동부증권 등)도 같은 회사로 묶는다 */
const ALIASES: [RegExp, string][] = [
  [/NH투자|엔에이치투자|NH농협/i, 'NH'],
  [/미래에셋|대우증권/, '미래'], [/KB|케이비/i, 'KB'], [/한국투자증권/, '한투'], [/대신증권/, '대신'], [/삼성증권/, '삼성'],
  [/신한(투자|금융투자)/, '신한'], [/하나(증권|금융투자|대투)/, '하나'], [/유진투자/, '유진'], [/신영증권/, '신영'],
  [/키움/, '키움'], [/IBK|아이비케이/i, 'IBK'], [/교보증권/, '교보'], [/한화(투자)?증권/, '한화'],
  [/DB(금융투자|증권)|디비(금융투자|증권)|동부증권/i, 'DB'],
  [/비엔케이|BNK/i, 'BNK'], [/유비에스|UBS/i, 'UBS'], [/씨티그룹|시티그룹/, '씨티'], [/제이피모간|JP모간/i, 'JP모간'],
  [/크레디트스위스/, 'CS'], [/모간스탠리|모건스탠리/, '모간스탠리'], [/골드만삭스/, '골드만삭스'], [/메릴린치/, '메릴린치'],
  // 이름이 바뀐 회사: HMC투자 → 현대차(2017), LIG투자 → 케이프(2017), 골든브릿지 → 상상인(2019), 메리츠종금 → 메리츠(2020), KTB투자 → 다올(2022), 이베스트 → LS(2024), 하이투자 → iM(2024)
  [/HMC|현대차/i, '현대차'], [/케이프|엘아이지|LIG투자/i, '케이프'], [/골든브릿지|상상인/, '상상인'], [/메리츠/, '메리츠'], [/KTB|다올/i, '다올'],
  [/이베스트|엘에스증권|^(\(주\)|주식회사\s*)?LS증권/i, 'LS'], [/하이투자|아이엠증권|iM증권/i, 'iM'],
];

/** 검색어로 쓰는 정식 이름과 옛 이름의 앞부분 ('한국투자'까지만 쳐도 찾게) */
const FULL_NAMES = ['NH투자증권', '엔에이치투자증권', 'NH농협증권', '미래에셋증권', '미래에셋대우', 'KB증권', 'KB투자증권', '케이비증권', '한국투자증권', '대신증권', '삼성증권', '신한투자증권', '신한금융투자', '하나증권', '하나금융투자', '유진투자증권', '신영증권', '키움증권', 'IBK투자증권', '아이비케이투자증권', '교보증권', '한화투자증권', 'DB증권', 'DB금융투자', '동부증권', 'BNK투자증권', '비엔케이투자증권', '제이피모간증권', '크레디트스위스증권', '유비에스증권', '씨티그룹글로벌마켓증권',
  '대우증권', 'HMC투자증권', '현대차증권', 'LIG투자증권', '케이프투자증권', '골든브릿지증권', '상상인증권', '메리츠종금증권', '메리츠증권', 'KTB투자증권', '다올투자증권', '이베스트투자증권', 'LS증권', '하이투자증권', 'iM증권'];
/** 검색어가 증권사 이름이면 그 짧은 이름들 */
export function brokersByName(q: string): string[] {
  const k = q.normalize('NFKC').replace(/\s|\(주\)|주식회사/g, '').toLowerCase();
  if (k.length < 2) return [];
  return [...new Set([...FULL_NAMES.filter(n => n.toLowerCase().startsWith(k)), ...(/.(증권|금융투자)$/.test(k) && !/^(투자|금융투자)?증권$/.test(k) ? [q] : [])].map(brokerShort))];
}

export function brokerShort(raw: string): string {
  const s = raw.normalize('NFKC').trim();
  for (const [re, short] of ALIASES) if (re.test(s)) return short;
  return s.replace(/\(주\)|주식회사|\s|서울지점/g, '').replace(/(금융투자|투자증권|증권(회사)?)$/, '') || s;
}

/** 주관사 고르기 순서: 한글 이름은 가나다순으로 먼저, 영문 이름(KB, NH 등)은 그 뒤 */
export function sortBrokerNames(names: Iterable<string>): string[] {
  const latin = (x: string) => /^[A-Za-z]/.test(x);
  return [...names].sort((a, b) => Number(latin(a)) - Number(latin(b)) || a.localeCompare(b, 'ko'));
}

/** 0건이어도 항상 보여 줄 주요 증권사 */
export const MAIN_BROKERS = ['NH', '미래', 'KB', '한투', '대신', '삼성', '신한', '하나', '유진', '신영', '키움', 'IBK', '교보', '한화', 'DB'];

/** 대표주관 + 공동대표·공동주관 (인수단 제외). DART 인수인 구분이 있으면 그것으로, 없으면 KIND 주관사 목록 */
export function leadBrokers(r: IpoRecord): string[] {
  const syn = (r.offer.syndicate ?? []).filter(m => m.role && /대표|공동/.test(m.role)).map(m => m.name);
  return [...new Set((syn.length ? syn : r.offer.underwriters).map(brokerShort))];
}

export type Bucket = 'approved' | 'rejected' | 'withdrawn' | 'pending';
/** 공모철회(및 상장철회·승인효력기간만료)는 심사에서는 승인받았으므로 승인으로 센다 */
function bucket(r: IpoRecord): Bucket {
  const res = r.preReview?.result?.replace(/\s/g, '');
  if (res) {
    if (/^(심사승인|상장승인|공모철회|상장철회|승인효력기간만료)$/.test(res)) return 'approved';
    if (res === '심사미승인') return 'rejected';
    if (res === '심사철회') return 'withdrawn';
    return 'pending';
  }
  return r.reviewOutcome ?? 'pending';
}

/** 예비심사 청구 유형이 재상장·이전상장이면 그것으로, 아니면 기록의 상장 유형 */
function typeOf(r: IpoRecord): ListingType {
  const type = (r.preReview?.type ?? '').replace(/\s/g, '');
  return type === '재상장' ? 'relisting' : type === '이전상장' ? 'transfer' : r.listingType;
}

export interface Rank { rank: number; tied: boolean }
export interface BrokerRow {
  broker: string; filed: number; approved: number; rejected: number; withdrawn: number; pending: number;
  approvalRate: number | null; filedRank: Rank; approvedRank: Rank;
  /** 그 해 청구한 회사. 최근 청구 순 */
  companies: BrokerCompany[];
}
export interface BrokerCompany { id: string; name: string; filed: string; bucket: Bucket; track?: string; market?: string }

function ranks(values: Map<string, number>): Map<string, Rank> {
  const out = new Map<string, Rank>();
  const all = [...values.values()];
  for (const [k, v] of values) out.set(k, { rank: all.filter(x => x > v).length + 1, tied: all.filter(x => x === v).length > 1 });
  return out;
}

/** 예비심사 청구일이 그 해인 건을 증권사별로 센다. 공동주관은 각 증권사에 하나씩. types: 셀 상장 유형 */
export function brokerTable(records: IpoRecord[], year: number, types: ListingType[] = COUNTED): { rows: BrokerRow[] } {
  const by = new Map<string, BrokerRow>();
  for (const r of records) {
    if (!r.preReview || !r.dates.preReviewFiled?.startsWith(String(year)) || !types.includes(typeOf(r))) continue;
    const b = bucket(r);
    for (const sp of new Set(r.preReview.sponsors.map(brokerShort))) {
      const row = by.get(sp) ?? { broker: sp, filed: 0, approved: 0, rejected: 0, withdrawn: 0, pending: 0, approvalRate: null,
        filedRank: { rank: 0, tied: false }, approvedRank: { rank: 0, tied: false }, companies: [] };
      row.filed++; row[b]++;
      row.companies.push({ id: r.id, name: r.name, filed: r.dates.preReviewFiled!, bucket: b, track: trackLabel(r), market: r.market ? MARKET_LABEL[r.market] : undefined });
      by.set(sp, row);
    }
  }
  const fr = ranks(new Map([...by].map(([k, v]) => [k, v.filed])));
  const ar = ranks(new Map([...by].map(([k, v]) => [k, v.approved])));
  for (const row of by.values()) {
    const decided = row.filed - row.pending;
    row.approvalRate = decided ? row.approved / decided : null;
    row.filedRank = fr.get(row.broker)!;
    row.approvedRank = ar.get(row.broker)!;
    row.companies.sort((a, b) => b.filed.localeCompare(a.filed, 'ko'));
  }
  return { rows: [...by.values()].sort((a, b) => b.filed - a.filed || a.broker.localeCompare(b.broker, 'ko')) };
}

type Tally = Pick<BrokerRow, 'filed' | Bucket | 'approvalRate'>;
/** 증권사 한 곳의 여러 해 심사 결과. 청구가 있던 해만, 최신 해부터 */
export function brokerHistory(records: IpoRecord[], broker: string, from: number, to: number, types: ListingType[]): { years: (Tally & { year: number; companies: BrokerCompany[] })[]; total: Tally } {
  const years = Array.from({ length: to - from + 1 }, (_, i) => to - i).flatMap(year => { const row = brokerTable(records, year, types).rows.find(r => r.broker === broker); return row ? [{ ...row, year }] : []; });
  const sum = (k: 'filed' | Bucket) => years.reduce((a, y) => a + y[k], 0), filed = sum('filed'), approved = sum('approved'), pending = sum('pending');
  return { years, total: { filed, approved, rejected: sum('rejected'), withdrawn: sum('withdrawn'), pending, approvalRate: filed > pending ? approved / (filed - pending) : null } };
}

/** 주관사·리그테이블·주관사 물량을 처음 열 때 고를 증권사 (사용자 요청) */
export const DEFAULT_FOCUS = '';   // 처음엔 어느 증권사도 강조하지 않음
