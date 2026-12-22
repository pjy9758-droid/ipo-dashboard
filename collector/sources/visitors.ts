/** Cloudflare Web Analytics (GraphQL) 응답을 일별 방문·많이 본 페이지·기기로 정리 */
export interface Visitors { daily: { date: string; views: number; visits: number; /** 한 건씩 센 값 (없으면 Cloudflare 추정치) */ exact?: true }[]; pages: { path: string; views: number }[]; devices: { type: string; views: number }[]; /** 페이지·기기를 한 건씩 센 첫날 (없으면 추정치) */ since?: string }

type G = { count: number; sum?: { visits?: number }; dimensions: Record<string, string> };

export function parseVisitors(body: { data?: unknown; errors?: { message: string }[] | null }): Visitors {
  if (body.errors?.length) throw new Error(body.errors.map(e => e.message).join('; '));
  const acc = (body.data as { viewer?: { accounts?: { daily?: G[]; pages?: G[]; devices?: G[] }[] } } | null)?.viewer?.accounts?.[0];
  if (!acc) throw new Error('no account data');
  return {
    daily: (acc.daily ?? []).map(g => ({ date: g.dimensions.date, views: g.count, visits: g.sum?.visits ?? 0 })).sort((a, b) => a.date.localeCompare(b.date)),
    pages: (acc.pages ?? []).map(g => ({ path: g.dimensions.requestPath, views: g.count })).sort((a, b) => b.views - a.views),
    devices: (acc.devices ?? []).map(g => ({ type: g.dimensions.deviceType, views: g.count })).sort((a, b) => b.views - a.views),
  };
}

/** 최근 30일 조회 (호스트로 거른다) */
export function visitorsQuery(account: string, host: string, from: string, to: string): string {
  const f = `{ date_geq: "${from}", date_leq: "${to}", requestHost: "${host}" }`;
  return `{ viewer { accounts(filter: { accountTag: "${account}" }) {
    daily: rumPageloadEventsAdaptiveGroups(limit: 100, filter: ${f}, orderBy: [date_ASC]) { count sum { visits } dimensions { date } }
    pages: rumPageloadEventsAdaptiveGroups(limit: 20, filter: ${f}, orderBy: [count_DESC]) { count dimensions { requestPath } }
    devices: rumPageloadEventsAdaptiveGroups(limit: 10, filter: ${f}, orderBy: [count_DESC]) { count dimensions { deviceType } }
  } } }`;
}

type Day = Visitors['daily'][number];
/** 날마다 쌓은 기록에 새로 받은 날짜를 덮어쓴다 (Cloudflare는 최근 기간만 주므로 하루씩 모아 둔다) */
export function mergeDaily(old: Day[], fresh: Day[]): Day[] {
  const m = new Map(old.map(d => [d.date, d]));
  for (const d of fresh) if (d.exact || !m.get(d.date)?.exact) m.set(d.date, d);   // 정확히 센 날은 추정치로 덮지 않는다
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** 우리 서버가 한 건씩 센 날들. 세기 시작한 첫날은 하루가 다 차지 않아 추정치를 그대로 둔다 */
export const exactDays = (rows: { date: string; views: number; visits: number }[]): Day[] =>
  [...rows].sort((a, b) => a.date.localeCompare(b.date)).slice(1).map(d => ({ ...d, exact: true as const }));

export interface Counted { daily: { date: string; views: number; visits: number }[]; pages: { date: string; name: string; views: number }[]; devices: { date: string; name: string; views: number }[] }
/** 페이지·기기도 온전히 센 날이 생기면 그 값으로 바꾼다 (최근 30일, from부터) */
export function withCounted(v: Visitors, c: Counted, from: string): Visitors {
  const first = exactDays(c.daily)[0]?.date;
  if (!first) return v;
  const since = first > from ? first : from;
  const sum = (rows: Counted['pages']) => { const m = new Map<string, number>(); for (const r of rows) if (r.date >= since) m.set(r.name, (m.get(r.name) ?? 0) + r.views); return [...m].sort((a, b) => b[1] - a[1]); };
  return { ...v, since, pages: sum(c.pages).map(([path, views]) => ({ path, views })), devices: sum(c.devices).map(([type, views]) => ({ type, views })) };
}

/** 바닥글 숫자: 그날 방문과 쌓인 날 전체 방문 */
export function visitCounts(daily: Visitors['daily'], today: string): { today: number; total: number } {
  return { today: daily.find(d => d.date === today)?.visits ?? 0, total: daily.reduce((n, d) => n + d.visits, 0) };
}
