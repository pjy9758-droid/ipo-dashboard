/** KRX Open API 일별매매정보로 상장 2·3년 뒤 종가와 상장주식수를 data/long-prices.json 에 쌓는다 (기간별 수익률용) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import { todayKst } from '../src/lib/dates';
import { fetchText } from './http';
import { normalizeName } from './normalize';
import { parseStockRows, updateLongPrices, type LongPrices } from './sources/krx';

const KEY = process.env.KRX_API_KEY;
if (!KEY) { console.log('KRX_API_KEY 없음: 2·3년 주가 수집 건너뜀'); process.exit(0); }
const EP = { KOSPI: 'sto/stk_bydd_trd', KOSDAQ: 'sto/ksq_bydd_trd' } as const;
const file = 'data/long-prices.json';
const records = JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[];
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as { prices: { name: string; stockCode?: string }[] };
const stockByName = new Map(raw.prices.filter(p => p.stockCode).map(p => [normalizeName(p.name), p.stockCode!]));
/** 이름이 바뀌었거나 상장폐지된 회사의 종목번호: 상장 첫날 시세와 맞대어 찾아 둔 것 */
const fixed = existsSync('data/stock-codes.json') ? JSON.parse(readFileSync('data/stock-codes.json', 'utf-8')).byId as Record<string, string> : {};
const codeById = new Map(records.map(r => [r.id, fixed[r.id] ?? stockByName.get(normalizeName(r.name))]));
const prev: LongPrices = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { now: {}, byId: {} };
const out = await updateLongPrices(records, id => codeById.get(id), prev, todayKst(), async (m, d) =>
  parseStockRows(JSON.parse(await fetchText(`https://data-dbg.krx.co.kr/svc/apis/${EP[m]}?basDd=${d.replace(/-/g, '')}`,
    { minIntervalMs: 200, init: { headers: { AUTH_KEY: KEY } } }))), 800);
const sortObj = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ latest: out.latest, now: sortObj(out.now), close: sortObj(out.close ?? {}), traded: sortObj(out.traded ?? {}), first: sortObj(out.first ?? {}), byId: sortObj(out.byId) }, null, 1) + '\n');
const pts = Object.values(out.byId).flatMap(v => [v.year2, v.year3]).filter(Boolean);
console.log(`2·3년 주가: 최근 ${out.latest}, 받은 값 ${pts.filter(p => p && !('missing' in p)).length}, 시세 없음 ${pts.filter(p => p && 'missing' in p).length}`);
