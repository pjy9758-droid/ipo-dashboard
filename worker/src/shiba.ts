import { kstStamp } from './logic';

const PX_PER_CM = 96 / 2.54;   // CSS 규격의 1cm
const TOP = 270;   // 가장 높은 점프(px): 폰과 PC가 같다
const toCm = (px: number) => Math.round(Math.min(px, TOP) / PX_PER_CM * 10) / 10;

/** 하루 기록판: 사람(브라우저의 무작위 값)마다 그날 최고 높이 하나만 남긴다 */
export class JumpBoard {
  private best = new Map<string, number>();
  constructor(readonly day: string, rows: { cid: string; cm: number }[] = [], cap = toCm(TOP)) { for (const r of rows) this.best.set(r.cid, Math.min(r.cm, cap)); }
  get size() { return this.best.size; }
  get top() { let t = 0; for (const v of this.best.values()) if (v > t) t = v; return t; }
  has(cid: string) { return this.best.has(cid); }
  add(cid: string, cm: number) {
    const was = this.best.get(cid), improved = was === undefined || cm > was;
    if (improved) this.best.set(cid, cm);
    const best = this.best.get(cid)!;
    let higher = 0; for (const v of this.best.values()) if (v > best) higher++;
    return { rank: higher + 1, total: this.best.size, best, improved };
  }
}

/** 화면에서 실제로 뛴 픽셀을 cm로 */
export function parseJump(b: unknown): { cid: string; cm: number } | null {
  const x = (b ?? {}) as { cid?: unknown; px?: unknown };
  if (typeof x.cid !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(x.cid) || typeof x.px !== 'number' || !(x.px >= 30 && x.px <= 600)) return null;
  return { cid: x.cid, cm: toCm(x.px) };
}

/** 장애물 넘기 점수. 1초에 10점, 승인 도장은 처음에 약 1초에 하나까지, 오래 버틸수록 더 자주 나온다. 그보다 많은 점수는 받지 않는다 */
export function parseRun(b: unknown): { cid: string; score: number } | null {
  const x = (b ?? {}) as { cid?: unknown; score?: unknown; ms?: unknown };
  if (typeof x.cid !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(x.cid) || !Number.isInteger(x.score) || typeof x.ms !== 'number' || !(x.ms > 0 && x.ms < 3_600_000)) return null;
  const score = x.score as number;
  const t = x.ms / 1000;
  return score >= 0 && score <= 25 * t + 0.24 * t * t + 20 ? { cid: x.cid, score } : null;
}

interface Sql { exec(q: string, ...a: unknown[]): { toArray(): unknown[] } }
const MAX_PEOPLE = 20000;   // 하루에 받는 사람 수 상한 (무료 저장 한도 보호)

/** 시바 놀이 순위를 세는 Durable Object. 높이뛰기와 장애물 넘기(/run)는 이름이 다른 별개의 객체라 기록이 섞이지 않는다. 오늘(한국 시간) 것만 두고 날이 바뀌면 지운다. 이름이나 주소는 받지 않는다 */
export class ShibaJumps {
  private board?: JumpBoard;
  constructor(private ctx: { storage: { sql: Sql } }, _env?: unknown, private now: () => Date = () => new Date()) {
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS jumps (day TEXT, cid TEXT, cm REAL, PRIMARY KEY (day, cid))');
  }
  async fetch(req: Request): Promise<Response> {
    const run = new URL(req.url).pathname === '/run', asking = run && req.method === 'GET';
    const body = asking ? null : await req.json().catch(() => null), got = run ? parseRun(body) : parseJump(body);
    if (!got && !asking) return Response.json({ error: 'bad jump' }, { status: 400 });
    const { day } = kstStamp(this.now()), sql = this.ctx.storage.sql;
    if (this.board?.day !== day) {
      sql.exec('DELETE FROM jumps WHERE day <> ?', day);
      this.board = new JumpBoard(day, sql.exec('SELECT cid, cm FROM jumps WHERE day = ?', day).toArray() as { cid: string; cm: number }[], run ? Infinity : undefined);
    }
    const board = this.board;
    if (!got) return Response.json({ top: board.top, total: board.size });
    const value = 'cm' in got ? got.cm : got.score;
    if (board.size >= MAX_PEOPLE && !board.has(got.cid)) return Response.json({ error: 'full' }, { status: 429 });
    const { improved, ...r } = board.add(got.cid, value);
    if (improved) sql.exec('INSERT OR REPLACE INTO jumps (day, cid, cm) VALUES (?, ?, ?)', day, got.cid, value);
    return Response.json(run ? { ...r, top: board.top } : r);
  }
}
