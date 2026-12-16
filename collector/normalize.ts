import { createHash } from 'node:crypto';
import type { ListingType } from '../src/lib/types';

/** 출처마다 다른 회사명 표기를 같은 키로 만든다. ㈜, (주), 주식회사, 공백, 대소문자를 무시한다. */
export function normalizeName(name: string): string {
  return name
    .normalize('NFKC')            // ㈜ → (주), 전각 → 반각
    .replace(/\(주\)|주식회사|\(유\)|유한회사/g, '')
    .replace(/기업인수목적/g, '스팩')
    .replace(/[\s.·,]/g, '')
    .toLowerCase();
}

/** KIND 상장유형 원문(hint)을 우선하고, 없으면 회사명으로 분류한다. */
export function classifyListingType(name: string, hint?: string): ListingType {
  const h = (hint ?? '').replace(/\s/g, '');
  if (h.includes('스팩') && h.includes('합병')) return 'spac_merger';
  if (h.includes('이전상장')) return 'transfer';
  if (h.includes('재상장')) return 'relisting';   // 분할·합병 등으로 다시 상장 (공모 없음)
  if (/스팩|기업인수목적/.test(name)) return 'spac';
  if (/리츠|부동산투자회사/.test(name) || /REIT/i.test(name)) return 'reit';
  return 'general';
}

export function nameKey(name: string): string {
  return 'n' + createHash('sha1').update(normalizeName(name)).digest('hex').slice(0, 8);
}

export function makeRecordId(key: string, firstDate: string): string {
  return `${key}-${firstDate.replace(/-/g, '')}`;
}
