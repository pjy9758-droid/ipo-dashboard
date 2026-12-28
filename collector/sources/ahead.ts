/** 차례대로 쓸 문서를 미리 width개까지 함께 받아 둔다. 한 문서를 달라고 하면 그다음 것들을 받기 시작한다.
 *  오류는 그 문서를 달라고 한 때에 난다 */
export function ahead<T>(order: string[], fetchOne: (n: string) => Promise<T>, width = 4): (n: string) => Promise<T> {
  const going = new Map<string, Promise<T>>();
  let next = 0;
  const start = (n: string) => { const p = fetchOne(n); p.catch(() => {}); going.set(n, p); return p; };
  return async n => {
    const at = order.indexOf(n, 0);
    if (at >= next) next = at + 1;
    const mine = going.get(n) ?? start(n);
    while (going.size < width && next < order.length) { const m = order[next++]; if (!going.has(m)) start(m); }
    try { return await mine; } finally { going.delete(n); }
  };
}
