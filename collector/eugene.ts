import type { IpoRecord } from '../src/lib/types';
import { addDays } from '../src/lib/dates';
import { buildEugeneHoldings, type EugeneHolding } from '../src/lib/eugene';
import { parseFinalTermsHoldings, parseIssuanceHoldings } from './sources/eugene';
import type { DartOffering, DartDemandResult } from './sources/types';

const RECENT_DAYS = 730; // 상장 2년 이내 (신주인수권 행사 기간 18개월 + 여유)

/**
 * 유진투자증권이 주관한 최근 공모마다 발행조건확정 문서와 증권발행실적보고서를 받아 유진 물량을 만든다.
 * 문서를 못 받은 공모는 건너뛴다 (그 공모만 표에서 빠진다).
 */
export async function collectEugene(records: IpoRecord[], raw: { dart: DartOffering[]; results: DartDemandResult[] },
  today: string, fetchDoc: (rceptNo: string) => Promise<string | undefined>): Promise<EugeneHolding[]> {
  const out: EugeneHolding[] = [];
  for (const r of records) {
    if (!r.corpCode || !r.offer.underwriters.some(u => u.includes('유진'))) continue;
    if (r.dates.listing && r.dates.listing < addDays(today, -RECENT_DAYS)) continue;
    const d = raw.dart.find(o => o.corpCode === r.corpCode && o.registrationFiled === r.dates.registrationFiled);
    if (!d?.bandRceptNo) continue;
    const final = await fetchDoc(d.bandRceptNo);
    if (!final) continue;
    // 증권발행실적보고서: 같은 회사의 결과 중 발행조건확정 문서 뒤에 나온 마지막 것
    const issuance = raw.results.filter(x => x.corpCode === r.corpCode && x.rceptNo > d.bandRceptNo!).sort((a, b) => a.rceptNo.localeCompare(b.rceptNo)).pop();
    const issDoc = issuance ? await fetchDoc(issuance.rceptNo) : undefined;
    out.push(...buildEugeneHoldings(
      { id: r.id, name: r.name, listing: r.dates.listing, finalPrice: r.offer.finalPrice, dart: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${d.bandRceptNo}` },
      parseFinalTermsHoldings(final), issDoc ? parseIssuanceHoldings(issDoc) : undefined));
  }
  return out;
}
