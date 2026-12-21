/** 상장 당일 장중 시세: KIND 공모가 대비 주가 목록에서 오늘 상장한 회사의 지금 가격을 data/live-prices.json 에 쓴다.
 *  `--check`: 오늘 상장하는 회사가 있으면 'yes', 없으면 'no'만 출력 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import { fetchKindPrices } from './sources/kind';
import { liveSnapshot, todaysListings } from './sources/live';

const records = JSON.parse(readFileSync('data/ipo.json', 'utf-8')) as IpoRecord[];
const now = new Date();
const today = todaysListings(records, now);
if (process.argv.includes('--check')) { console.log(today.length ? 'yes' : 'no'); process.exit(0); }
if (!today.length) { console.log('오늘 상장하는 회사 없음'); process.exit(0); }
const day = today[0].dates.listing!;
const snap = liveSnapshot(records, await fetchKindPrices(day, day), now);
writeFileSync('data/live-prices.json', JSON.stringify(snap) + '\n');
console.log(`장중 시세 ${snap.at}${snap.final ? ' (마감)' : ''}: ${today.map(r => `${r.name} ${snap.byId[r.id] ?? '없음'}`).join(', ')}`);
