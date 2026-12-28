import { takeQuota, giveBack, kstStamp, withoutText, addCost, recordQuestion, recordRefusal, monthStats, type Kv, type RefusalKind } from './logic';

interface Sql { exec(q: string, ...a: unknown[]): { toArray(): unknown[] } }
type Quota = Awaited<ReturnType<typeof takeQuota>>;
type Op = { op: 'take'; ip: string; cid?: string } | { op: 'cost'; usd: number } | { op: 'done'; hold: string }
  | { op: 'refuse'; ip: string; kind: RefusalKind; cid?: string } | { op: 'back'; ip: string; cid?: string } | { op: 'stats' };

/** AI 질문 계수기 (Durable Object 하나): 질문 수, 비용, 거절을 한 번에 하나씩 처리한다.
 *  KV는 읽고 쓰는 사이에 다른 요청이 끼어들어, 한꺼번에 물으면 한도를 넘길 수 있었다 */
export class ChatMeter {
  private last: Promise<unknown> = Promise.resolve();
  constructor(private ctx: { storage: { sql: Sql } }, private env: { CHAT_KV: Kv }) {
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT, exp INTEGER)');
  }
  private kv: Kv = {
    // 옮기기 전에 KV에 세어 둔 이달 값은 이어받는다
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
  /** 예전에 저장한 질문 앞부분을 한 번 지운다 (계수기와 옮기기 전 KV 모두) */
  private async dropTexts(now: Date) {
    if (await this.kv.get('no-texts')) return;
    const m = kstStamp(now).month, before = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 2, 1)).toISOString().slice(0, 7);
    for (const k of [`refusals:${m}`, `refusals:${before}`]) {
      const own = await this.kv.get(k), old = await this.env.CHAT_KV.get(k);
      if (own) await this.kv.put(k, withoutText(own), { expirationTtl: 62 * 86400 });
      if (old) await this.env.CHAT_KV.put(k, withoutText(old), { expirationTtl: 62 * 86400 });
    }
    await this.kv.put('no-texts', '1');
  }
  private async run(b: Op, now: Date): Promise<unknown> {
    this.ctx.storage.sql.exec('DELETE FROM kv WHERE exp < ?', Date.now());
    await this.dropTexts(now);
    switch (b.op) {
      case 'take': return takeQuota(this.kv, b.ip, now, undefined, b.cid);
      case 'cost': return addCost(this.kv, now, b.usd);
      case 'done': return recordQuestion(this.kv, now, 0, b.hold);
      case 'refuse': return recordRefusal(this.kv, b.ip, now, b.kind, b.cid);
      case 'back': return giveBack(this.kv, b.ip, now, b.cid);
      case 'stats': return monthStats(this.kv, now);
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
    refuse: (ip: string, kind: RefusalKind, cid?: string) => call<null>({ op: 'refuse', ip, kind, cid }),
    back: (ip: string, cid?: string) => call<null>({ op: 'back', ip, cid }),
    stats: () => call<Awaited<ReturnType<typeof monthStats>>>({ op: 'stats' }),
  };
}
