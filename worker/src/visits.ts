import { kstStamp } from './logic';

interface Sql { exec(q: string, ...a: unknown[]): { toArray(): unknown[] } }
const MAX_PATHS = 200;   // 하루에 따로 세는 페이지와 경로 수 상한 (장난으로 저장소가 불어나지 않게)

/** 사이트를 확인하느라 자동 브라우저로 연 것 (확인 기록에서 하나씩 센 값). 날짜마다 한 번만 뺀다 */
const OWN: { day: string; visits: number; views: number; hits: [string, string, number][] }[] = [
  { day: '2026-12-22', visits: 5, views: 6, hits: [['page', '/', 3], ['page', '/brokers/', 2], ['page', '/stats/', 1], ['device', 'desktop', 6]] },
  { day: '2026-12-23', visits: 44, views: 118, hits: [['page', '/company/', 76], ['page', '/', 22], ['page', '/league/', 17], ['page', '/listings/', 2], ['page', '/deals/', 1], ['device', 'desktop', 118], ['from', '직접 또는 알 수 없음', 44]] },
];

/** 방문 계수기 (Durable Object 하나): 날짜(한국 시간)별 조회·방문, 페이지별·기기별 조회 수, 들어온 경로별 횟수만 더한다. 누가 왔는지는 받지도 남기지도 않는다 */
export class VisitCounter {
  constructor(private ctx: { storage: { sql: Sql } }, _env?: unknown, private now: () => Date = () => new Date()) {
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS visits (date TEXT PRIMARY KEY, views INTEGER, visits INTEGER)');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS hits (date TEXT, kind TEXT, name TEXT, n INTEGER, PRIMARY KEY (date, kind, name))');
    // 위 숫자를 뺐다는 표시가 없는 날만 뺀다
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS fixes (id TEXT PRIMARY KEY)');
    for (const { day, visits, views, hits } of OWN) {
      if (ctx.storage.sql.exec('SELECT id FROM fixes WHERE id = ?', `own-${day}`).toArray().length) continue;
      ctx.storage.sql.exec('INSERT INTO fixes (id) VALUES (?)', `own-${day}`);
      ctx.storage.sql.exec('UPDATE visits SET visits = MAX(0, visits - ?), views = MAX(0, views - ?) WHERE date = ?', visits, views, day);
      for (const [kind, name, n] of hits) ctx.storage.sql.exec('UPDATE hits SET n = MAX(0, n - ?) WHERE date = ? AND kind = ? AND name = ?', n, day, kind, name);
      ctx.storage.sql.exec('DELETE FROM hits WHERE date = ? AND n = 0', day);
    }
  }
  async fetch(req: Request): Promise<Response> {
    const sql = this.ctx.storage.sql;
    const list = (kind: string) => sql.exec('SELECT date, name, n AS views FROM hits WHERE kind = ? ORDER BY date, n DESC, name', kind).toArray();
    if (new URL(req.url).pathname === '/count') {
      const [r] = sql.exec('SELECT COALESCE(SUM(visits), 0) AS total, COALESCE(SUM(CASE WHEN date = ? THEN visits END), 0) AS today FROM visits', kstStamp(this.now()).day).toArray() as { today: number; total: number }[];
      return Response.json({ today: r.today, total: r.total });
    }
    if (req.method !== 'POST') return Response.json({ daily: sql.exec('SELECT date, views, visits FROM visits ORDER BY date').toArray(), pages: list('page'), devices: list('device'), from: list('from'), installs: list('install') });
    const b = (await req.json().catch(() => null) ?? {}) as { first?: unknown; path?: unknown; device?: unknown; from?: unknown; install?: unknown };
    const { day } = kstStamp(this.now());
    // 홈 화면에 추가한 기기: 조회와 따로, 휴대폰 종류만 더한다
    if (b.install !== undefined) {
      if (b.install === 'android' || b.install === 'ios' || b.install === 'desktop') sql.exec('INSERT INTO hits (date, kind, name, n) VALUES (?, ?, ?, 1) ON CONFLICT(date, kind, name) DO UPDATE SET n = n + 1', day, 'install', b.install);
      return Response.json({ ok: true });
    }
    sql.exec('INSERT INTO visits (date, views, visits) VALUES (?, 1, ?) ON CONFLICT(date) DO UPDATE SET views = views + 1, visits = visits + excluded.visits', day, b.first === true ? 1 : 0);
    const add = (kind: string, name: string) => sql.exec('INSERT INTO hits (date, kind, name, n) VALUES (?, ?, ?, 1) ON CONFLICT(date, kind, name) DO UPDATE SET n = n + 1', day, kind, name);
    const capped = (kind: string, name: string) => {
      const [row] = sql.exec('SELECT COUNT(*) AS n, COALESCE(SUM(name = ?), 0) AS has FROM hits WHERE date = ? AND kind = ?', name, day, kind).toArray() as { n: number; has: number }[];
      if (row.has || row.n < MAX_PATHS) add(kind, name);
    };
    if (typeof b.path === 'string' && /^\/[a-z0-9/-]{0,60}$/.test(b.path)) capped('page', b.path);
    if (typeof b.from === 'string' && /^[가-힣a-zA-Z0-9 :._()-]{1,40}$/.test(b.from)) capped('from', b.from);
    if (b.device === 'desktop' || b.device === 'mobile') add('device', b.device);
    return Response.json({ ok: true });
  }
}
