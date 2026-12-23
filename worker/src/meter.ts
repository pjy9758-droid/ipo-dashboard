import { addReport, listReports, markReportsRead, unreadReports, takeQuota, addCost, recordQuestion, recordRefusal, monthStats, type Kv, type RefusalKind } from './logic';

interface Sql { exec(q: string, ...a: unknown[]): { toArray(): unknown[] } }
type Quota = Awaited<ReturnType<typeof takeQuota>>;
type Op = { op: 'take'; ip: string; cid?: string } | { op: 'cost'; usd: number } | { op: 'done'; hold: string }
  | { op: 'refuse'; ip: string; kind: RefusalKind; q: string; cid?: string } | { op: 'stats' }
  | { op: 'report'; input: Parameters<typeof addReport>[1]; ip: string } | { op: 'reports' } | { op: 'unread' } | { op: 'read' };

/** AI 질문과 오류 제보 계수기 (Durable Object 하나): 질문 수, 비용, 거절, 제보를 한 번에 하나씩 처리한다.
 *  KV는 읽고 쓰는 사이에 다른 요청이 끼어들어, 한꺼번에 오면 한도를 넘기거나 제보가 사라질 수 있었다 */
export class ChatMeter {
  private last: Promise<unknown> = Promise.resolve();
  constructor(private ctx: { storage: { sql: Sql } }, private env: { CHAT_KV: Kv }) {
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, exp INTEGER)');
  }
  private kv: Kv = {
    // 옮기기 전에 KV에 세어 둔 이달 값과 받은 제보는 이어받는다
    get: async k => {
      const [r] = this.ctx.storage.sql.exec('SELECT v FROM kv WHERE k = ?', k).toArray() as { v: string }[];
      return r ? r.v : this.env.CHAT_KV.get(k);
    },
    put: async (k, v, o) => { this.ctx.storage.sql.exec('INSERT OR REPLACE INTO kv (k, v, exp) VALUES (?, ?, ?)', k, v, o?.expirationTtl ? Date.now() + o.expirationTtl * 1000 : null); },
  };
  async fetch(req: Request): Promise<Response> {
    const { at, ...b } = await req.json() as Op & { at: number };
    const run = this.last.then(() => this.run(b as Op, new Date(at)));
    this.last = run.catch(() => undefined);
    return Response.json(await run ?? null);
  }
  private async run(b: Op, now: Date): Promise<unknown> {
    this.ctx.storage.sql.exec('DELETE FROM kv WHERE exp < ?', Date.now());
    switch (b.op) {
      case 'take': return takeQuota(this.kv, b.ip, now, undefined, b.cid);
      case 'cost': return addCost(this.kv, now, b.usd);
      case 'done': return recordQuestion(this.kv, now, 0, b.hold);
      case 'refuse': return recordRefusal(this.kv, b.ip, now, b.kind, b.q, b.cid);
      case 'stats': return monthStats(this.kv, now);
      case 'report': return addReport(this.kv, b.input, b.ip, now);
      case 'reports': return listReports(this.kv);
      case 'unread': return unreadReports(this.kv);
      case 'read': return markReportsRead(this.kv);
    }
  }
}

export interface MeterNs { idFromName(n: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } }
/** Worker에서 계수기를 부른다. now는 질문을 받은 때 (달이 바뀌는 순간에도 같은 달에 적는다) */
export function meterOf(ns: MeterNs, now: Date) {
  const call = async <T>(b: Op): Promise<T> => {
    const r = await ns.get(ns.idFromName('chat')).fetch(new Request('https://meter/', { method: 'POST', body: JSON.stringify({ ...b, at: now.getTime() }) }));
    if (!r.ok) throw new Error(`meter ${r.status}`);
    return await r.json() as T;
  };
  return {
    take: (ip: string, cid?: string) => call<Quota>({ op: 'take', ip, cid }),
    cost: (usd: number) => call<null>({ op: 'cost', usd }),
    done: (hold: string) => call<null>({ op: 'done', hold }),
    refuse: (ip: string, kind: RefusalKind, q: string, cid?: string) => call<null>({ op: 'refuse', ip, kind, q, cid }),
    stats: () => call<Awaited<ReturnType<typeof monthStats>>>({ op: 'stats' }),
    report: (input: Parameters<typeof addReport>[1], ip: string) => call<Awaited<ReturnType<typeof addReport>>>({ op: 'report', input, ip }),
    reports: () => call<Awaited<ReturnType<typeof listReports>>>({ op: 'reports' }),
    unread: () => call<number>({ op: 'unread' }),
    read: () => call<null>({ op: 'read' }),
  };
}
