import * as cheerio from 'cheerio';
import { parseNumber } from '../parse';

/**
 * 공모에서 증권사(주관사)가 갖게 되는 물량을 공시 원문에서 읽는다. 회사별로 모두 읽고, 누가 주관사인지는 나중에 거른다.
 * - 발행조건확정 신고서(또는 같은 날 투자설명서): 상장주선인 의무인수분, 1% 의무취득분(조건부), 상장 전 투자분, 신주인수권
 * - 증권발행실적보고서: 실권주 인수, 그리고 그 때문에 의무인수·의무취득 신주를 발행하지 않았는지
 */

import type { Lockup, FinalTermsHoldings, IssuanceHoldings, FirmLot } from '../../src/lib/holdings';
import { brokerShort } from '../../src/lib/brokers';
export type { Lockup, FinalTermsHoldings, IssuanceHoldings };

/** 증권사 이름: '…증권', '…금융투자' 로 끝남 (투자조합·펀드 이름은 빼려고 끝을 본다) */
const FIRM = /(증권|금융투자)\s*(㈜|\(주\)|주식회사)?$/;
const squash = (s: string) => s.replace(/\s/g, '');

/** "상장 후 6개월", "1년", "15일" → 기간. 읽을 수 없으면 undefined */
const opt = <K extends string, V>(k: K, v: V | undefined) => (v === undefined ? {} : { [k]: v } as Record<K, V>);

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
/** 회사별 줄 (머리줄·합계 제외). 위 줄과 합쳐진 칸(rowspan)이 빠진 줄은 칸이 적으니, 머리줄 칸 수에 맞게 증권사 이름 뒤에 빈 칸을 채운다 */
const firmRows = (rows: Rows) => {
  const width = rows[0]?.length ?? 0;
  return rows.slice(1).filter(r => FIRM.test(r[0] ?? '') && !/합계|^계$/.test(squash(r[0] ?? '')))
    // 짧은 줄은 합쳐진 '증권의 종류' 칸만 채운다 (뒤쪽 비고 칸이 빠진 것은 그대로 둔다)
    .map(r => (r.length < width ? [r[0], '', ...r.slice(1)] : r))
    .filter(r => parseNumber(r[2]) != null);
};
/** 같은 회사의 줄은 뒤에 나온 것(정정 후)이 이긴다. 회사 이름 표기는 달라도 같은 회사로 묶는다 */
function put(m: Map<string, FirmLot>, lot: FirmLot) { m.set(brokerShort(lot.firm), lot); }

export function parseFinalTermsHoldings(xml: string): FinalTermsHoldings {
  const ob = new Map<string, FirmLot>(), cond = new Map<string, FirmLot>(), inv = new Map<string, FirmLot>();
  for (const rows of tables(xml)) {
    const h = header(rows);
    if (h.startsWith('취득자') && h.includes('의무보유기간')) {
      for (const r of firmRows(rows)) put(ob, { firm: r[0], shares: parseNumber(r[2])!, ...opt('amountKrw', parseNumber(r[3])), ...opt('lockup', parseLockup(r[4] ?? '')) });
    } else if (h.startsWith('취득자') && rows.some(r => squash(r.join('')).includes('의무배정수량미달'))) {
      for (const r of firmRows(rows)) put(cond, { firm: r[0], shares: parseNumber(r[2])!, ...opt('amountKrw', parseNumber(r[3])) });
    } else if (h.includes('성명') && /매각제한기간|의무보유기간/.test(h)) {
      // 주주별 매각제한 표: 첫 칸(구분)이 합쳐져 있어 줄마다 칸 수가 다르다. 증권사 이름 칸을 기준으로 읽는다
      for (const r of rows) {
        const i = r.findIndex(c => FIRM.test(c) && c.length <= 20);
        if (i < 0 || r.some(c => c.includes('의무인수'))) continue;
        const after = parseNumber(r[i + 5]);
        if (after) put(inv, { firm: r[i], shares: after, ...opt('lockup', parseLockup(r[r.length - 2] ?? '')) });
      }
    }
  }
  const out: FinalTermsHoldings = { obligation: [...ob.values()], conditional: [...cond.values()], investment: [...inv.values()] };
  const text = squash(cheerio.load(xml, { xml: true }).text());
  const w = [...text.matchAll(/행사가능주식수([\d,]+)주행사가능기간상장일로부터(\d+)개월이후(\d+)개월이내행사가격(?:확정공모가액)?([\d,]+원)?/g)].pop();
  if (w) out.warrant = { shares: parseNumber(w[1])!, fromMonths: Number(w[2]), toMonths: Number(w[3]),
    ...(w[4] ? { price: parseNumber(w[4]) } : {}) };
  else { const v = warrantFromSentence(text); if (v) out.warrant = v; }
  return out;
}

/**
 * 표가 아니라 위험 요인·인수 사항의 문장으로만 적힌 대표주관회사 신주인수권. 예:
 * "행사가능주식수는 공모주식수량의 5.0%인 45,000주이고 … 행사가능기간은 상장일부터 3개월 이후 18개월 이내",
 * "대표주관회사가 취득할 수 있도록 해당 신주인수권 100,000주에 관한 계약", "대표주관회사가 취득한 신주인수권 63,000주는 상장일로부터 3개월 이후".
 * 끝나는 달이 없으면 규정상 최장인 18개월로 둔다 (증권인수업무 등에 관한 규정 제10조의2)
 */
function warrantFromSentence(text: string): FinalTermsHoldings['warrant'] {
  const m = /신주인수권의행사가능주식수는[^,]{0,40}?인([\d,]+)주/.exec(text)
    ?? /대표주관회사가취득(?:할수있도록(?:해당)?|한)신주인수권([\d,]+)주/.exec(text)
    ?? /대표주관회사가취득할수있도록([\d,]+)주에관한신주인수권계약/.exec(text);
  if (!m) return undefined;
  const near = text.slice(m.index, m.index + 700);
  const from = /상장일(?:로)?부터(\d+)개월(?:이후|~)/.exec(near);
  const to = /상장일(?:로)?부터(?:\d+개월(?:이후|~))?(\d+)개월이내/.exec(near) ?? /(\d+)개월이내/.exec(near);
  const toM = to ? Number(to[1]) : 18;
  const fromM = from ? Number(from[1]) : 3;
  return { shares: parseNumber(m[1])!, fromMonths: fromM, toMonths: toM > fromM ? toM : 18 };
}

/** 기관투자자 의무보유확약기간별 배정현황 표의 합계 비중: 1개월 이상 확약(최소)과 미확약을 뺀 전체(최대) */
function lockupAllocation($: cheerio.CheerioAPI): { lockupMin?: number; lockupMax?: number } {
  for (const t of $('TABLE').toArray()) {
    const rows = $(t).find('TR').toArray().map(r => $(r).find('TD,TH,TE,TU').toArray().map(c => squash($(c).text())));
    if (!rows.some(r => r[0] === '확약기간') || !rows.some(r => r[0] === '미확약')) continue;
    const share = (r: string[]) => { const v = parseFloat(r[r.length - 1].replace(/,/g, '')); return Number.isFinite(v) ? v / 100 : undefined; };
    const none = rows.find(r => r[0] === '미확약');
    const months = rows.filter(r => /^\d+개월확약$/.test(r[0])).map(share);
    if (!none || share(none) == null || months.some(x => x == null)) return {};
    return { lockupMin: months.reduce<number>((a, b) => a + (b ?? 0), 0), lockupMax: 1 - share(none)! };
  }
  return {};
}

export function parseIssuanceHoldings(xml: string): IssuanceHoldings {
  const $doc = cheerio.load(xml, { xml: true });
  const text = squash($doc.text());
  const cancelled = (lead: RegExp) => { const m = lead.exec(text); return !!m && /발행하지않습/.test(text.slice(m.index, m.index + 300)); };
  const out: IssuanceHoldings = {
    obligationCancelled: cancelled(/상장주선인의의무인수분은공모주식/),
    conditionalCancelled: cancelled(/의무취득분은공모주식수의1%/),
    unsubscribedBy: [],
    ...lockupAllocation($doc),
  };
  const m = /([\d,]+)주의실권이발생하였으며,(.{0,120}?)가자기계산으로인수/.exec(text);
  if (m) {
    out.unsubscribed = parseNumber(m[1]);
    // "대표주관회사인 유진투자증권㈜과 인수회사인 신영증권㈜" → 역할 이름 뒤의 회사명만
    out.unsubscribedBy = [...m[2].matchAll(/(?:회사|주관사)인([가-힣A-Za-z]+증권)/g)].map(x => x[1]);
  }
  return out;
}
