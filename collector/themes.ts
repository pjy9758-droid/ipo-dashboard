import { firstFilings, loadCorpFill, withCorpFill } from './sources/corp-fill';
/** 상장 회사의 마지막 투자설명서 '사업의 내용'에서 테마 낱말을 세어 data/themes.json 에 쌓는다 (업종 전문성 테마용) */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { RawData } from './run';
import { correctedBody, fetchDocument as fetchRaw } from './sources/dart';
import { finalDocs } from './final-docs';
import { ahead } from './sources/ahead';
import { todayKst } from '../src/lib/dates';
import { updateThemes, themesRemaining, THEMES_V, type ThemesFile } from './sources/business';
import { keepFuller, riskHeadings, riskDetails, riskSectionLines, updateRisks, risksRemaining, updateRiskText, riskTextRemaining, RISKS_V, RISK_TEXT_V, type RiskHeadings, type RisksFile, type RiskDetail, type RiskTextFile } from './sources/risks';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 테마 수집 건너뜀'); process.exit(0); }
const file = 'data/themes.json';
const records = withCorpFill(JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[], loadCorpFill())
  .filter(r => r.listingType === 'general' && (r.dates.listing ?? r.dates.registrationFiled ?? '') >= '2016');
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as RawData;
const docs = finalDocs(records, firstFilings(raw.dart, loadCorpFill()), todayKst());   // 옛 상장사는 보충 목록에서. 마지막 투자설명서(없으면 마지막 정정 신고서)를 읽는다
const prev: ThemesFile = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { v: THEMES_V, byId: {} };
// 같은 문서에서 투자위험요소 제목도 함께 뽑아 둔다 (문서를 두 번 받지 않음)
// 정정 신고서 앞의 정정표에도 '사업의 내용', '투자위험요소' 제목이 있어 떼고 읽는다
const fetchDocument = async (n: string, key: string) => { const d = await fetchRaw(n, key); return d ? correctedBody(d) : d; };
const seen = new Map<string, RiskHeadings | null>();
const seenText = new Map<string, RiskDetail | null>();
const readRisks = (n: string, d: string | null | undefined) => {
  docs.saw(n);
  const lines = d ? riskSectionLines(d) : null;
  seen.set(n, lines ? riskHeadings(lines) : null); seenText.set(n, lines ? riskDetails(lines) : null);
};
// 테마가 읽을 차례(새 상장부터)대로 네 개씩 함께 받는다
const newest = (r: IpoRecord) => r.dates.listing ?? r.dates.registrationFiled ?? '9', known = docs.stale('themes', prev.byId);
const queue = records.filter(r => r.corpCode && docs.of(r.corpCode) && !known[r.id]).sort((a, b) => newest(b).localeCompare(newest(a))).slice(0, Number(process.env.THEMES_LIMIT ?? 220)).map(r => docs.of(r.corpCode!)!);
const load = ahead([...new Set(queue)], n => fetchDocument(n, KEY));
const docAndRisks = async (n: string) => { const d = await load(n); readRisks(n, d); return d; };
// 위험 요약은 회사마다 파일 하나 (data/risk-text/<id>.json). 화면이 고른 회사 것만 받는다
const textDir = 'data/risk-text';
mkdirSync(textDir, { recursive: true });
const prevText: RiskTextFile = { v: RISK_TEXT_V, byId: Object.fromEntries(readdirSync(textDir).filter(f => f.endsWith('.json'))
  .map(f => [f.slice(0, -5), JSON.parse(readFileSync(`${textDir}/${f}`, 'utf-8'))])) };
// THEMES_COUNT=1: 남은 회사 수(테마 + 위험요소)만 출력하고 끝 (일괄 다시 읽기가 언제 멈출지 정할 때)
if (process.env.THEMES_COUNT) {
  const pr: RisksFile = existsSync('data/risks.json') ? JSON.parse(readFileSync('data/risks.json', 'utf-8')) : { v: RISKS_V, byId: {} };
  console.log(themesRemaining(records, { ...prev, byId: docs.stale('themes', prev.byId) }, docs.of) + risksRemaining(records, { ...pr, byId: docs.stale('risks', pr.byId) }, docs.of) + riskTextRemaining(records, { ...prevText, byId: docs.stale('riskText', prevText.byId) }, docs.of));   // 테마·위험요소·위험 요약 중 남은 것
  process.exit(0);
}
const out = await updateThemes(records, { ...prev, byId: docs.stale('themes', prev.byId) }, docs.of, docAndRisks, Number(process.env.THEMES_LIMIT ?? 220));
const byId = Object.fromEntries(Object.entries(docs.settle('themes', prev.byId, out.byId)).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: out.v, byId }) + '\n');
const n = Object.keys(byId).length, before = prev.v === out.v ? Object.keys(prev.byId).length : 0;
console.log(`테마: ${n}곳 (새로 ${n - before}곳, 사업 내용 없음 ${Object.values(byId).filter(x => 'none' in x).length}곳)`);

const riskFile = 'data/risks.json';
const prevRisks: RisksFile = existsSync(riskFile) ? JSON.parse(readFileSync(riskFile, 'utf-8')) : { v: RISKS_V, byId: {} };
const risks = await updateRisks(records, { ...prevRisks, byId: docs.stale('risks', prevRisks.byId) }, docs.of,
  async n => { const d = await fetchDocument(n, KEY); readRisks(n, d); return seen.get(n) ?? null; }, Number(process.env.RISKS_LIMIT ?? 30), seen);
const full = keepFuller(prevRisks.byId, docs.settle('risks', prevRisks.byId, risks.byId));
risks.byId = full.byId;
if (full.kept.length) console.log(`위험요소가 크게 줄어 앞서 읽은 값을 지킨 곳: ${full.kept.join(', ')}`);
writeFileSync(riskFile, JSON.stringify({ v: risks.v, byId: Object.fromEntries(Object.entries(risks.byId).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
console.log(`위험요소: ${Object.keys(risks.byId).length}곳 (없음 ${Object.values(risks.byId).filter(x => 'none' in x).length}곳)`);

const text = await updateRiskText(records, { ...prevText, byId: docs.stale('riskText', prevText.byId) }, docs.of,
  async n => { if (!seenText.has(n)) readRisks(n, await fetchDocument(n, KEY)); return seenText.get(n) ?? null; }, Number(process.env.RISKS_LIMIT ?? 30), seenText);
text.byId = docs.settle('riskText', prevText.byId, text.byId);
for (const id of full.kept) if (prevText.byId[id]) text.byId[id] = prevText.byId[id];
for (const [id, e] of Object.entries(text.byId)) if (prevText.byId[id] !== e) writeFileSync(`${textDir}/${id}.json`, JSON.stringify(e) + '\n');
console.log(`위험 요약: ${Object.keys(text.byId).length}곳 (없음 ${Object.values(text.byId).filter(x => 'none' in x).length}곳)`);

