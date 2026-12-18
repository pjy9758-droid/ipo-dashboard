/** Cloudflare Web Analytics (GraphQL) 응답을 일별 방문·많이 본 페이지·기기로 정리 */
export interface Visitors { daily: { date: string; views: number; visits: number }[]; pages: { path: string; views: number }[]; devices: { type: string; views: number }[] }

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
