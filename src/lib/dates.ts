const KST = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** 한국시간 기준 오늘 날짜 (YYYY-MM-DD). */
export function todayKst(now: Date = new Date()): string {
  return KST.format(now);
}

/** ISO 시각 → 한국시간 날짜 (YYYY-MM-DD). */
export function toKstDate(iso: string): string {
  return KST.format(new Date(iso));
}

/** 두 날짜(YYYY-MM-DD) 사이의 달력 일수 (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
}

/** '2026.12.14', '20261214', '2026/12/14', '2026. 1. 5' 등 → '2026-12-14'. */
export function normalizeDate(raw: string): string {
  const s = raw.trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (!m) m = /^(\d{4})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\.?$/.exec(s);
  if (!m) throw new Error(`Unparseable date: "${raw}"`);
  const [, y, mo, d] = m;
  return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

/** YYYY-MM-DD 에 n일을 더한다 (달력 날짜 계산, 시간대 무관) */
export function addDays(d: string, n: number): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** YYYY-MM-DD 에 n개월을 더한다. 그 달에 같은 날이 없으면 말일 (8/31 + 6개월 → 2/28) */
export function addMonths(d: string, n: number): string {
  const [y, m, day] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return t.toISOString().slice(0, 10);
}

/** 연도 하나로 여는 화면(순위, 시장 숫자 등)의 처음 연도: 3월까지는 올해 자료가 거의 없어 작년으로 연다 */
export const openYear = (today: string): number => Number(today.slice(0, 4)) - (today.slice(5, 7) <= '03' ? 1 : 0);

/** 그 주의 월요일 (월~일). 메인의 일요일만 새 주로 본다 (headline.ts의 isSunday) */
export function weekStartOf(d: string): string {
  const dow = new Date(`${d}T00:00:00Z`).getUTCDay();   // 0=일
  return addDays(d, -((dow + 6) % 7));
}
