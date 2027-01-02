import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchDartList, fetchDocument } from './sources/dart';
import { auditDemand, tablesOf, type DemandAudit } from './sources/demand-audit';
import { auditRetail, type RetailAudit } from './sources/retail-audit';
import { checkDemand, checkFees, checkFloat, checkPrices, checkValuation, checkBids, checkRetail, checkReports, checkValues, crossCheck, isIpoFiling, type Problem } from './sources/crosscheck';
import { auditAccounts, checkEstimates, checkFinancials, finDue, type FinAudit } from './sources/fin-audit';
import { checkHoldings, checkMergers, checkSyndicate } from './sources/struct-checks';
import { fetchText } from './http';
import { loadHoldings, loadRecords } from '../src/lib/data';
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
settle([...checkFees(records, read('offer-fees').byId, '2026-12-01'), ...checkFloat(records, read('float').byId, read('offer-split').byId), ...checkPrices(records, read('long-prices')), ...checkValuation(records, '2016-01-01'), ...checkFinancials(records, read('fin-audit')), ...checkSyndicate(records), ...checkBids(records, '2016-01-01'), ...checkValues(records, '2016-01-01'), ...checkReports(records, read('final-terms').byId), ...checkDemand(records, read('raw').results, read('final-terms').byId, read('demand-audit')).problems, ...checkRetail(records, read('raw').results, read('final-terms').byId, read('retail-audit')).problems]);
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
// 재무: 상장한 해와 그 앞해의 사업보고서가 나오면 한 번 받아 두고, 신고서에서 읽은 값과 추정 실적의 실제 값을 맞댄다
const fin: Record<string, FinAudit> = read('fin-audit');
for (const { r, year } of finDue(records, fin, today).slice(0, 150)) {
  const j = JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/fnlttSinglAcnt.json?crtfc_key=${process.env.DART_API_KEY!}&corp_code=${r.corpCode}&bsns_year=${year}&reprt_code=11011`, { minIntervalMs: 300 }));
  // 아직 안 낸 회사는 석 달 동안 다시 묻는다
  if (j.status !== '000' && (j.status !== '013' || today < `${Number(year) + 1}-07-01`)) continue;
  const got = auditAccounts(j.list ?? []), e = (fin[r.id] ??= { y: [], v: {} }); e.y.push(year); if (got.fx) e.fx = got.fx;
  e.v = { ...got.v, ...e.v };
}
writeFileSync('data/fin-audit.json', byLine(fin));
found.problems.push(...checkFinancials(records, fin), ...checkEstimates(records, read('estimates').byId, fin), ...checkSyndicate(records), ...checkMergers(read('spac-mergers').list, today), ...checkHoldings(loadHoldings(), records));
// 한꺼번에 사라져 되돌린 자료와, 오늘 한 무작위 원문 대조에서 못 찾은 값도 함께 알린다
if (existsSync('data/bulk.json')) found.problems.push(...read('bulk'));
const sample = existsSync('data/sample-audit.json') ? read('sample-audit').runs[0] : undefined; if (sample?.at === today) found.problems.push(...sample.bad);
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
