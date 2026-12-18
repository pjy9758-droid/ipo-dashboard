/** 한 줄에 들어가는 글자 크기: 최대 크기로 잰 너비가 넘치면 비율대로 줄이고, 최소 크기 밑으로는 줄이지 않는다 */
export function fitFontSize(widthAtMax: number, available: number, max: number, min: number): number {
  if (widthAtMax <= available) return max;
  return Math.max(min, Math.floor((max * available) / widthAtMax));
}
