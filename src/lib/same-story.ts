/** 같은 사건을 다룬 제목인지: 머리말([IPO] 등)과 기호를 떼고 글자 2개 묶음이 절반 이상 겹치면 같은 기사로 본다 */
function bigrams(title: string): Set<string> {
  const t = title.replace(/\[[^\]]*\]/g, '').toUpperCase().replace(/[^0-9A-Z가-힣]/g, '');
  const out = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  return out;
}
export function sameStory(a: string, b: string): boolean {
  const A = bigrams(a), B = bigrams(b);
  if (!A.size || !B.size) return false;
  let n = 0; for (const x of A) if (B.has(x)) n++;
  return n / Math.min(A.size, B.size) >= 0.5;
}
