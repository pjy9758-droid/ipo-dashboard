/** KRX Open API로 코스피·코스닥 지수 종가를 받아 data/index.json 에 쌓는다 (지수 대비 성과용) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import { todayKst } from '../src/lib/dates';
import { lastTraded } from '../src/lib/market-cap';
import { fetchText } from './http';
import { parseIndexClose, updateIndex, type IndexData } from './sources/krx';

const KEY = process.env.KRX_API_KEY;
if (!KEY) { console.log('KRX_API_KEY 없음: 지수 수집 건너뜀'); process.exit(0); }
const EP = { KOSPI: 'idx/kospi_dd_trd', KOSDAQ: 'idx/kosdaq_dd_trd' } as const;
const file = 'data/index.json';
const long = existsSync('data/long-prices.json') ? JSON.parse(readFileSync('data/long-prices.json', 'utf-8')) : undefined;
const records = (JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[]).map(r => lastTraded(r, long));
const prev: IndexData = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { KOSPI: {}, KOSDAQ: {} };
const out = await updateIndex(records, prev, todayKst(), async (m, d) => {
  const json = JSON.parse(await fetchText(`https://data-dbg.krx.co.kr/svc/apis/${EP[m]}?basDd=${d.replace(/-/g, '')}`,
    { minIntervalMs: 200, init: { headers: { AUTH_KEY: KEY } } }));
  return parseIndexClose(json, m);
}, 1500);
const sortObj = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ latest: out.latest, KOSPI: sortObj(out.KOSPI), KOSDAQ: sortObj(out.KOSDAQ) }, null, 1) + '\n');
console.log(`지수: 최근 ${out.latest}, 코스피 ${Object.keys(out.KOSPI).length}일, 코스닥 ${Object.keys(out.KOSDAQ).length}일`);
