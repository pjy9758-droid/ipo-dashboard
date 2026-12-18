/** 배포 직전: 관리자 페이지 데이터(수집 현황·수집 이력·방문자)를 ADMIN_PASSWORD로 잠가 public/admin.enc.json 에 쓴다.
 *  저장소에는 올리지 않는다 (배포 산출물에만 들어감). 비밀번호가 없으면 아무것도 쓰지 않는다. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { loadRecords, loadThemes, loadIndustry, loadDisclosureIndex } from '../src/lib/data';
import { todayKst } from '../src/lib/dates';
import { adminStats } from '../src/lib/admin-stats';
import { encryptJson } from '../src/lib/admin-crypto';
import { parseVisitors, visitorsQuery } from './sources/visitors';
import { addDays } from '../src/lib/dates';

const PW = process.env.ADMIN_PASSWORD;
if (!PW) { console.log('admin: ADMIN_PASSWORD 없음 — 관리자 데이터 건너뜀'); process.exit(0); }

const today = todayKst();
const stats = adminStats(loadRecords(), { themes: loadThemes(), industry: loadIndustry(), disclosures: loadDisclosureIndex() }, today);

// 수집 이력: 워크플로가 gh run list 결과를 RUNS_FILE 로 넘긴다
type GhRun = { createdAt: string; updatedAt: string; event: string; status: string; conclusion: string };
let runs: { createdAt: string; event: string; status: string; conclusion: string; minutes?: number }[] = [];
const rf = process.env.RUNS_FILE;
if (rf && existsSync(rf)) {
  try {
    runs = (JSON.parse(readFileSync(rf, 'utf-8')) as GhRun[]).filter(r => r.event !== 'push').slice(0, 15).map(r => ({
      createdAt: r.createdAt, event: r.event, status: r.status, conclusion: r.conclusion,
      ...(r.status === 'completed' ? { minutes: Math.round((Date.parse(r.updatedAt) - Date.parse(r.createdAt)) / 60000) } : {}),
    }));
  } catch (e) { console.error(`admin: runs skipped: ${(e as Error).message}`); }
}

// 방문자: Cloudflare 웹 애널리틱스 (토큰·계정이 없으면 건너뜀)
let visitors: unknown;
const { CF_API_TOKEN: token, CF_ACCOUNT_ID: account } = process.env;
const host = process.env.SITE_HOST || 'ipoipoipo.com';
if (token && account) {
  try {
    const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: visitorsQuery(account, host, addDays(today, -29), today) }),
    });
    visitors = parseVisitors(await res.json());
  } catch (e) { visitors = { error: (e as Error).message.slice(0, 200) }; console.error(`admin: visitors failed: ${(e as Error).message}`); }
}

const pack = await encryptJson({ builtAt: new Date().toISOString(), stats, runs, ...(visitors ? { visitors } : {}) }, PW);
writeFileSync('public/admin.enc.json', JSON.stringify(pack));
console.log(`admin: locked (${stats.listed} listed, ${runs.length} runs, visitors ${visitors ? ('error' in (visitors as object) ? 'error' : 'ok') : 'off'})`);
