import { addDays } from '../../src/lib/dates';
import type { IpoRecord } from '../../src/lib/types';
import { atFinal, type FeeFile } from '../../src/lib/offer-fee';

type Row = [number, number, number];
const cells = (doc: string) => doc.replace(/<\/T[DHEU]>/gi, '|').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&cr;|¶/g, ' ').replace(/\s+/g, ' ').replace(/(?<=\d)\s?,\s?(?=\d{3}(?!\d))/g, ',');
/** 인수인 표(인수수량, 인수금액, 인수대가)를 모두 찾아, 확정 공모금액과 맞는 마지막 표를 쓴다. 없으면 마지막 표를 final: false로.
    금액 칸의 쉼표·마침표·띄어쓰기 실수는 숫자만 읽고, 금액만 옛 값이어도 바로 아래에 확정공모가 기준이라고 적혀 있으면 수량 × 확정공모가로 바로잡는다 */
export function readFees(doc: string, amount: number, price?: number): { list: Row[]; final: boolean; once?: true } | undefined {
  const t = cells(doc), all: Row[][] = [];
  for (const m of t.matchAll(/인수\s?수량[^|]{0,12}\|[\s|]*인수\s?금액[^|]{0,12}\|[\s|]*인수\s?(?:대가|수수료)[^|]{0,12}\|/g)) {
    const s = t.slice(m.index! + m[0].length, m.index! + 9000), end = s.search(/청약\s?기일|인수\s?수량/), body = end < 0 ? s.slice(0, 4000) : s.slice(0, end);
    const list = [...body.matchAll(/(?<![\d,])(\d[\d,]*)\s*주?\s*\|[\s|]*(\d[\d,. ]{8,})원?[\s,.]*\|[\s|]*(\d[\d,. ]{6,})원?[\s,.]*\|/g)].map(x => [x[1], x[2], x[3]].map(v => Number(v.replace(/\D/g, ''))) as Row).filter(x => x[2] < x[1]);
    // 합계 줄까지 읽혔으면 뺀다
    if (list.length > 2) { const l = list.at(-1)!, w = list.slice(0, -1).reduce((a, x) => a + x[1], 0); if (Math.abs(l[1] / w - 1) < 1e-6) list.pop(); }
    const next = s.search(/인수\s?수량/), note = next < 0 ? s : s.slice(0, next), q = price && list.reduce((a, x) => a + x[0], 0) * price;
    if (q && !atFinal(list, amount) && Math.abs(q / amount - 1) < .005 && new RegExp(`확정\\s?공모\\s?가\\s?액?\\s?인?\\s?${price!.toLocaleString('en-US')}\\s?원`).test(note)) for (const x of list) x[1] = x[0] * price!;
    if (list.length) all.push(list);
  }
  const hit = all.filter(l => atFinal(l, amount)).at(-1); if (!hit) return all.length ? { list: all.at(-1)!, final: false } : undefined;
  // 인수인 표 말고도 인수수수료 표나 발행제비용에 같은 합계(또는 몫)가 적혀 있는지: 표 안의 숫자 하나가 틀려도 드러난다
  const digits = t.replace(/(?<=\d)[,.]\s?(?=\d)/g, ''), sum = hit.reduce((a, x) => a + x[2], 0), times = (n: number) => digits.match(new RegExp(`(?<!\\d)${n}(?!\\d)`, 'g'))?.length ?? 0, k = Math.round(sum / 1000);
  const again = hit.length > 1 ? times(sum) > 0 || hit.every(x => times(x[2]) > 1) : times(sum) > 1;
  return { list: hit, final: true, ...(again || times(k) || times(k - 1) || times(k + 1) ? {} : { once: true as const }) };
}

/** filings는 새 것부터. 상장한 회사 가운데 아직 읽지 않은 곳을 최근 상장부터 limit곳까지, 확정 표가 나올 때까지 세 건을 읽는다 */
export async function updateFees(records: IpoRecord[], prev: FeeFile, filings: (r: IpoRecord) => string[], doc: (no: string) => Promise<string | undefined>, today: string, limit: number): Promise<FeeFile> {
  const out: FeeFile = { ...prev }, done = (r: IpoRecord, x: FeeFile[string]) => 'list' in x && (!!x.final || atFinal(x.list, r.offer.amountKrw!));
  const todo = records.filter(r => (r.listingType === 'general' || r.listingType === 'transfer') && r.dates.listing && r.dates.listing <= today && r.offer.amountKrw && (!out[r.id] || (r.dates.listing >= addDays(today, -30) && !done(r, out[r.id]))))
    .sort((a, b) => b.dates.listing!.localeCompare(a.dates.listing!)).slice(0, limit);
  for (const r of todo) try {
    let best: { list: Row[]; no: string; once?: true } | undefined, read = '';
    for (const no of filings(r).slice(0, 3)) { const d = await doc(no); if (!d) continue; read ||= no; const x = readFees(d, r.offer.amountKrw!, r.offer.finalPrice); if (x && (x.final || !best)) best = { list: x.list, no, ...(x.once ? { once: true as const } : {}) }; if (x?.final) break; }
    if (best) out[r.id] = best; else if (read) out[r.id] = { none: true, no: read };
  } catch (e) { console.log(`인수수수료 ${r.name}: ${String(e).slice(0, 100)}`); }
  return out;
}
