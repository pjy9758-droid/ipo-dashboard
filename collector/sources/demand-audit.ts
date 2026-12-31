import * as cheerio from 'cheerio';

/** 신고서의 표: 바로 앞 문단과 줄·칸의 글자 */
export type Table = [before: string, rows: string[][]];
/** 검산에 쓰는 값: 기관 신청수량 합계, 표에 적힌 경쟁률, 따로 센 확약 비율 */
export interface DemandAudit { qty?: number; comp?: number; lock?: number }

const text = (s: string) => s.replace(/&cr;/g, ' ').replace(/\s+/g, ' ').trim();
export function tablesOf(xml: string): Table[] {
  const $ = cheerio.load(xml, { xml: { xmlMode: true, lowerCaseTags: true, decodeEntities: true } });
  return $('table').toArray().map(t => [text($(t).prevAll('p').slice(0, 3).text()), $(t).find('tr').toArray().map(tr => $(tr).find('td,th,te,tu').toArray().map(c => text($(c).text())))]);
}

const num = (s?: string) => { const m = /^[\s:]*([\d,]+(?:\.\d+)?)\s*(?:주|배|[:대]\s*1)?\s*$/.exec((s ?? '').normalize('NFKC').replace(/^\s*1\s*:\s*(?=[\d,.]{3,})/, '')); return m ? Number(m[1].replace(/,/g, '')) : undefined; };
const name = (r: string[]) => (r[0] ?? '').replace(/\s/g, '').replace(/^\d\.(?=\D)/, '').replace(/\(?주\d*\)|\*\d?$/g, '');
const near = (a: number | undefined, b: number) => a !== undefined && Math.abs(a / b - 1) < .002;
const isTotal = (r: string[]) => /^(총?합계|계)$/.test(name(r)), isPeriod = (r: string[]) => /^\d+(개월|일|주일?)(이상)?(확약)?$/.test(name(r));

/** 경쟁률과 확약 비율을 수집과 다른 길로 다시 센다: 신청수량 합계를 기준으로 삼아, 그 수가 적힌 칸을 찾아 간다 */
export function auditDemand(tables: Table[]): DemandAudit {
  const out: DemandAudit = {};
  for (const [, rows] of tables) {
    const pick = (re: RegExp) => rows.filter(r => re.test(name(r))).map(r => r.slice(1).map(num).findLast(x => x !== undefined)).find(x => x !== undefined);
    const q = pick(/^(신청)?수량(\(주\))?$/), c = pick(/^(단순)?경쟁률/);
    if (q && c) { out.qty = q; out.comp = c; }   // 정정 전·후가 함께 실리면 마지막
  }
  const { qty } = out;
  if (!qty) return out;
  const found = (all: string[], open: string[]) => {
    const v = num(open.at(all.findLastIndex(c => near(num(c), qty)) - all.length));
    if (v !== undefined && v <= qty * 1.002) out.lock = Math.max(0, 1 - v / qty);
  };
  let prev: string[][] | undefined;   // 바로 앞의 확약 표
  for (const [, rows] of tables) {
    const own = rows.some(r => isPeriod(r) && r.length > 2), open = rows.find(r => name(r) === '미확약');
    if (own) {
      const all = rows.find(r => isTotal(r) && r.some(c => near(num(c), qty)));
      if (all && open) found(all, open);
      else if (!open) {
        // 확약한 물량만 적는 옛 서식. 건수와 헷갈리지 않게 줄마다 가장 큰 수를 더한다 (합계 칸에는 다른 수가 적히기도 한다)
        const big = (r?: string[]) => Math.max(0, ...(r ?? []).slice(1).map(c => num(c) ?? 0)), parts = rows.filter(isPeriod).reduce((t, r) => t + big(r), 0), all = big(rows.find(isTotal));
        const said = rows.filter(r => name(r).includes('비율')).flatMap(r => r.slice(1).map(c => num(c.replace('%', '')))).findLast(x => x !== undefined);
        const got = said !== undefined && Math.abs(all / qty * 100 - said) < .1 ? all : parts;
        if (got >= 100_000 && got < qty) out.lock = got / qty;
      }
      prev = rows;
    } else if (prev && rows.some(r => r.length > 2)) {
      // 국내와 해외로 나뉜 표의 뒤쪽은 줄 이름이 없다: 앞 표에서 미확약이 합계보다 몇 줄 위였는지를 따른다
      const up = prev.findIndex(isTotal) - prev.findIndex(r => name(r) === '미확약'), at = rows.findLastIndex(r => r.every(c => c === '-' || c === '' || num(c) !== undefined) && r.some(c => near(num(c), qty)));
      if (at > 0 && up > 0 && prev.some(r => name(r) === '미확약') && rows[at - up]?.length === rows[at].length) found(rows[at], rows[at - up]);
      prev = undefined;
    }
  }
  return out;
}
