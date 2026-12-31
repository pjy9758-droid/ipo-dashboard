import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchDartList, fetchDocument } from './sources/dart';
import { checkReports, checkValues, crossCheck, isIpoFiling } from './sources/crosscheck';
import { loadRecords } from '../src/lib/data';
import { addDays, todayKst } from '../src/lib/dates';

/** 값끼리의 앞뒤는 10년치를 모두, 다른 목록과의 대조는 최근 2년을 본다.
 * 교차검증: 화면에 쓰는 기록을 DART 신고서 목록, 거래소 상장법인 목록, 증권발행실적보고서와 맞댄다. 어긋난 곳이 있으면 실패로 끝내 관리자에게 알린다 */
const today = todayKst(new Date()), from = addDays(today, -730);
const corps = existsSync('data/corp-list.json') ? JSON.parse(readFileSync('data/corp-list.json', 'utf-8')) : [];
const { unknown, ...found } = crossCheck(loadRecords(), await fetchDartList(from, today, process.env.DART_API_KEY!), corps, from);
found.problems.push(...checkValues(loadRecords(), '2016-01-01'), ...checkReports(loadRecords(), JSON.parse(readFileSync('data/final-terms.json', 'utf-8')).byId));
for (const u of unknown) {
  const ipo = isIpoFiling((await fetchDocument(u.rceptNo, process.env.DART_API_KEY!)) ?? '');
  console.log(`사이트에 없는 신고서 ${u.name} ${u.filed}: ${ipo ? '상장 공모' : '상장 공모 아님'}`);
  if (ipo) found.problems.push({ name: u.name, what: `상장 공모 신고서 ${u.filed} 제출(DART), 사이트에는 회사가 없음` });
}
writeFileSync('data/crosscheck.json', JSON.stringify({ checkedAt: new Date().toISOString(), from, ...found }, null, 1) + '\n');
console.log(`교차검증 ${from}부터: DART 신고서 ${found.filings}곳, 거래소 상장 ${found.listings}곳과 맞댐, 어긋남 ${found.problems.length}곳`);
for (const p of found.problems) console.log(`  ${p.name}: ${p.what}`);
if (found.problems.length) process.exit(1);
