/** 매주 한 번 무작위 30곳: 화면 값이 DART 원문(투자설명서, 확정 신고서, 발행실적보고서)에 그대로 적혀 있는지 본다. 결과는 관리자 화면에 나온다 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchDocument } from './sources/dart';
import { itemsOf, missing, pickSample, type SampleRun } from './sources/sample-audit';
import { fetchText } from './http';
import { loadRecords } from '../src/lib/data';
import { addDays, todayKst } from '../src/lib/dates';

const FILE = 'data/sample-audit.json', KEY = process.env.DART_API_KEY!, today = process.env.SAMPLE_DAY ?? todayKst(), runs: SampleRun[] = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf-8')).runs : [];
if (runs[0] && runs[0].at > addDays(today, -7)) { console.log(`표본 대조: ${runs[0].at}에 했음, 건너뜀`); process.exit(0); }
const run: SampleRun = { at: today, companies: 0, values: 0, bad: [], unread: 0 }, queue = pickSample(loadRecords(), today, Number(process.env.SAMPLE_N ?? 30));
const one = async (r: (typeof queue)[number]) => {
  const l = r.dates.listing!, j = JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/list.json?crtfc_key=${KEY}&corp_code=${r.corpCode}&bgn_de=${addDays(l, -400).replace(/-/g, '')}&end_de=${addDays(l, 30).replace(/-/g, '')}&page_count=100`));
  const list = ((j.list ?? []) as { rcept_no: string; report_nm: string }[]).filter(d => !/철회|채무증권|집합투자/.test(d.report_nm)).sort((a, b) => (a.rcept_no < b.rcept_no ? 1 : -1)), last = (re: RegExp) => list.filter(d => re.test(d.report_nm)).slice(0, 2).map(d => d.rcept_no);
  const nos = [...new Set([...last(/투자설명서/), ...last(/증권신고서/), ...last(/발행실적보고서/).slice(0, 1)])];
  let text = '', left = itemsOf(r); const total = left.length;
  for (const no of nos) { if (!left.length) break; text = ((await fetchDocument(no, KEY)) ?? '').replace(/<[^>]+>/g, ' '); left = missing(left, text); }
  if (!text) { run.unread++; return; }
  run.companies++; run.values += total;
  for (const i of left) run.bad.push({ name: r.name, what: `${i.label} ${i.v.toLocaleString('en-US')}${i.kind === 'won' ? '원' : i.kind === 'million' ? '백만원' : '대 1'}을 원문에서 못 찾음` });
};
await Promise.all([0, 1, 2].map(async () => { for (let r = queue.shift(); r; r = queue.shift()) await one(r).catch(e => { run.unread++; console.log(`${r!.name}: ${String(e).slice(0, 100)}`); }); }));
writeFileSync(FILE, JSON.stringify({ runs: [run, ...runs].slice(0, 30) }, null, 1) + '\n');
console.log(`표본 대조 ${today}: ${run.companies}곳 ${run.values}칸, 원문에서 못 찾은 값 ${run.bad.length}칸, 못 받은 회사 ${run.unread}곳`);
for (const b of run.bad) console.log(`  ${b.name}: ${b.what}`);
