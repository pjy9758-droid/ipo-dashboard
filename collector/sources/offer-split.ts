import type { IpoRecord } from '../../src/lib/types';
import type { SplitFile } from '../../src/lib/offer-split';
import { addDays } from '../../src/lib/dates';

const NUM = String.raw`(\d{1,3}(?:,\d{3})+)`, int = (s: string) => Number(s.replace(/,/g, ''));
/** 표와 띄어쓰기를 걷어 낸 글: '1, 757,609', '신주모 집', '1.960,000'처럼 끊긴 것을 잇는다 */
export const plainText = (doc: string): string => doc.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&cr;|[|¶]/g, ' ').replace(/\s+/g, ' ')
  .replace(/(?<=\d)\s?,\s?(?=\d{3}(?!\d))/g, ',').replace(/(?<=\d)\.(?=\d{3},\d{3})/g, ',').replace(/신\s?주\s?모\s?집/g, '신주모집').replace(/구\s?주\s?매\s?출/g, '구주매출');

/** 투자설명서의 "신주모집 1,960,000주와 구주매출 440,000주의 일반공모 방식" 가운데, 더한 수가 실제 공모주식수(공모금액 ÷ 공모가)와 맞는 것만.
    정정 전 수량도 함께 적혀 있어 맞는 것이 없거나 서로 다른 답이 나오면 비워 둔다 */
export function readSplit(texts: string[], shares: number): { f: number; o: number } | undefined {
  const all: [number, number][] = [], ts = texts.map(plainText);
  for (const t of ts) for (const m of t.matchAll(/방식에\s*의|방법에\s*의|방식으로|일반공모/g)) {
    const before = t.slice(Math.max(0, m.index - 260), m.index), at = Math.max(...['상장공모', '상장 공모', '공모는', '금번'].map(k => before.lastIndexOf(k)));
    if (at < 0) continue;
    const s = before.slice(at), f = s.match(new RegExp(String.raw`신주\s*(?:모집|발행)[^\d]{0,14}${NUM}`)) ?? s.match(new RegExp(String.raw`${NUM}\s*주?\s*(?:\([^)]*\))?\s*(?:의|를)?\s*신주\s*모집`));
    const o = s.match(new RegExp(String.raw`구주\s*를?\s*매출[^\d]{0,14}${NUM}`)) ?? (f ? s.match(new RegExp(String.raw`[)주]\s*[,와및]?\s*매출\s*${NUM}`)) : null);
    if (f || o) all.push([f ? int(f[1]) : 0, o ? int(o[1]) : 0]);
  }
  // 수량 없이 '신주모집 일반공모 방식'이나 '100% 신주모집으로 진행'이라고만 적은 신고서: 공모주식수가 함께 적혀 있으면 모두 신주다
  if (!all.length) for (const t of ts) {
    const m = t.match(/공모는\s*(?:총\s*[\d,]+\s*DR의\s*)?신주모집의?\s*(?:\(?100[.\d]*%\)?\s*)?일반공모\s*방식/);
    const all100 = /공모는\s*100(?:\.0+)?\s*%\s*신주모집으로\s*진행/.test(t);
    if ((m || all100) && t.includes(Math.round(shares).toLocaleString('en-US'))) all.push([Math.round(shares), 0]);
  }
  const hit = new Map(all.filter(([f, o]) => Math.abs((f + o) / shares - 1) <= .0005).map(x => [x.join(), x]));
  if (hit.size !== 1) return undefined;
  const [[f, o]] = hit.values(); return { f, o };
}

/** filings는 새 것부터. 상장한 회사 가운데 아직 읽지 않은 곳의 투자설명서를 최근 상장부터 limit곳까지 읽는다 */
export async function updateSplits(records: IpoRecord[], prev: SplitFile, filings: (r: IpoRecord) => string[], doc: (no: string) => Promise<string | undefined>, today: string, limit: number): Promise<SplitFile> {
  const out: SplitFile = { ...prev }; let n = 0;
  const todo = records.filter(r => (r.listingType === 'general' || r.listingType === 'transfer') && r.dates.listing && r.dates.listing <= today && r.offer.amountKrw && r.offer.finalPrice && !(out[r.id] && 'f' in out[r.id]))
    .sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!));
  for (const r of todo) {
    if (n >= limit) break;
    const no = filings(r)[0], old = out[r.id];
    if (!no || (old && 'none' in old && old.no === no)) continue;
    n++;
    try { const x = await doc(no); if (x) out[r.id] = { ...(readSplit([x], r.offer.amountKrw! / r.offer.finalPrice!) ?? { none: true }), no }; } catch (e) { console.log(`신주·구주 ${r.name}: ${String(e).slice(0, 100)}`); }
  }
  return out;
}

const bare = (s: string) => s.replace(/\s|㈜|\(주\)|주식회사/g, '').toLowerCase();
/** 최근 30일 안에 상장한 회사의 상장 첫날 상장주식수(거래소 일별 시세)를 적는다. 공모비율의 분모. day는 그날 그 시장의 종목명 → 상장주식수 */
export async function fillFirstDay(records: IpoRecord[], file: SplitFile, day: (market: string, d: string) => Promise<Record<string, number>>, today: string): Promise<SplitFile> {
  const out: SplitFile = { ...file };
  for (const r of records) {
    const x = out[r.id], d = r.dates.listing;
    if (!x || x.t || !d || !r.market || d > today || d < addDays(today, -30)) continue;
    try { const all = await day(r.market, d), nm = Object.keys(all).find(k => bare(k) === bare(r.name)); if (nm) out[r.id] = { ...x, t: all[nm] }; } catch (e) { console.log(`첫날 주식수 ${r.name}: ${String(e).slice(0, 100)}`); }
  }
  return out;
}
