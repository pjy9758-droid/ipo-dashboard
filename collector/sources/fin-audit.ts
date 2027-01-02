import type { AnnualStatement, IpoRecord } from '../../src/lib/types';
import { isEstimate, type EstimatesFile } from './estimates';
import type { Problem } from './crosscheck';

/** 신고서에서 읽은 재무 값을 상장 뒤 사업보고서(DART 주요계정)와 맞댄다. 읽는 길이 전혀 달라, 표를 잘못 읽은 것과 신고서의 오타를 함께 잡는다 */
const KEYS = { revenue: '매출액', operatingIncome: '영업이익', netIncome: '순이익', equity: '자기자본' } as const;
type Key = keyof typeof KEYS; type Values = Partial<Record<Key, number>>;
export interface FinAudit { /** 받아 본 사업보고서의 연도 */ y: string[]; /** 외화로 공시하면 그 통화 */ fx?: string; /** 결산 연월 → 연결, 별도 (백만원) */ v: Record<string, { CFS?: Values; OFS?: Values }>; /** 원문을 보고 그대로 두기로 한 해와 까닭 */ ok?: Record<string, string> }
export interface Account { fs_div: string; sj_div: string; account_nm: string; currency?: string; [k: string]: string | undefined }

const ACCOUNT: [Key, RegExp][] = [['revenue', /^(매출액|수익\(매출액\)|영업수익|매출$)/], ['operatingIncome', /^영업(이익|손실|손익)/], ['netIncome', /^(연결)?당기순(이익|손실|손익)/], ['equity', /^자본총계/]];
export function auditAccounts(list: Account[]): Pick<FinAudit, 'v' | 'fx'> {
  const fx = list.find(a => a.currency && a.currency !== 'KRW')?.currency; if (fx) return { v: {}, fx };
  const v: FinAudit['v'] = {};
  for (const a of list) {
    const key = ACCOUNT.find(([, re]) => re.test(a.account_nm.replace(/\s/g, '')))?.[0]; if (!key || (a.fs_div !== 'CFS' && a.fs_div !== 'OFS')) continue;
    for (const t of ['thstrm', 'frmtrm', 'bfefrmtrm']) {
      const end = [...(a[`${t}_dt`] ?? '').matchAll(/(\d{4})\.(\d\d)\.\d\d/g)].at(-1), n = Number((a[`${t}_amount`] || 'x').replace(/,/g, ''));
      if (end && Number.isFinite(n)) ((v[`${end[1]}-${end[2]}`] ??= {})[a.fs_div] ??= {})[key] ??= Math.round(n / 1e6);
    }
  }
  return { v };
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(2, Math.abs(b) * .01), mil = (n: number) => `${n.toLocaleString('en-US')}백만원`;
const seen = (a: FinAudit | undefined, year: number, k: Key): number[] => Object.entries(a?.v ?? {}).filter(([e]) => e.startsWith(`${year}-`)).flatMap(([, f]) => [f.CFS?.[k], f.OFS?.[k]]).filter((x): x is number => x != null);

/** 신고서 값이 사업보고서와 다른 것 가운데 잘못 읽은 티가 나는 까닭. 그저 다르면 회사가 상장 뒤 정정한 것일 수 있다 */
function tell(s: AnnualStatement, v: number, c: number[], year: number, a: FinAudit): string | undefined {
  if (c.some(x => x && near(-v, x))) return '부호가 반대';
  if (c.some(x => x && Math.abs(v) > 100 && (near(v * 1e3, x) || near(v / 1e3, x)))) return '단위가 1,000배 다름';
  // 바로 앞뒤 해의 값과 두 칸 넘게 같으면 해가 밀린 것이다. 한 칸은 우연히 비슷할 수 있다
  const other = [year - 1, year + 1].find(y => (Object.keys(KEYS) as Key[]).filter(m => Math.abs(s[m] ?? 0) >= 100 && seen(a, y, m).some(x => near(s[m]!, x))).length > 1);
  return other ? `${other}년 값과 같음` : undefined;
}

export function checkFinancials(records: IpoRecord[], audit: Record<string, FinAudit>): Problem[] {
  return records.flatMap((r): Problem[] => {
    if ((r.listingType !== 'general' && r.listingType !== 'transfer') || !r.dates.listing || !r.statements) return [];
    const a = audit[r.id], out: Problem[] = [], add = (what: string, hide = true) => out.push({ name: r.name, id: r.id, ...(hide ? { hide: 'financials' as const } : {}), what }), full = r.statements.filter(s => !s.interim && !a?.ok?.[s.year]);
    for (const s of full) {
      if (s.year >= Number(r.dates.listing.slice(0, 4)) && s.revenue != null) { add(`상장한 해인 ${s.year}년을 한 해 실적으로 적음`); continue; }
      if (s.revenue && s.operatingIncome && s.operatingIncome > s.revenue) { add(`${s.year}년 영업이익 ${mil(s.operatingIncome)}이 매출액보다 큼`); continue; }
      const mid = r.statements.find((m: AnnualStatement) => m.interim && m.year === s.year + 1), prev = r.statements.find((p: AnnualStatement) => !p.interim && p.year === s.year - 1);
      if (!a || a.fx) { if (mid?.revenue && prev?.revenue && s.revenue && mid.revenue > s.revenue && s.revenue < prev.revenue * .7) add(`${s.year}년 매출액 ${mil(s.revenue)}이 한 해가 아니라 분기 실적으로 보임 (이듬해 중간 누적 ${mil(mid.revenue)})`); continue; }
      for (const k of Object.keys(KEYS) as Key[]) {
        const v = s[k], c = seen(a, s.year, k); if (v == null || !c.length || c.some(x => near(v, x))) continue;
        const why = tell(s, v, c, s.year, a); add(`${s.year}년 ${KEYS[k]} ${mil(v)}, 사업보고서 ${mil(c[0])}${why ? ` (${why})` : ''}`, !!why); break;
      }
    }
    return out;
  });
}

/** 추정 실적 검증: 실제 실적은 사업보고서와, 추정은 스스로 앞뒤가 맞는지 본다 */
export function checkEstimates(records: IpoRecord[], byId: EstimatesFile['byId'], audit: Record<string, FinAudit>): Problem[] {
  return records.flatMap((r): Problem[] => {
    const e = byId[r.id], out: Problem[] = []; if (!e || !isEstimate(e)) return [];
    for (const [y, f] of Object.entries(e.est)) if (f.rev && f.op != null && f.op > f.rev) out.push({ name: r.name, what: `추정 실적 ${y}년: 추정 영업이익 ${mil(f.op)}이 추정 매출 ${mil(f.rev)}보다 큼` });
    for (const [y, f] of Object.entries(e.actual)) { const c = seen(audit[r.id], Number(y), 'revenue'); if (f.rev != null && c.length && !c.some(x => near(f.rev!, x))) out.push({ name: r.name, what: `추정 실적 ${y}년: 실제 매출 ${mil(f.rev)}, 사업보고서 ${mil(c[0])}` }); }
    return out;
  });
}

/** 사업보고서를 아직 받지 않은 회사와 연도: 상장한 해와 그 앞해 (결산 다음 해 3월 말까지 낸다) */
export function finDue(records: IpoRecord[], audit: Record<string, FinAudit>, today: string): { r: IpoRecord; year: string }[] {
  return records.filter(r => (r.listingType === 'general' || r.listingType === 'transfer') && r.corpCode && r.dates.listing && r.statements).flatMap(r => {
    const y = Number(r.dates.listing!.slice(0, 4)); return [y - 1, y].filter(x => x >= 2015 && `${x + 1}-04-01` < today && !audit[r.id]?.y.includes(String(x))).map(x => ({ r, year: String(x) }));
  });
}
