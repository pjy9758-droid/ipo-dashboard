import type { BidMix } from '../../src/lib/types';

const num = (c?: string): number | undefined => { const s = (c ?? '').replace(/[,\s건]/g, ''); return /^\d+$/.test(s) ? Number(s) : /^[-–—]?$/.test(s) ? 0 : undefined; };
const price = (s: string): number[] => [...s.matchAll(/(\d{1,3}(?:[,.]\d{3})+|\d{4,})(?:원|\()/g)].map(m => Number(m[1].replace(/[,.]/g, '')));

/** 신청가격 분포 표. 줄 이름으로 밴드의 어디인지 가르고, 가격 미제시까지 더한 수가 (2% 안에서) '합계' 줄과 같은 칸만 믿는다. 맞는 칸이 없으면 비운다 */
export function readBids(rows: string[][]): BidMix | undefined {
  const list = rows.map(r => ({ l: (r[0] ?? '').replace(/[\s-]/g, ''), r })), total = list.findLast(x => /^(?:총?합계|계)$/.test(x.l))?.r;
  const edge = (w: RegExp) => list.map(x => w.test(x.l) ? price(x.l) : []).find(p => p.length === 1)?.[0];
  const hi = edge(/원\(?(?:밴드)?상단\)?$/) ?? edge(/상단/), lo = edge(/\(?(?:밴드)?하단\)?$/) ?? edge(/하단/);
  const kind = (l: string): keyof BidMix | 'none' | undefined => {
    if (/미제시|시장가/.test(l)) return 'none';
    if (/\(상단초과\)/.test(l)) return 'above';
    if (/\(하단미만\)/.test(l)) return 'below';
    if (/원\((?:밴드)?상단\)$/.test(l)) return 'top';
    if (/원\((?:밴드)?하단\)$/.test(l)) return 'bottom';
    const p = price(l);
    if (p.length && hi && lo) {
      const range = /~|∼|～/.test(l);
      if (range) return p[0] >= hi ? 'above' : Math.max(...p) <= lo ? 'below' : 'within';
      return /초과|이상/.test(l) ? p[0] >= hi ? 'above' : 'within' : /미만/.test(l) ? p[0] <= lo ? 'below' : 'within' : p[0] === hi ? 'top' : p[0] === lo ? 'bottom' : p[0] > hi ? 'above' : p[0] < lo ? 'below' : 'within';
    }
    if (/^\d?(?:희망)?(?:공모가)?(?:밴드)?상단(?:의)?(?:\d{3}%.*|초과.*|이상초과)$/.test(l)) return 'above';
    if (/^\d?(?:밴드)?상단$/.test(l)) return 'top';
    if (/^\d?(?:밴드)?하단$/.test(l)) return 'bottom';
    if (/^\d?(?:밴드)?하단(?:의)?(?:미만|이하|\d{2}%)/.test(l)) return 'below';
    return /중간값|상위\d|하위\d|^밴드내/.test(l) ? 'within' : undefined;
  };
  const rowsIn = list.map(x => ({ r: x.r, k: kind(x.l) })).filter((x): x is { r: string[]; k: keyof BidMix | 'none' } => !!x.k);
  if (!total || rowsIn.length < 2) return undefined;
  // 오른쪽 끝의 '합계' 묶음이 먼저, 건수와 비율을 나란히 적은 표는 첫 칸
  const share = rows.some(r => r.some(c => /참여\s*건수/.test(c))), whole = share || rows.slice(0, 4).some(r => r.some(c => /^(?:총\s*)?합\s*계$/.test(c.trim()))), width = total.length, cols = share ? [1] : [width - 2, width - 1];
  if (!whole) return undefined;   // 투자자 일부만 적은 표
  for (const c of cols) {
    const out = { above: 0, top: 0, within: 0, bottom: 0, below: 0, none: 0 }, t = num(total[c]);
    if (!t || t > 20_000) continue;
    for (const x of rowsIn) out[x.k] += num(x.r[c - width + x.r.length]) ?? 0;
    const { none, ...mix } = out;
    const sum = Object.values(mix).reduce((a, b) => a + b, 0) + none;
    if (Math.abs(sum - t) <= t * .02) return mix;   // 신고서가 합계를 몇 건 틀리게 더한 곳이 있다
  }
  return undefined;
}
