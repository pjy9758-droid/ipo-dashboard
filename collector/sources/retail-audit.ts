import type { Table } from './demand-audit';

/** 일반경쟁률 검산 결과. why: 알 수 없는 까닭, weak: 보고서의 다른 칸으로 뒷받침되지 않는 값 */
export interface RetailAudit { comp?: number; why?: '합산' | '깎임' | '표 없음'; weak?: true }

const n = (s?: string) => { const v = (s ?? '').normalize('NFKC').replace(/[,\s주%원]/g, ''); return /^\d+(\.\d+)?$/.test(v) ? Number(v) : undefined; };
const near = (a: number | undefined, b: number | undefined, tol = .01) => !!a && !!b && Math.abs(a / b - 1) < tol;
const label = (r: string[]) => (r[0] ?? '').replace(/&cr;|\s/g, '');

/** 증권발행실적보고서의 일반경쟁률을 수집과 다른 길로 센다: 청약 금액을 공모가로 나눈 주식수(절반 증거금이면 두 배)와 표의 합계를 기준으로, 청약수량이 적힌 칸을 찾아 간다 */
export function auditRetail(tables: Table[], text = ''): RetailAudit {
  const t = tables.filter(([, rows]) => rows.slice(0, 2).some(r => /최초배정/.test(r.join('').replace(/\s/g, ''))) && rows.some(r => r.length >= 9 && /^(일반|개인)/.test(label(r)))).at(-1)?.[1];
  const row = t?.find(r => r.length >= 9 && /^(일반|개인)(투자자|청약자|청약|공모|합계)?$/.test(label(r)));
  if (!t || !row) return { why: '표 없음' };
  const [, first, share, count, qty, money, , , given, paid] = row.map(n);
  if (!t.some(r => /^기관/.test(label(r)))) { if (!share || share > 50) return { why: '합산' }; }
  if (!first) return { why: '표 없음' };
  const base = near(first, (given ?? 0) * 1000) ? first / 1000 : first;
  const price = given && paid ? paid / given : undefined, bought = price && money ? money / price : undefined;
  const backs = (q?: number) => near(q, bought) || near(q, bought && bought * 2);
  const capped = qty !== undefined && given !== undefined && Math.abs(qty - given) < 1 && qty >= base * .999;
  if (capped) {
    if (count && count > base && backs(count)) return { comp: count / base };
    const noted = [...text.matchAll(/비례[^.]{0,20}경쟁률\s*([\d,]+\.\d+)/g)].map(m => n(m[1])).find(x => near(x, bought && bought / (base / 2), .001));
    return noted ? { comp: noted / 2 } : { why: '깎임' };
  }
  if (qty === undefined) return { why: '표 없음' };
  const total = t.find(r => /^(계|합계)$/.test(label(r)))?.map(n)[4], rest = t.filter(r => r !== row && /^(우리사주|기관|기타|인수|상장주선)/.test(label(r))).reduce((a, r) => a + (n(r[4]) ?? 0), 0);
  return { comp: qty / base, ...(backs(qty) || near(total, qty + rest, .001) ? {} : { weak: true as const }) };
}
