/** 숫자가 자리마다 나뉘어 있어도(RollNumber) 글자로 찾는다: 글자가 맞는 가장 안쪽 요소들 */
export function rolled(t: string | RegExp, root: Element = document.body): Element[] {
  const hit = (e: Element) => (typeof t === 'string' ? e.textContent?.trim() === t : t.test(e.textContent ?? ''));
  return [...root.querySelectorAll('*')].filter(e => hit(e) && ![...e.children].some(hit));
}
