/** 상장 회사의 첫 증권신고서 '사업의 내용'에서 테마 낱말을 세어 data/themes.json 에 쌓는다 (업종 전문성 테마용) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { RawData } from './run';
import { fetchDocument } from './sources/dart';
import { updateThemes, THEMES_V, type ThemesFile } from './sources/business';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 테마 수집 건너뜀'); process.exit(0); }
const file = 'data/themes.json';
const records = (JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[])
  .filter(r => r.listingType === 'general' && (r.dates.listing ?? r.dates.registrationFiled ?? '') >= '2016');
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as RawData;
const first = new Map(raw.dart.map(d => [d.corpCode, d.rceptNo]));
const prev: ThemesFile = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { v: THEMES_V, byId: {} };
const out = await updateThemes(records, prev, c => first.get(c), n => fetchDocument(n, KEY), Number(process.env.THEMES_LIMIT ?? 220));
const byId = Object.fromEntries(Object.entries(out.byId).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: out.v, byId }) + '\n');
const n = Object.keys(byId).length, before = prev.v === out.v ? Object.keys(prev.byId).length : 0;
console.log(`테마: ${n}곳 (새로 ${n - before}곳, 사업 내용 없음 ${Object.values(byId).filter(x => 'none' in x).length}곳)`);
