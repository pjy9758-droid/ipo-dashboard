import type { IpoRecord } from '../src/lib/types';
import { addDays } from '../src/lib/dates';
import { leadBrokers } from '../src/lib/brokers';
import { buildHoldings, type Holding, type FinalTermsHoldings, type IssuanceHoldings } from '../src/lib/holdings';
import { parseFinalTermsHoldings, parseIssuanceHoldings } from './sources/holdings';
import type { DartOffering, DartDemandResult } from './sources/types';

const RECENT_DAYS = 730; // 상장 2년 이내 (신주인수권 행사 기간 18개월 + 여유)

/** 발행조건확정 문서 접수번호 → 읽은 결과. 한 번 읽은 문서는 다시 받지 않는다 (data/raw.json 에 남는다) */
export type HoldingsCache = Record<string, { final: FinalTermsHoldings; issRceptNo?: string; iss?: IssuanceHoldings; v?: number; firstChecked?: boolean; firstV?: number }>;
/** 읽는 방법 버전. 올리면 저장해 둔 문서를 다시 읽는다 (2: 합쳐진 칸이 빠진 둘째 증권사 줄) */
const HOLDINGS_V = 4;
/** 첫 증권신고서에서 신주인수권을 찾는 방법 버전. 올리면 못 찾았던 공모만 첫 신고서를 다시 본다 (2: 문장으로 적힌 신주인수권) */
const FIRST_V = 2;

/**
 * 최근 공모(일반 상장)마다 발행조건확정 문서와 증권발행실적보고서를 읽어 주관사별 물량을 만든다.
 * 문서를 못 받은 공모는 건너뛴다 (그 공모만 표에서 빠진다).
 */
export async function collectHoldings(records: IpoRecord[], raw: { dart: DartOffering[]; results: DartDemandResult[] },
  today: string, fetchDoc: (rceptNo: string) => Promise<string | undefined>, cache: HoldingsCache): Promise<Holding[]> {
  const out: Holding[] = [];
  for (const r of records) {
    if (!r.corpCode || r.listingType !== 'general') continue;
    if (r.dates.listing && r.dates.listing < addDays(today, -RECENT_DAYS)) continue;
    // KIND 신고일은 정정 신고일일 수 있어 DART 첫 신고일보다 늦다: 그 날까지 나온 이 회사의 마지막 공모를 쓴다
    const filed = r.dates.registrationFiled ?? '9999';
    const d = raw.dart.filter(o => o.corpCode === r.corpCode && o.registrationFiled <= filed)
      .sort((a, b) => a.registrationFiled.localeCompare(b.registrationFiled)).pop();
    if (!d?.bandRceptNo) continue;
    let c = cache[d.bandRceptNo];
    if (!c || c.v !== HOLDINGS_V) {
      const final = await fetchDoc(d.bandRceptNo);
      if (!final) continue;
      c = cache[d.bandRceptNo] = { final: parseFinalTermsHoldings(final), v: HOLDINGS_V };
    }
    // 발행조건확정 문서는 바뀐 부분만 담아 신주인수권이 빠질 수 있다: 첫 증권신고서에서 한 번만 찾아본다
    if (!c.final.warrant && c.firstV !== FIRST_V && d.rceptNo !== d.bandRceptNo) {
      const first = await fetchDoc(d.rceptNo);
      if (first) { const w = parseFinalTermsHoldings(first).warrant; if (w) c.final.warrant = w; c.firstChecked = true; c.firstV = FIRST_V; }
    }
    // 증권발행실적보고서: 같은 회사의 결과 중 발행조건확정 문서 뒤에 나온 마지막 것
    const issuance = raw.results.filter(x => x.corpCode === r.corpCode && x.rceptNo > d.bandRceptNo!).sort((a, b) => a.rceptNo.localeCompare(b.rceptNo)).pop();
    if (issuance && issuance.rceptNo !== c.issRceptNo) {
      const issDoc = await fetchDoc(issuance.rceptNo);
      if (issDoc) { c.issRceptNo = issuance.rceptNo; c.iss = parseIssuanceHoldings(issDoc); }
    }
    out.push(...buildHoldings(
      { id: r.id, name: r.name, listing: r.dates.listing, finalPrice: r.offer.finalPrice, brokers: leadBrokers(r), filed: d.registrationFiled, syndicate: d.syndicate,
        dart: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${d.bandRceptNo}` },
      c.final, c.iss));
  }
  return out;
}
