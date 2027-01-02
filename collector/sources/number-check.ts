/** AI가 쓴 글의 숫자가 원문에 실제로 있는지 본다. 반올림한 값과 백만원, 억원으로 단위만 바꾼 값은 같은 숫자로 친다 */
const NUM = /(?<![\d.,])\d[\d,]*(?:\.\d+)?/g;
const clean = (s: string) => s.replace(/,/g, '');
const cache = new Map<string, { nums: number[]; set: Set<number> }>();
function parsed(source: string) {
  let c = cache.get(source);
  if (!c) { const nums = [...new Set([...source.matchAll(NUM)].map(m => Number(clean(m[0]))).filter(Number.isFinite))]; c = { nums, set: new Set(nums) }; cache.clear(); cache.set(source, c); }
  return c;
}

export function unsourced(text: string, source: string): string[] {
  const { nums, set } = parsed(source);
  return [...text.matchAll(NUM)].map(m => m[0].replace(/,$/, '')).filter(raw => {
    const s = clean(raw), v = Number(s), dec = s.split('.')[1]?.length ?? 0;
    // 한두 자리 정수(몇 곳, 몇 월)와 연도는 셈하거나 풀어 쓴 말일 수 있어 보지 않는다
    if (!dec && (s.length < 3 || /^20\d\d$/.test(s)) || set.has(v)) return false;
    const half = .5 / 10 ** dec + 1e-9;
    return !nums.some(n => Math.abs(n - v) <= half || (v >= 100 && [1e3, 1e6, 1e8, 1e2, 1e5].some(k => Math.abs(n / k - v) <= Math.max(half, .5) + 1e-9)));
  });
}

/** 원문에 없는 숫자가 든 문장을 뺀 글 */
export const keepSourced = (text: string, source: string): string =>
  text.split(/(?<=다\.)\s+/).filter(s => !unsourced(s, source).length).join(' ');
