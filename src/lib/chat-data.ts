import type { IpoRecord } from './types';
import type { RiskEntry } from './risks';
import type { EstimatesFile } from './estimates';
import { returnOf, offerBase, bandPosition } from './format';
import { leadBrokers } from './brokers';

/** 신고서 Q&A가 읽는 회사 한 곳 (짧은 키로 줄여 용량을 아낀다) */
export interface ChatCompany {
  id: string; n: string; m: string; ty: string;
  dt: { filed?: string; listing?: string; pre?: string };
  lead: string[]; th: string[]; ind?: string; biz?: string;
  val?: { model: string; basis?: string; x?: number; disc?: [number, number] };
  off?: { band?: [number, number]; fin?: number; amt?: number; pos?: string };
  res?: { inst?: number; retail?: number; lock?: number };
  ret?: { d1?: number; now?: number };
  risk?: { b: string[]; c: string[] };
  est?: { y: string; rev: number | null; net: number | null; arev: number | null; anet: number | null }[];
}

const r1 = (x: number | null | undefined) => (x == null ? undefined : Math.round(x * 1000) / 1000);

/** 공개 데이터만 모아 Q&A용 목록을 만든다 (2016년 이후 일반·스팩합병 상장과 진행 중인 공모) */
export function buildChatData(records: IpoRecord[], risks: Record<string, RiskEntry>, estimates: EstimatesFile['byId'],
  themes: Record<string, { t: string[]; s?: string }>): ChatCompany[] {
  return records
    .filter(r => (r.listingType === 'general' || r.listingType === 'spac_merger') && (r.dates.listing ?? r.dates.registrationFiled ?? r.dates.preReviewFiled ?? '') >= '2016')
    .map(r => {
      const rk = risks[r.id];
      const es = estimates[r.id];
      const base = offerBase(r);
      const c: ChatCompany = {
        id: r.id, n: r.name, m: r.market, ty: r.listingType,
        dt: { filed: r.dates.registrationFiled, listing: r.dates.listing, pre: r.dates.preReviewFiled },
        lead: leadBrokers(r).length ? leadBrokers(r) : r.offer.underwriters,
        th: themes[r.id]?.t ?? [], ind: r.financials?.industry, biz: themes[r.id]?.s?.slice(0, 160),
      };
      const v = r.offer.valuation;
      if (v) c.val = { model: v.model, basis: v.basis, x: v.multiple, disc: v.discount };
      if (r.offer.priceBandLow || r.offer.finalPrice) c.off = { band: r.offer.priceBandLow && r.offer.priceBandHigh ? [r.offer.priceBandLow, r.offer.priceBandHigh] : undefined, fin: r.offer.finalPrice, amt: r.offer.amountKrw, pos: bandPosition(r) };
      if (r.results.institutionalCompetition != null || r.results.retailCompetition != null) c.res = { inst: r.results.institutionalCompetition, retail: r.results.retailCompetition, lock: r.results.lockupRatio };
      if (base) c.ret = { d1: r1(returnOf(r, r.prices.firstDayClose)), now: r1(returnOf(r, r.prices.latest)) };
      if (rk && !('none' in rk)) c.risk = { b: rk.b, c: rk.c };
      if (es && !('none' in es)) c.est = Object.keys(es.est).sort().map(y => ({ y, rev: es.est[y].rev, net: es.est[y].net, arev: es.actual[y]?.rev ?? null, anet: es.actual[y]?.net ?? null }));
      return JSON.parse(JSON.stringify(c)) as ChatCompany;   // undefined 칸 지움
    });
}
