import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchDartList, fetchDocument } from './sources/dart';
import { auditDemand, tablesOf, type DemandAudit } from './sources/demand-audit';
import { auditRetail, type RetailAudit } from './sources/retail-audit';
import { checkDemand, checkFees, checkFloat, checkPrices, checkValuation, checkBids, checkRetail, checkReports, checkValues, crossCheck, isIpoFiling, type Problem } from './sources/crosscheck';
import { loadRecords } from '../src/lib/data';
import { byLine, judge, type Confirmed } from '../src/lib/guard';
import { addDays, todayKst } from '../src/lib/dates';

/** 값끼리의 앞뒤는 10년치를 모두, 다른 목록과의 대조는 최근 2년을 본다.
 * 교차검증: 화면에 쓰는 기록을 DART 신고서 목록, 거래소 상장법인 목록, 증권발행실적보고서와 맞댄다. 어긋난 곳이 있으면 실패로 끝내 관리자에게 알린다 */
const today = todayKst(new Date()), from = addDays(today, -730);
const records = loadRecords({ held: false });   // 막아 둔 값까지 다시 살펴본다
const corps = existsSync('data/corp-list.json') ? JSON.parse(readFileSync('data/corp-list.json', 'utf-8')) : [];
const read = (f: string) => JSON.parse(readFileSync(`data/${f}.json`, 'utf-8')), seen: Confirmed = existsSync('data/confirmed.json') ? read('confirmed') : {};
/** 올라가기 전에 막는다: 어긋난 칸은 비우고, 갑자기 바뀐 값은 앞 값을 지킨다 */
const settle = (found: Problem[]) => { const v = judge(records, found, seen, today); writeFileSync('data/held.json', byLine(v.held)); return v; };
// 인터넷 없이 할 수 있는 검사로 먼저 막아 둔다. DART가 응답하지 않아 아래에서 멈춰도 이상한 값은 나가지 않는다
settle([...checkFees(records, read('offer-fees').byId, '2026-12-01'), ...checkFloat(records, read('float').byId, read('offer-split').byId), ...checkPrices(records, read('long-prices')), ...checkValuation(records, '2016-01-01'), ...checkBids(records, '2016-01-01'), ...checkValues(records, '2016-01-01'), ...checkReports(records, read('final-terms').byId), ...checkDemand(records, read('raw').results, read('final-terms').byId, read('demand-audit')).problems, ...checkRetail(records, read('raw').results, read('final-terms').byId, read('retail-audit')).problems]);
const { unknown, ...found } = crossCheck(records, await fetchDartList(from, today, process.env.DART_API_KEY!), corps, from);
found.problems.push(...checkFees(records, read('offer-fees').byId, '2026-12-01'), ...checkFloat(records, read('float').byId, read('offer-split').byId), ...checkPrices(records, read('long-prices')), ...checkValuation(records, '2016-01-01'), ...checkBids(records, '2016-01-01'), ...checkValues(records, '2016-01-01'), ...checkReports(records, JSON.parse(readFileSync('data/final-terms.json', 'utf-8')).byId));
// 기관경쟁률과 확약 비율: 새 신고서만 받아 다시 세고, 한 번 센 것은 적어 둔다
const audits: Record<string, DemandAudit> = read('demand-audit');
const demand = () => checkDemand(records, read('raw').results, read('final-terms').byId, audits);
for (const no of demand().unread) { const xml = await fetchDocument(no, process.env.DART_API_KEY!); if (xml) audits[no] = auditDemand(tablesOf(xml)); }
writeFileSync('data/demand-audit.json', `{\n${Object.entries(audits).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}\n`);
found.problems.push(...demand().problems);
// 일반경쟁률: 새 발행실적보고서만 받아 다시 센다
const retails: Record<string, RetailAudit> = read('retail-audit'), retail = () => checkRetail(records, read('raw').results, read('final-terms').byId, retails);
for (const no of retail().unread) { const xml = await fetchDocument(no, process.env.DART_API_KEY!); if (xml) retails[no] = auditRetail(tablesOf(xml), xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')); }
writeFileSync('data/retail-audit.json', `{\n${Object.entries(retails).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}\n`);
found.problems.push(...retail().problems);
for (const u of unknown) {
  const ipo = isIpoFiling((await fetchDocument(u.rceptNo, process.env.DART_API_KEY!)) ?? '');
  console.log(`사이트에 없는 신고서 ${u.name} ${u.filed}: ${ipo ? '상장 공모' : '상장 공모 아님'}`);
  if (ipo) found.problems.push({ name: u.name, what: `상장 공모 신고서 ${u.filed} 제출(DART), 사이트에는 회사가 없음` });
}
const verdict = settle(found.problems); found.problems = verdict.problems; writeFileSync('data/confirmed.json', byLine(verdict.confirmed));
writeFileSync('data/crosscheck.json', JSON.stringify({ checkedAt: new Date().toISOString(), from, ...found }, null, 1) + '\n');
console.log(`교차검증 ${from}부터: DART 신고서 ${found.filings}곳, 거래소 상장 ${found.listings}곳과 맞댐, 어긋남 ${found.problems.length}곳`);
for (const p of found.problems) console.log(`  ${p.name}: ${p.what}`);
if (found.problems.length) process.exit(1);
