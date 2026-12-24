/** 저희 서버가 한 건씩 센 방문 (관리자 키로만 받는 날짜별 자료) */
type Row = { date: string; name: string; views: number };
export interface CountedVisits { daily: { date: string; views: number; visits: number }[]; pages: Row[]; devices: Row[]; from?: Row[]; installs?: Row[] }

const INSTALL_NAMES = [['android', '안드로이드'], ['ios', '아이폰'], ['desktop', 'PC']] as const;

/** 최근 30일 페이지·기기 합계를 붙여 화면에 낼 모양으로. 센 날이 없으면 undefined */
export function countedVisitors(c: CountedVisits, today = c.daily?.at(-1)?.date) {
  if (!c.daily?.length) return undefined;
  const from = c.daily.at(-30)?.date ?? c.daily[0].date;
  const sum = (rows: Row[]) => { const m = new Map<string, number>(); for (const r of rows) if (r.date >= from) m.set(r.name, (m.get(r.name) ?? 0) + r.views); return [...m].sort((a, b) => b[1] - a[1]); };
  const added = c.installs ?? [], count = (rows: Row[]) => rows.reduce((n, r) => n + r.views, 0);
  return {
    installs: { total: count(added), today: count(added.filter(r => r.date === today)), by: INSTALL_NAMES.map(([k, label]) => ({ label, n: count(added.filter(r => r.name === k)) })).filter(x => x.n) },   // 처음부터 모두
    daily: c.daily.map(d => ({ ...d, exact: true as const })), since: from, pages: sum(c.pages).map(([path, views]) => ({ path, views })), devices: sum(c.devices).map(([type, views]) => ({ type, views })),
    from: sum(c.from ?? []).map(([name, views]) => ({ name, views, today: (c.from ?? []).find(r => r.name === name && r.date === today)?.views ?? 0 })) };
}
