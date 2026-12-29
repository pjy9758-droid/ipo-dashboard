import type { IpoRecord, ListingType } from './types';
import { ALL_TYPES } from './yearly';
import { brokerShort } from './brokers';
import { trackLabel } from './format';

export type LeagueKey = 'amount' | 'lead' | 'fee';
type Role = 'lead' | 'co' | 'under';
export interface DealRef { id: string; name: string; date: string; amount: number; track?: string }
export interface LeagueRow {
  broker: string; amount: number; share: number; fee: number; feeRate: number | null;
  byRole: Record<Role, number>; feeByRole: Record<Role, number>; deals: Record<Role, number>;
  avgLeadDeal: number | null; largestLead?: { name: string; amount: number }; recentLead?: DealRef;
  /** 참여한 상장. 최근 순 */
  dealList: (DealRef & { role: Role })[];
}

/** DART 인수인 구분: 대표 / 공동(대표) / 인수 */
function role(r?: string): Role {
  if (r && /공동/.test(r)) return 'co';
  if (r && /대표/.test(r)) return 'lead';
  return 'under';
}

/**
 * 주관사 리그테이블. 그 해(year=null이면 전체) 상장한 공모를 인수인별로 합산한다.
 * 인수금액은 DART 인수인정보 금액, 없으면 인수주식수 × 확정공모가. 상장 전(오늘 이후) 제외.
 * 스팩합병은 공모가 없어 상장주선인의 대표주관 건수로만 센다 (금액 0).
 */
export function leagueTable(records: IpoRecord[], year: number | null, key: LeagueKey, today: string, types: ListingType[] = ALL_TYPES) {
  const by = new Map<string, LeagueRow & { leadTotals: number[] }>();
  let deals = 0, missing = 0, total = 0;
  for (const r of records) {
    const d = r.dates.listing;
    if (!d || d > today || !types.includes(r.listingType) || (year !== null && !d.startsWith(String(year)))) continue;
    const price = r.offer.finalPrice ?? r.offer.priceBandHigh;
    const merger = r.listingType === 'spac_merger';
    const members = merger ? [...new Set(r.offer.underwriters.map(brokerShort))].map(broker => ({ broker, role: 'lead' as Role, amount: 0, fee: 0 })) : (r.offer.syndicate ?? [])
      .map(m => ({ broker: brokerShort(m.name), role: role(m.role), amount: m.amount ?? (m.shares && price ? m.shares * price : 0), fee: m.fee ?? 0 }))
      .filter(m => m.amount > 0);
    if (!members.length) { missing++; continue; }
    deals++;
    const dealTotal = members.reduce((a, m) => a + m.amount, 0);
    total += dealTotal;
    for (const m of members) {
      const row = by.get(m.broker) ?? { broker: m.broker, amount: 0, share: 0, fee: 0, feeRate: null,
        byRole: { lead: 0, co: 0, under: 0 }, feeByRole: { lead: 0, co: 0, under: 0 }, deals: { lead: 0, co: 0, under: 0 }, avgLeadDeal: null, leadTotals: [], dealList: [] };
      row.amount += m.amount; row.fee += m.fee; row.byRole[m.role] += m.amount; row.feeByRole[m.role] += m.fee; row.deals[m.role]++;
      row.dealList.push({ id: r.id, name: r.name, date: d, amount: m.amount, role: m.role, track: trackLabel(r) });
      if (merger && (!row.recentLead || d > row.recentLead.date)) row.recentLead = { id: r.id, name: r.name, date: d, amount: 0 };
      if (m.role === 'lead' && !merger) {
        row.leadTotals.push(dealTotal);
        if (!row.largestLead || dealTotal > row.largestLead.amount) row.largestLead = { name: r.name, amount: dealTotal };
        if (!row.recentLead || d > row.recentLead.date) row.recentLead = { id: r.id, name: r.name, date: d, amount: dealTotal };
      }
      by.set(m.broker, row);
    }
  }
  const rows: LeagueRow[] = [...by.values()].map(({ leadTotals, ...row }) => ({
    ...row, dealList: row.dealList.sort((a, b) => b.date.localeCompare(a.date, 'ko')), share: total ? row.amount / total : 0, feeRate: row.fee && row.amount ? row.fee / row.amount : null,
    avgLeadDeal: leadTotals.length ? leadTotals.reduce((a, b) => a + b, 0) / leadTotals.length : null,
  }));
  const v = (x: LeagueRow) => (key === 'amount' ? x.amount : key === 'fee' ? x.fee : x.deals.lead);
  rows.sort((a, b) => v(b) - v(a) || b.amount - a.amount || a.broker.localeCompare(b.broker, 'ko'));
  return { rows, deals, missing, total };
}
