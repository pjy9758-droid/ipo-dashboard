import { firstFilings, loadCorpFill, withCorpFill } from './sources/corp-fill';
/** 상장 회사의 첫 증권신고서 '사업의 내용'에서 테마 낱말을 세어 data/themes.json 에 쌓는다 (업종 전문성 테마용) */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { RawData } from './run';
import { fetchDocument } from './sources/dart';
import { updateThemes, themesRemaining, THEMES_V, type ThemesFile } from './sources/business';
import { riskHeadings, riskDetails, riskSectionLines, updateRisks, risksRemaining, updateRiskText, riskTextRemaining, RISKS_V, RISK_TEXT_V, type RiskHeadings, type RisksFile, type RiskDetail, type RiskTextFile } from './sources/risks';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 테마 수집 건너뜀'); process.exit(0); }
const file = 'data/themes.json';
const records = withCorpFill(JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[], loadCorpFill())
  .filter(r => r.listingType === 'general' && (r.dates.listing ?? r.dates.registrationFiled ?? '') >= '2016');
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as RawData;
const first = firstFilings(raw.dart, loadCorpFill());   // 옛 상장사는 보충 목록에서
const prev: ThemesFile = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { v: THEMES_V, byId: {} };
// 같은 문서에서 투자위험요소 제목도 함께 뽑아 둔다 (문서를 두 번 받지 않음)
const seen = new Map<string, RiskHeadings | null>();
const seenText = new Map<string, RiskDetail | null>();
const readRisks = (n: string, d: string | null | undefined) => {
  const lines = d ? riskSectionLines(d) : null;
  seen.set(n, lines ? riskHeadings(lines) : null); seenText.set(n, lines ? riskDetails(lines) : null);
};
const docAndRisks = async (n: string) => { const d = await fetchDocument(n, KEY); readRisks(n, d); return d; };
// 위험 요약은 회사마다 파일 하나 (data/risk-text/<id>.json). 화면이 고른 회사 것만 받는다
const textDir = 'data/risk-text';
mkdirSync(textDir, { recursive: true });
const prevText: RiskTextFile = { v: RISK_TEXT_V, byId: Object.fromEntries(readdirSync(textDir).filter(f => f.endsWith('.json'))
  .map(f => [f.slice(0, -5), JSON.parse(readFileSync(`${textDir}/${f}`, 'utf-8'))])) };
// THEMES_COUNT=1: 남은 회사 수(테마 + 위험요소)만 출력하고 끝 (일괄 다시 읽기가 언제 멈출지 정할 때)
if (process.env.THEMES_COUNT) {
  const pr: RisksFile = existsSync('data/risks.json') ? JSON.parse(readFileSync('data/risks.json', 'utf-8')) : { v: RISKS_V, byId: {} };
  console.log(themesRemaining(records, prev, c => first.get(c)) + risksRemaining(records, pr, c => first.get(c)) + riskTextRemaining(records, prevText, c => first.get(c)));   // 테마·위험요소·위험 요약 중 남은 것
  process.exit(0);
}
const out = await updateThemes(records, prev, c => first.get(c), docAndRisks, Number(process.env.THEMES_LIMIT ?? 220));
const byId = Object.fromEntries(Object.entries(out.byId).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: out.v, byId }) + '\n');
const n = Object.keys(byId).length, before = prev.v === out.v ? Object.keys(prev.byId).length : 0;
console.log(`테마: ${n}곳 (새로 ${n - before}곳, 사업 내용 없음 ${Object.values(byId).filter(x => 'none' in x).length}곳)`);

const riskFile = 'data/risks.json';
const prevRisks: RisksFile = existsSync(riskFile) ? JSON.parse(readFileSync(riskFile, 'utf-8')) : { v: RISKS_V, byId: {} };
const risks = await updateRisks(records, prevRisks, c => first.get(c),
  async n => { const d = await fetchDocument(n, KEY); readRisks(n, d); return seen.get(n) ?? null; }, Number(process.env.RISKS_LIMIT ?? 30), seen);
writeFileSync(riskFile, JSON.stringify({ v: risks.v, byId: Object.fromEntries(Object.entries(risks.byId).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
console.log(`위험요소: ${Object.keys(risks.byId).length}곳 (없음 ${Object.values(risks.byId).filter(x => 'none' in x).length}곳)`);

const text = await updateRiskText(records, prevText, c => first.get(c),
  async n => { if (!seenText.has(n)) readRisks(n, await fetchDocument(n, KEY)); return seenText.get(n) ?? null; }, Number(process.env.RISKS_LIMIT ?? 30), seenText);
for (const [id, e] of Object.entries(text.byId)) if (!prevText.byId[id]) writeFileSync(`${textDir}/${id}.json`, JSON.stringify(e) + '\n');
console.log(`위험 요약: ${Object.keys(text.byId).length}곳 (없음 ${Object.values(text.byId).filter(x => 'none' in x).length}곳)`);

