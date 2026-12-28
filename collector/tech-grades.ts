/** 기술특례 회사의 전문평가 등급을 증권신고서에서 읽어 data/tech-grades.json 에 쌓는다 (AI 없음) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { TechGrade, TechGrades } from '../src/lib/tech-grade';
import { applyRiskTracks } from '../src/lib/risks';   // 사이트와 같은 트랙
import { firstFilings, loadCorpFill, withCorpFill } from './sources/corp-fill';
import { fetchDocument } from './sources/dart';
import { finalDocs } from './final-docs';
import { todayKst } from '../src/lib/dates';
import { updateTechGrades, GRADES_V, type GradesFile } from './sources/tech-grade';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 기술평가 등급 건너뜀'); process.exit(0); }
const json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const file = 'data/tech-grades.json', fill = loadCorpFill();
const records = applyRiskTracks(withCorpFill(json('data/ipo.json') as IpoRecord[], fill), existsSync('data/risks.json') ? json('data/risks.json').byId ?? {} : {}, existsSync('data/track-basis.json') ? json('data/track-basis.json').byId : {}).filter(r => r.listingType === 'general');
const docs = finalDocs(records, firstFilings(json('data/raw.json').dart, fill), todayKst());
// 표나 연혁에만 적혀 있어 규칙으로 못 읽는 옛 신고서: 원문을 대조해 적은 값 (r은 접수번호)
const checked: TechGrades = Object.fromEntries(Object.entries(json('collector/tech-grade-fill.json') as Record<string, TechGrade & { r: string }>).map(([id, x]) => [id, { g: x.g, ...(x.a && { a: x.a }), ...(x.o && { o: x.o }) }]));
const prev: GradesFile = existsSync(file) ? json(file) : { v: GRADES_V, byId: {} };
const out = await updateTechGrades(records, { ...prev, byId: docs.stale('grades', prev.byId) }, docs.of, async n => { const d = await fetchDocument(n, KEY); docs.saw(n); return d; }, Number(process.env.GRADES_LIMIT ?? 40), checked);
const byId = Object.fromEntries(Object.entries(docs.settle('grades', prev.byId, out.byId)).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: out.v, byId }) + '\n');
console.log(`기술평가 등급: ${Object.values(byId).filter(x => 'g' in x).length}곳 (읽었지만 등급이 없는 곳 ${Object.values(byId).filter(x => 'none' in x).length}곳)`);
