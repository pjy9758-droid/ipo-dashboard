import * as cheerio from 'cheerio';
import { parseNumber } from '../parse';

/**
 * 유진투자증권이 주관한 공모에서 유진이 갖게 되는 물량을 공시 원문에서 읽는다.
 * - 발행조건확정 신고서(또는 같은 날 투자설명서): 상장주선인 의무인수분, 1% 의무취득분(조건부), 상장 전 투자분, 신주인수권
 * - 증권발행실적보고서: 실권주 인수, 그리고 그 때문에 의무인수·의무취득 신주를 발행하지 않았는지
 */

import type { Lockup, FinalTermsHoldings, IssuanceHoldings } from '../../src/lib/eugene';
export type { Lockup, FinalTermsHoldings, IssuanceHoldings };

const EUGENE = /유진투자증권/;
const squash = (s: string) => s.replace(/\s/g, '');

/** "상장 후 6개월", "1년", "15일" → 기간. 읽을 수 없으면 undefined */
export function parseLockup(raw: string): Lockup | undefined {
  const s = squash(raw);
  const y = /(\d+)년/.exec(s), m = /(\d+)개월/.exec(s), d = /(\d+)일/.exec(s);
  if (y) return { months: Number(y[1]) * 12 };
  if (m) return { months: Number(m[1]) };
  if (d) return { days: Number(d[1]) };
  return undefined;
}

type Rows = string[][];
function tables(xml: string): Rows[] {
  const $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } });
  return $('table').toArray().map(t => $(t).find('tr').toArray()
    .map(tr => $(tr).find('td,th,te,tu').toArray().map(c => $(c).text().replace(/\s+/g, ' ').trim())));
}
const header = (rows: Rows) => squash((rows[0] ?? []).join('|'));
const firmRow = (rows: Rows) => rows.find(r => EUGENE.test(r[0] ?? ''));

export function parseFinalTermsHoldings(xml: string): FinalTermsHoldings {
  const out: FinalTermsHoldings = {};
  // 정정 문서는 같은 표가 정정 전/후로 반복된다. 뒤에 나온 것(정정 후)이 이긴다
  for (const rows of tables(xml)) {
    const h = header(rows);
    if (h.startsWith('취득자') && h.includes('의무보유기간')) {
      const r = firmRow(rows);
      if (r) out.obligation = { shares: parseNumber(r[2])!, amountKrw: parseNumber(r[3]), lockup: parseLockup(r[4] ?? '') };
    } else if (h.startsWith('취득자') && rows.some(r => squash(r.join('')).includes('의무배정수량미달'))) {
      const r = firmRow(rows);
      if (r) out.conditional = { shares: parseNumber(r[2])!, amountKrw: parseNumber(r[3]) };
    } else if (h.includes('성명') && /매각제한기간|의무보유기간/.test(h)) {
      // 주주별 매각제한 표: 첫 칸(구분)이 합쳐져 있어 줄마다 칸 수가 다르다. 이름 칸을 기준으로 읽는다
      for (const r of rows) {
        const i = r.findIndex(c => EUGENE.test(c));
        if (i < 0 || r.some(c => c.includes('의무인수'))) continue;
        const after = parseNumber(r[i + 5]);
        if (after) out.investment = { shares: after, lockup: parseLockup(r[r.length - 2] ?? '') };
      }
    }
  }
  const text = squash(cheerio.load(xml, { xml: true }).text());
  const w = [...text.matchAll(/행사가능주식수([\d,]+)주행사가능기간상장일로부터(\d+)개월이후(\d+)개월이내행사가격(?:확정공모가액)?([\d,]+원)?/g)].pop();
  if (w) out.warrant = { shares: parseNumber(w[1])!, fromMonths: Number(w[2]), toMonths: Number(w[3]),
    ...(w[4] ? { price: parseNumber(w[4]) } : {}) };
  return out;
}

export function parseIssuanceHoldings(xml: string): IssuanceHoldings {
  const text = squash(cheerio.load(xml, { xml: true }).text());
  const cancelled = (lead: RegExp) => { const m = lead.exec(text); return !!m && /발행하지않습/.test(text.slice(m.index, m.index + 300)); };
  const out: IssuanceHoldings = {
    obligationCancelled: cancelled(/상장주선인의의무인수분은공모주식/),
    conditionalCancelled: cancelled(/의무취득분은공모주식수의1%/),
    unsubscribedBy: [],
  };
  const m = /([\d,]+)주의실권이발생하였으며,(.{0,120}?)가자기계산으로인수/.exec(text);
  if (m) {
    out.unsubscribed = parseNumber(m[1]);
    // "대표주관회사인 유진투자증권㈜과 인수회사인 신영증권㈜" → 역할 이름 뒤의 회사명만
    out.unsubscribedBy = [...m[2].matchAll(/(?:회사|주관사)인([가-힣A-Za-z]+증권)/g)].map(x => x[1]);
  }
  return out;
}
