/** 기술특례 회사의 전문평가 등급을 증권신고서에서 읽어 data/tech-grades.json 에 쌓는다 (AI 없음) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import { applyRiskTracks } from '../src/lib/risks';   // 사이트와 같은 트랙
import { firstFilings, loadCorpFill, withCorpFill } from './sources/corp-fill';
import { fetchDocument } from './sources/dart';
import { updateTechGrades, GRADES_V, type GradesFile } from './sources/tech-grade';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 기술평가 등급 건너뜀'); process.exit(0); }
const json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const file = 'data/tech-grades.json', fill = loadCorpFill();
const records = applyRiskTracks(withCorpFill(json('data/ipo.json') as IpoRecord[], fill), existsSync('data/risks.json') ? json('data/risks.json').byId ?? {} : {}).filter(r => r.listingType === 'general');
const first = firstFilings(json('data/raw.json').dart, fill);
const prev: GradesFile = existsSync(file) ? json(file) : { v: GRADES_V, byId: {} };
const out = await updateTechGrades(records, prev, c => first.get(c), n => fetchDocument(n, KEY), Number(process.env.GRADES_LIMIT ?? 40));
const byId = Object.fromEntries(Object.entries(out.byId).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: out.v, byId }) + '\n');
console.log(`기술평가 등급: ${Object.values(byId).filter(x => 'g' in x).length}곳 (읽었지만 등급이 없는 곳 ${Object.values(byId).filter(x => 'none' in x).length}곳)`);
