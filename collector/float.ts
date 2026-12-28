/** 증권신고서의 유통가능물량·보호예수 표와 증권발행실적보고서의 기관 확약 배정을 data/float.json 에 쌓는다 (DART 무료 API, AI 없음) */
import { itemsOf } from './final-docs';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import { todayKst } from '../src/lib/dates';
import { loadCorpFill, withCorpFill } from './sources/corp-fill';
import { fetchDocument } from './sources/dart';
import type { DartOffering } from './sources/types';
import { offeringOf, updateFloat, type FloatFile } from './sources/float';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 유통가능물량 건너뜀'); process.exit(0); }
const file = 'data/float.json', json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const dart = json('data/raw.json').dart as DartOffering[];
const known = (r: IpoRecord) => { const d = offeringOf(r, dart); return [d?.rceptNo, d?.bandRceptNo].filter((x): x is string => !!x); };
const prev: FloatFile = existsSync(file) ? json(file).byId : {};
const recs = withCorpFill(json('data/ipo.json') as IpoRecord[], loadCorpFill()).sort((a, b) => (b.dates.registrationFiled ?? '').localeCompare(a.dates.registrationFiled ?? ''));
// 최근 공시 목록에 없는 옛 상장사는 회사별 공시 10년치에서 찾는다
const recent = json('data/disclosures.json');
const discs = Object.fromEntries(recs.map(r => [r.id, recent[r.id] ?? itemsOf(r.id).map(([no, title]) => ({ rceptNo: no, date: `${no.slice(0, 4)}-${no.slice(4, 6)}-${no.slice(6, 8)}`, title }))]));
const out = await updateFloat(recs, prev, discs, known, n => fetchDocument(n, KEY), Number(process.env.FLOAT_LIMIT ?? 25), todayKst(), r => offeringOf(r, dart)?.registrationFiled);
const byId = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: 1, byId }) + '\n');
console.log(`유통가능물량: ${Object.values(byId).filter(x => !('none' in x)).length}곳 (표를 읽지 못한 곳 ${Object.values(byId).filter(x => 'none' in x).length}곳)`);
