import { kstStamp } from './logic';

const PX_PER_CM = 96 / 2.54;   // CSS 규격의 1cm
const TOP = 270;   // 가장 높은 점프(px): 폰과 PC가 같다
const toCm = (px: number) => Math.round(Math.min(px, TOP) / PX_PER_CM * 10) / 10;

/** 하루 기록판: 사람(브라우저의 무작위 값)마다 그날 최고 높이 하나만 남긴다 */
export class JumpBoard {
  private best = new Map<string, number>();
  constructor(readonly day: string, rows: { cid: string; cm: number }[] = []) { for (const r of rows) this.best.set(r.cid, Math.min(r.cm, toCm(TOP))); }
  get size() { return this.best.size; }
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

interface Sql { exec(q: string, ...a: unknown[]): { toArray(): unknown[] } }
const MAX_PEOPLE = 20000;   // 하루에 받는 사람 수 상한 (무료 저장 한도 보호)

/** 시바 점프 순위를 세는 Durable Object 하나. 오늘(한국 시간) 것만 두고 날이 바뀌면 지운다. 이름이나 주소는 받지 않는다 */
export class ShibaJumps {
  private board?: JumpBoard;
  constructor(private ctx: { storage: { sql: Sql } }, _env?: unknown, private now: () => Date = () => new Date()) {
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS jumps (day TEXT, cid TEXT, cm REAL, PRIMARY KEY (day, cid))');
  }
  async fetch(req: Request): Promise<Response> {
    const j = parseJump(await req.json().catch(() => null));
    if (!j) return Response.json({ error: 'bad jump' }, { status: 400 });
    const { day } = kstStamp(this.now()), sql = this.ctx.storage.sql;
    if (this.board?.day !== day) {
      sql.exec('DELETE FROM jumps WHERE day <> ?', day);
      this.board = new JumpBoard(day, sql.exec('SELECT cid, cm FROM jumps WHERE day = ?', day).toArray() as { cid: string; cm: number }[]);
    }
    if (this.board.size >= MAX_PEOPLE && !this.board.has(j.cid)) return Response.json({ error: 'full' }, { status: 429 });
    const { improved, ...r } = this.board.add(j.cid, j.cm);
    if (improved) sql.exec('INSERT OR REPLACE INTO jumps (day, cid, cm) VALUES (?, ?, ?)', day, j.cid, j.cm);
    return Response.json(r);
  }
}
