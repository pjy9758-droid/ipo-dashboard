import type { IpoRecord } from '../../src/lib/types';

/** DART 기업개황(company.json)의 표준산업분류 코드 */
export function parseCompanyIndustry(json: unknown): string | undefined {
  const d = json as { status?: string; induty_code?: string };
  return d.status === '000' && d.induty_code?.trim() ? d.induty_code.trim() : undefined;
}

/** 일반·스팩합병 상장 회사의 업종 코드를 채운다 (회사 id → 코드). 이미 있는 회사는 다시 받지 않는다 */
export async function updateIndustry(records: IpoRecord[], prev: Record<string, string>,
  stockOf: (name: string) => string | undefined, corpOfStock: (stockCode: string) => string | undefined,
  fetchCode: (corpCode: string) => Promise<string | undefined>, limit: number): Promise<Record<string, string>> {
  const out = { ...prev };
  let calls = 0;
  for (const r of records) {
    if (calls >= limit) break;
    if (out[r.id] || !r.dates.listing || (r.listingType !== 'general' && r.listingType !== 'spac_merger')) continue;
    const sc = stockOf(r.name);
    const corp = r.corpCode ?? (sc ? corpOfStock(sc) : undefined);
    if (!corp) continue;
    calls++;
    const code = await fetchCode(corp);
    if (code) out[r.id] = code;
  }
  return out;
}
