/** 상장한 회사의 최근 사업보고서 실적과 발행주식수를 data/now-fin.json 에 쌓는다 (현재가 기준 PSR·PER·EV/EBITDA 계산용).
 *  해마다 한 번 새 사업보고서가 나오면 다시 읽는다. DART 무료 API, Claude 비용 없음 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { NowFin } from '../src/lib/now-multiples';
import { fetchText } from './http';
import { parseAccounts, parseShares, expectedYear } from './sources/now-fin';
import { todayKst } from '../src/lib/dates';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 현재가 배수 자료 건너뜀'); process.exit(0); }
const LIMIT = Number(process.env.NOWFIN_LIMIT ?? 800);
const file = 'data/now-fin.json';
const today = todayKst();
const want = expectedYear(today);
const records = JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[];
const prev: { byId: Record<string, NowFin & { none?: true; tried?: string }> } = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { byId: {} };
const api = async (path: string, q: string) => JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/${path}.json?crtfc_key=${KEY}&${q}`, { minIntervalMs: 250 })) as { status: string; list?: unknown[] };

const targets = records.filter(r => r.corpCode && r.dates.listing && r.dates.listing <= today && r.prices.latest != null
  && (r.listingType === 'general' || r.listingType === 'spac_merger'))
  .filter(r => { const p = prev.byId[r.id]; return !p || (p.year < want && p.tried !== today.slice(0, 7)); })
  .slice(0, LIMIT);
let ok = 0;
for (const r of targets) {
  try {
    let got: NowFin | undefined;
    for (const year of [want, want - 1]) {
      for (const fs of ['CFS', 'OFS']) {
        const j = await api('fnlttSinglAcntAll', `corp_code=${r.corpCode}&bsns_year=${year}&reprt_code=11011&fs_div=${fs}`);
        if (j.status === '000' && j.list?.length) { got = { year, ...parseAccounts(j.list as never) }; break; }
      }
      if (got) {
        const s = await api('stockTotqySttus', `corp_code=${r.corpCode}&bsns_year=${year}&reprt_code=11011`);
        const shares = s.status === '000' ? parseShares((s.list ?? []) as never) : undefined;
        if (shares) got.shares = shares;
        break;
      }
    }
    // 아직 새 사업보고서가 없으면 이달은 다시 묻지 않는다 (지난 값은 그대로)
    prev.byId[r.id] = got ?? { ...(prev.byId[r.id] ?? { year: 0, none: true }), tried: today.slice(0, 7) };
    if (got) ok++;
  } catch (e) { console.error(`now-fin skipped (${r.name}): ${(e as Error).message}`); }
}
const byId = Object.fromEntries(Object.entries(prev.byId).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ at: today, byId }) + '\n');
console.log(`현재가 배수 자료: 읽음 ${ok}/${targets.length}, 전체 ${Object.keys(byId).length}곳`);
