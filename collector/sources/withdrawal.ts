import type { IpoRecord } from '../../src/lib/types';
import type { WithdrawalFile } from '../../src/lib/withdrawal';

/** 철회신고서의 '철회신고서 제출사유' 첫 문장 */
export function parseWithdrawal(doc: string): string | undefined {
  const t = doc.replace(/<[^>]+>|&cr;|&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const m = t.match(/철회신고서\s*제출\s*사유\s*:?\s*(.+)/)?.[1]?.match(/^.*?(?:합니다|하였습니다|했습니다|됩니다)(?=[\s.]|자본시장|$)/)?.[0]?.trim();
  return m && m.length < 600 ? `${m}.` : undefined;
}
const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
export const withdrawalsIn = (list: { report_nm: string; rcept_no: string; rcept_dt: string }[]): { no: string; date: string }[] =>
  list.filter(x => x.report_nm.trim().startsWith('철회신고서')).map(x => ({ no: x.rcept_no, date: iso(x.rcept_dt) })).sort((a, b) => b.date.localeCompare(a.date));
/** 공모를 철회했는데 이유를 아직 안 읽은 곳, 또는 읽은 뒤에 신고서를 새로 내고 또 철회한 곳 */
export const missingWithdrawals = (records: IpoRecord[], have: WithdrawalFile): IpoRecord[] =>
  records.filter(r => r.offerWithdrawn && r.corpCode && r.dates.registrationFiled && !(have[r.id]?.length && have[r.id][0].date >= r.dates.registrationFiled) && !(r.dates.listing && have[r.id]?.length));
