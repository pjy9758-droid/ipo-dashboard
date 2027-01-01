import type { IpoRecord } from '../../src/lib/types';
import type { FinalValuation, ValuationFile } from '../../src/lib/valuation-final';
import { addDays } from '../../src/lib/dates';

/** 표와 띄어쓰기를 걷어 낸 글. '42, 500', '21 .2'처럼 끊긴 숫자를 잇는다 */
const plain = (doc: string) => doc.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&cr;/g, ' ').replace(/\s+/g, ' ').replace(/(?<=\d)\s?,\s?(?=\d{3}(?!\d))/g, ',').replace(/(?<=\d)\s?\.\s?(?=\d)/g, '.');
const num = (s: string) => Number(s.replace(/,/g, '')), OFF = 4;   // 신고서의 할인율은 반올림이나 오타로 다시 셈한 값과 조금 다르기도 하다 (%p)

/** 산출표('주당 평가가액 N원, 할인율 A% ~ B%, 희망공모가액, 확정공모가액')에서 평가가액과 할인율. 할인율은 평가가액 바로 뒤의 것만 본다 (다른 상장사의 할인율과 우연히 맞지 않게).
    확정공모가가 적힌 표, 희망가까지 적힌 표 순으로 고르고, 확정 표가 둘이면 쓰던 값을, 아니면 뒤에 적힌 것(정정 후)을 쓴다.
    평가가액을 셈한 표의 적용 배수가 쓰던 배수와 다르면 그것을 함께 준다 */
export function readValuation(doc: string, lo: number, hi: number, now?: { model?: string; multiple?: number; perShare?: number }, price?: number): Omit<FinalValuation, 'no'> | undefined {
  const t = plain(doc), all: { p: number; d: [number, number]; rank: number }[] = [], at = [...t.matchAll(/(?:평가\s?가[액치]|평가\s?가격|적정\s?주가|주당\s?가치)[^%]{0,60}?(\d{1,3}(?:,\d{3})+)/g)].filter(m => num(m[1]) > hi);
  const says = (x: number) => new RegExp(`(?<![\\d,])${x.toLocaleString('en-US')}(?![\\d,])`);
  const fixedAt = (w: string) => num(w.match(/확정\s?(?:주당\s?)?공모\s?가[^%]{0,45}?(\d{1,3}(?:,\d{3})+)/)?.[1] ?? '0') === price;
  for (const [i, m] of at.entries()) {
    const p = num(m[1]), end = m.index + m[0].length;
    const w = t.slice(end, Math.min(end + 320, at[i + 1]?.index ?? Infinity)), a = (1 - hi / p) * 100, b = (1 - lo / p) * 100;
    // 확정 표가 희망가의 범위 대신 확정가의 할인율 하나만 적기도 한다: 희망가의 할인율은 셈해서 쓴다
    const one = price && p > price ? w.match(/^[^%]{0,60}?(\d{1,2}(?:\.\d+)?)\s?%(?!\s?[~∼～〜\-–])/) : null;
    if (one && Math.abs(Number(one[1]) - (1 - price! / p) * 100) < .6 && fixedAt(w)) { all.push({ p, d: [Math.round(a * 100) / 100, Math.round(b * 100) / 100], rank: 2 }); continue; }
    for (const q of w.slice(0, 260).matchAll(/(\d{1,2}(?:\.\d+)?)\s?%?\s?(?:[~∼～〜\-–]|에서)?\s?(\d{1,2}(?:\.\d+)?)\s?%/g)) {
      const d = [Number(q[1]), Number(q[2])].sort((x, y) => x - y) as [number, number];
      if (Math.abs(d[0] - a) > OFF || Math.abs(d[1] - b) > OFF) continue;
      all.push({ p, d, rank: fixedAt(w.slice(q.index)) ? 2 : says(lo).test(w) && says(hi).test(w) ? 1 : 0 }); break;
    }
  }
  const top = Math.max(...all.map(x => x.rank)), best = (top === 2 ? all.findLast(x => x.rank === 2 && x.p === now?.perShare) : undefined) ?? all.findLast(x => x.rank === top), hit = best && { p: best.p, d: best.d };
  let m: number | undefined;
  if (now?.model && now.multiple) {
    const name = now.model.match(/[A-Za-z/]+/)?.[0].replace('/', '\\s?/\\s?') ?? 'PER', p = hit?.p ?? now.perShare;
    // 평가가액을 셈한 표: '적용 PER 배수 (주3) 22.3배 … 주당 평가가액 42,500원'
    const calc = p ? [...t.matchAll(new RegExp(`(?<![\\d,])${p.toLocaleString('en-US')}(?![\\d,])`, 'g'))].flatMap(x => { const c = [...t.slice(Math.max(0, x.index - 420), x.index).split(/(?:평가\s?가[액치]|평가\s?가격|적정\s?주가)[^%]{0,40}?\d{1,3}(?:,\d{3})+/).at(-1)!.matchAll(new RegExp(`(?:적용|평균)[^%\\d]{0,24}(?:${name}|배수|Multiple)\\s?(?:배수|Multiple)?\\s?(?:\\([^)\\d]{1,3}\\)\\s?|\\(주\\s?\\d\\)\\s?)*(\\d{1,3}(?:\\.\\d{1,3})?)(?![\\d,%.])\\s?(배|x)?`, 'gi'))].filter(q => q[2] || q[1].includes('.')).at(-1); return c ? [Number(c[1])] : []; }) : [];   // 바로 앞의 배수만: 그 앞은 다른 방법의 계산표일 수 있다
    const said = new RegExp(`(?<![\\d.])${String(now.multiple).replace('.', '\\.')}0*(?!\\d)`).test(t);
    if (calc.length) { if (!calc.some(x => Math.abs(x - now.multiple!) < .0051)) m = calc.at(-1); }
    else if (!said) m = [...t.matchAll(new RegExp(`(?:적용|평균)\\s?(?:유사회사\\s?평균\\s?)?${name}\\s?(?:배수)?\\s?(?:\\(배\\)|배수)?\\s?(?:\\([A-Z가-힣]\\d?\\)|\\(주\\s?\\d\\))?\\s?(\\d{1,3}(?:\\.\\d+)?)(?![\\d,.%])\\s?(?:배|x)?`, 'g'))].map(x => Number(x[1])).filter(x => x > 0).at(-1);
  }
  return hit || m ? { ...hit, ...(m ? { m } : {}) } : undefined;
}

/** 수요예측이 두 달 안이거나 앞으로인 회사의 마지막 신고서를, 새 신고서가 나왔을 때만 읽는다. filings는 새 것부터 */
export async function updateValuations(records: IpoRecord[], prev: ValuationFile, filings: (r: IpoRecord) => string[], doc: (no: string) => Promise<string | undefined>, today: string): Promise<ValuationFile> {
  const out: ValuationFile = { ...prev };
  for (const r of records) {
    const { priceBandLow: lo, priceBandHigh: hi, valuation: v } = r.offer, at = r.dates.demandForecastStart ?? r.dates.registrationFiled;
    if ((r.listingType !== 'general' && r.listingType !== 'transfer') || !lo || !hi || !v || !at || at < addDays(today, -60)) continue;
    const no = filings(r)[0]; if (!no || out[r.id]?.no === no) continue;
    try { const x = await doc(no); if (x) out[r.id] = { no, ...readValuation(x, lo, hi, v, r.offer.finalPrice) }; } catch (e) { console.log(`평가 ${r.name}: ${String(e).slice(0, 100)}`); }
  }
  return out;
}
