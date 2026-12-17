/** DART 기업개황으로 상장 회사의 표준산업분류 코드를 data/industry.json 에 쌓는다 (업종별 통계용) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { RawData } from './run';
import { fetchText } from './http';
import { fetchDartCorpCodes } from './sources/dart';
import { normalizeName } from './normalize';
import { parseCompanyIndustry, updateIndustry } from './sources/industry';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 업종 수집 건너뜀'); process.exit(0); }
const file = 'data/industry.json';
const records = JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[];
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as RawData;
const prev: Record<string, string> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : {};
const stockByName = new Map(raw.prices.filter(p => p.stockCode).map(p => [normalizeName(p.name), p.stockCode!]));
let corpCodes: Record<string, string> = {};
try { corpCodes = await fetchDartCorpCodes(KEY); } catch (e) { console.error(`DART corp codes skipped: ${(e as Error).message}`); }
const out = await updateIndustry(records, prev, n => stockByName.get(normalizeName(n)), sc => corpCodes[sc],
  async c => parseCompanyIndustry(JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/company.json?crtfc_key=${KEY}&corp_code=${c}`, { minIntervalMs: 300 }))), 1200);
writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b))), null, 1) + '\n');
console.log(`업종 코드: ${Object.keys(out).length}곳 (새로 ${Object.keys(out).length - Object.keys(prev).length}곳)`);
