/** IPO 회사별 DART 공시 10년치를 public/disclosures/<id>.json 에 쌓는다 (DART 공시 페이지의 회사별 불러오기) */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import type { RawData } from './run';
import { fetchText } from './http';
import { fetchDartCorpCodes } from './sources/dart';
import { normalizeName } from './normalize';
import { updateHistory, type HistoryIndex, type HistoryFile } from './sources/disclosure-history';
import { todayKst } from '../src/lib/dates';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 공시 10년치 건너뜀'); process.exit(0); }
const dir = 'public/disclosures', idxFile = 'data/disclosure-index.json';
mkdirSync(dir, { recursive: true });
const today = todayKst(new Date());
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as RawData;
const stockByName = new Map(raw.prices.filter(p => p.stockCode).map(p => [normalizeName(p.name), p.stockCode!]));
let corpByStock: Record<string, string> = {};
try { corpByStock = await fetchDartCorpCodes(KEY); } catch (e) { console.error(`DART corp codes skipped: ${(e as Error).message}`); }
const twoYears = `${Number(today.slice(0, 4)) - 2}${today.slice(4)}`;
const records = (JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[])
  .filter(r => r.listingType !== 'spac' && ((r.dates.listing ?? '') >= '2016' || (!r.dates.listing && (r.dates.preReviewFiled ?? r.dates.registrationFiled ?? '') >= twoYears)))
  .map(r => ({ ...r, corpCode: r.corpCode ?? corpByStock[stockByName.get(normalizeName(r.name)) ?? ''] }));
const index: HistoryIndex = existsSync(idxFile) ? JSON.parse(readFileSync(idxFile, 'utf-8')) : {};
const compact = (d: string) => d.replaceAll('-', '');
const out = await updateHistory(records, index,
  id => (existsSync(`${dir}/${id}.json`) ? JSON.parse(readFileSync(`${dir}/${id}.json`, 'utf-8')) as HistoryFile : undefined),
  (id, f) => writeFileSync(`${dir}/${id}.json`, JSON.stringify(f)),
  today,
  async (corp, from, to, p) => JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/list.json?crtfc_key=${KEY}&corp_code=${corp}&bgn_de=${compact(from)}&end_de=${compact(to)}&page_no=${p}&page_count=100`, { minIntervalMs: 300 })),
  Number(process.env.HISTORY_CALLS ?? 3000));
writeFileSync(idxFile, JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))) + '\n');
const total = Object.values(out).reduce((a, x) => a + x.n, 0);
console.log(`공시 10년치: ${Object.keys(out).length}곳 ${total.toLocaleString('ko-KR')}건 (새로 ${Object.keys(out).length - Object.keys(index).length}곳)`);
