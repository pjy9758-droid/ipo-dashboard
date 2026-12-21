import { firstFilings, loadCorpFill, withCorpFill } from './sources/corp-fill';
/** 상장 회사의 첫 증권신고서 '사업의 내용'에서 테마 낱말을 세어 data/themes.json 에 쌓는다 (업종 전문성 테마용) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { RawData } from './run';
import { fetchDocument } from './sources/dart';
import { updateThemes, themesRemaining, THEMES_V, type ThemesFile } from './sources/business';
import { riskHeadings, riskSectionLines, updateRisks, risksRemaining, RISKS_V, type RiskHeadings, type RisksFile } from './sources/risks';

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
const docAndRisks = async (n: string) => { const d = await fetchDocument(n, KEY); seen.set(n, d ? riskHeadings(riskSectionLines(d)) : null); return d; };
// THEMES_COUNT=1: 남은 회사 수(테마 + 위험요소)만 출력하고 끝 (일괄 다시 읽기가 언제 멈출지 정할 때)
if (process.env.THEMES_COUNT) {
  const pr: RisksFile = existsSync('data/risks.json') ? JSON.parse(readFileSync('data/risks.json', 'utf-8')) : { v: RISKS_V, byId: {} };
  console.log(themesRemaining(records, prev, c => first.get(c)) + risksRemaining(records, pr, c => first.get(c)));   // 테마와 위험요소 중 남은 것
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
  async n => { const d = await fetchDocument(n, KEY); return d ? riskHeadings(riskSectionLines(d)) : null; }, Number(process.env.RISKS_LIMIT ?? 30), seen);
writeFileSync(riskFile, JSON.stringify({ v: risks.v, byId: Object.fromEntries(Object.entries(risks.byId).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
console.log(`위험요소: ${Object.keys(risks.byId).length}곳 (없음 ${Object.values(risks.byId).filter(x => 'none' in x).length}곳)`);
