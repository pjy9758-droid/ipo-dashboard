import { kstStamp } from './logic';

interface Sql { exec(q: string, ...a: unknown[]): { toArray(): unknown[] } }
const MAX_PATHS = 200;   // 하루에 따로 세는 페이지 수 상한 (장난으로 저장소가 불어나지 않게)

/** 방문 계수기 (Durable Object 하나): 날짜(한국 시간)별 조회·방문, 페이지별·기기별 조회 수만 더한다. 누가 왔는지는 받지도 남기지도 않는다 */
export class VisitCounter {
  constructor(private ctx: { storage: { sql: Sql } }, _env?: unknown, private now: () => Date = () => new Date()) {
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS visits (date TEXT PRIMARY KEY, views INTEGER, visits INTEGER)');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS hits (date TEXT, kind TEXT, name TEXT, n INTEGER, PRIMARY KEY (date, kind, name))');
  }
  async fetch(req: Request): Promise<Response> {
    const sql = this.ctx.storage.sql;
    const list = (kind: string) => sql.exec('SELECT date, name, n AS views FROM hits WHERE kind = ? ORDER BY date, n DESC, name', kind).toArray();
    if (new URL(req.url).pathname === '/count') {
      const [r] = sql.exec('SELECT COALESCE(SUM(visits), 0) AS total, COALESCE(SUM(CASE WHEN date = ? THEN visits END), 0) AS today FROM visits', kstStamp(this.now()).day).toArray() as { today: number; total: number }[];
      return Response.json({ today: r.today, total: r.total });
    }
    if (req.method !== 'POST') return Response.json({ daily: sql.exec('SELECT date, views, visits FROM visits ORDER BY date').toArray(), pages: list('page'), devices: list('device') });
    const b = (await req.json().catch(() => null) ?? {}) as { first?: unknown; path?: unknown; device?: unknown };
    const { day } = kstStamp(this.now());
    sql.exec('INSERT INTO visits (date, views, visits) VALUES (?, 1, ?) ON CONFLICT(date) DO UPDATE SET views = views + 1, visits = visits + excluded.visits', day, b.first === true ? 1 : 0);
    const add = (kind: string, name: string) => sql.exec('INSERT INTO hits (date, kind, name, n) VALUES (?, ?, ?, 1) ON CONFLICT(date, kind, name) DO UPDATE SET n = n + 1', day, kind, name);
    if (typeof b.path === 'string' && /^\/[a-z0-9/-]{0,60}$/.test(b.path)) {
      const [row] = sql.exec("SELECT COUNT(*) AS n, COALESCE(SUM(name = ?), 0) AS has FROM hits WHERE date = ? AND kind = 'page'", b.path, day).toArray() as { n: number; has: number }[];
      if (row.has || row.n < MAX_PATHS) add('page', b.path);
    }
    if (b.device === 'desktop' || b.device === 'mobile') add('device', b.device);
    return Response.json({ ok: true });
  }
}
