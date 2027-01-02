/** 값을 일부러 고친 뒤 한 번 돌린다: 지금 화면의 값을 확인된 값(data/confirmed.json)으로 다시 적고, 막아 둔 칸(data/held.json)을 다시 정한다. 원문을 보고 고친 경우에만 쓴다 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { checkDemand, checkFees, checkFloat, checkPrices, checkValuation, checkBids, checkReports, checkRetail, checkValues } from './sources/crosscheck';
import { checkFinancials } from './sources/fin-audit';
import { checkSyndicate } from './sources/struct-checks';
import { loadRecords } from '../src/lib/data';
import { todayKst } from '../src/lib/dates';
import { byLine, changedValues, judge, type Confirmed } from '../src/lib/guard';

const read = (f: string) => JSON.parse(readFileSync(`data/${f}.json`, 'utf-8')), today = todayKst(new Date()), records = loadRecords({ held: false }), fin = read('final-terms').byId;
const old: Confirmed = existsSync('data/confirmed.json') ? read('confirmed') : {};
for (const c of changedValues(records, old, today)) console.log(`${c.name}: ${c.what}`);
const v = judge(records, [...checkFees(records, read('offer-fees').byId, '2026-12-01'), ...checkFloat(records, read('float').byId, read('offer-split').byId), ...checkPrices(records, read('long-prices')), ...checkValuation(records, '2016-01-01'), ...checkFinancials(records, read('fin-audit')), ...checkSyndicate(records), ...checkBids(records, '2016-01-01'), ...checkValues(records, '2016-01-01'), ...checkReports(records, fin), ...checkDemand(records, read('raw').results, fin, read('demand-audit')).problems, ...checkRetail(records, read('raw').results, fin, read('retail-audit')).problems], {}, today);
writeFileSync('data/confirmed.json', byLine(v.confirmed)); writeFileSync('data/held.json', byLine(v.held));
console.log(`확인된 값 ${Object.keys(v.confirmed).length}곳, 막아 둔 칸 ${Object.values(v.held).reduce((a, x) => a + Object.keys(x ?? {}).length, 0)}개`);
for (const p of v.problems) console.log(`  ${p.name}: ${p.what}`);
