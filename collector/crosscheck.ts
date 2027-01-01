import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchDartList, fetchDocument } from './sources/dart';
import { auditDemand, tablesOf, type DemandAudit } from './sources/demand-audit';
import { auditRetail, type RetailAudit } from './sources/retail-audit';
import { checkDemand, checkRetail, checkReports, checkValues, crossCheck, isIpoFiling } from './sources/crosscheck';
import { loadRecords } from '../src/lib/data';
import { addDays, todayKst } from '../src/lib/dates';

/** 값끼리의 앞뒤는 10년치를 모두, 다른 목록과의 대조는 최근 2년을 본다.
 * 교차검증: 화면에 쓰는 기록을 DART 신고서 목록, 거래소 상장법인 목록, 증권발행실적보고서와 맞댄다. 어긋난 곳이 있으면 실패로 끝내 관리자에게 알린다 */
const today = todayKst(new Date()), from = addDays(today, -730);
const corps = existsSync('data/corp-list.json') ? JSON.parse(readFileSync('data/corp-list.json', 'utf-8')) : [];
const { unknown, ...found } = crossCheck(loadRecords(), await fetchDartList(from, today, process.env.DART_API_KEY!), corps, from);
found.problems.push(...checkValues(loadRecords(), '2016-01-01'), ...checkReports(loadRecords(), JSON.parse(readFileSync('data/final-terms.json', 'utf-8')).byId));
// 기관경쟁률과 확약 비율: 새 신고서만 받아 다시 세고, 한 번 센 것은 적어 둔다
const read = (f: string) => JSON.parse(readFileSync(`data/${f}.json`, 'utf-8')), audits: Record<string, DemandAudit> = read('demand-audit');
const demand = () => checkDemand(loadRecords(), read('raw').results, read('final-terms').byId, audits);
for (const no of demand().unread) { const xml = await fetchDocument(no, process.env.DART_API_KEY!); if (xml) audits[no] = auditDemand(tablesOf(xml)); }
writeFileSync('data/demand-audit.json', `{\n${Object.entries(audits).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}\n`);
found.problems.push(...demand().problems);
// 일반경쟁률: 새 발행실적보고서만 받아 다시 센다
const retails: Record<string, RetailAudit> = read('retail-audit'), retail = () => checkRetail(loadRecords(), read('raw').results, read('final-terms').byId, retails);
for (const no of retail().unread) { const xml = await fetchDocument(no, process.env.DART_API_KEY!); if (xml) retails[no] = auditRetail(tablesOf(xml), xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')); }
writeFileSync('data/retail-audit.json', `{\n${Object.entries(retails).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}\n`);
found.problems.push(...retail().problems);
for (const u of unknown) {
  const ipo = isIpoFiling((await fetchDocument(u.rceptNo, process.env.DART_API_KEY!)) ?? '');
  console.log(`사이트에 없는 신고서 ${u.name} ${u.filed}: ${ipo ? '상장 공모' : '상장 공모 아님'}`);
  if (ipo) found.problems.push({ name: u.name, what: `상장 공모 신고서 ${u.filed} 제출(DART), 사이트에는 회사가 없음` });
}
writeFileSync('data/crosscheck.json', JSON.stringify({ checkedAt: new Date().toISOString(), from, ...found }, null, 1) + '\n');
console.log(`교차검증 ${from}부터: DART 신고서 ${found.filings}곳, 거래소 상장 ${found.listings}곳과 맞댐, 어긋남 ${found.problems.length}곳`);
for (const p of found.problems) console.log(`  ${p.name}: ${p.what}`);
if (found.problems.length) process.exit(1);
