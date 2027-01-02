/** 상장 회사 증권신고서의 추정 손익(Claude가 읽음)과 상장 뒤 실제 실적(DART 주요 계정)을 data/estimates.json 에 쌓는다 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { IpoRecord } from '../src/lib/types';
import { todayKst } from '../src/lib/dates';
import { applyRiskTracks } from '../src/lib/risks';   // 사이트와 같은 트랙
import { finalDocs } from './final-docs';
import { fetchDocument } from './sources/dart';
import { fetchText } from './http';
import { plain } from './sources/dart-terms';
import { costUsd } from './sources/ai-brief';
import { estimateExcerpt, estimatePrompt, estimateSchema, ESTIMATE_SYSTEM, toEstimate, estimateTargets, finalTargets, sameFigures, reread, actualYearsDue, recheckToday, fresherActual, parseKeyAccounts, isEstimate, ESTIMATES_V,
  type EstimateOutput, type EstimatesFile } from './sources/estimates';

const MODEL = 'claude-opus-5-5';
const LIMIT = Number(process.env.EST_LIMIT ?? 25);         // 한 번에 새로 읽을 신고서 (건당 약 $0.03)
const ACTUAL_LIMIT = Number(process.env.EST_ACTUAL_LIMIT ?? 200);
const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 추정 vs 실제 건너뜀'); process.exit(0); }

const file = 'data/estimates.json';
const records: IpoRecord[] = JSON.parse(readFileSync('data/ipo.json', 'utf-8'));
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as { dart: { corpCode: string; rceptNo: string }[] };
const first = new Map(raw.dart.map(d => [d.corpCode, d.rceptNo]));   // AI 비용이 드는 작업은 보충 목록을 쓰지 않는다
const docs = finalDocs(records, first, todayKst());   // 새로 읽는 회사는 마지막 문서로
const prev: EstimatesFile = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { v: ESTIMATES_V, byId: {} };
const byId = prev.v === ESTIMATES_V ? { ...prev.byId } : {};
const today = todayKst();

// EST_COUNT=1: 아직 안 읽은 대상 회사 수만 출력 (일괄 읽기가 언제 멈출지 정할 때)
if (process.env.EST_COUNT) { console.log(estimateTargets(records, { v: ESTIMATES_V, byId }, docs.of, today, 1e9).length); process.exit(0); }

// EST_RETRY_TECH=1: '추정 없음'으로 적힌 기술특례 회사를 다시 읽는다 (발췌 규칙을 고친 뒤 한 번)
const retry = new Set(process.env.EST_RETRY_TECH ? applyRiskTracks(records, existsSync('data/risks.json') ? JSON.parse(readFileSync('data/risks.json', 'utf-8')).byId ?? {} : {}, existsSync('data/track-basis.json') ? JSON.parse(readFileSync('data/track-basis.json', 'utf-8')).byId : {}).filter(r => r.track === 'tech' && byId[r.id] && 'none' in byId[r.id]).map(r => r.id) : []);
if (retry.size) console.log(`다시 읽을 기술특례 회사: ${retry.size}곳`);

// 1) 추정치: 새 회사의 신고서를 Claude가 읽음 (키가 없으면 건너뛰고 실제 실적만 채움)
let cost = 0, made = 0, none = 0;
if (process.env.ANTHROPIC_API_KEY) {
  const client = new Anthropic();
  const excerptOf = async (no: string) => { const d = await fetchDocument(no, KEY); return d ? estimateExcerpt(plain(d).replace(/&cr;/g, ' ')) : undefined; };
  const ask = async (r: IpoRecord, ex: string, rcept: string) => {
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'low', format: jsonSchemaOutputFormat(estimateSchema as never) },
      system: ESTIMATE_SYSTEM, messages: [{ role: 'user', content: estimatePrompt(r, ex) }],
    } as never) as Anthropic.Beta.BetaMessage;
    cost += costUsd(res.usage);
    if (res.stop_reason !== 'end_turn') { console.log(`${r.name}: 멈춤 (${res.stop_reason})`); return 'stopped' as const; }
    const out = JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as EstimateOutput;
    return toEstimate(out, ex, rcept, today);
  };
  // EST_FINAL=1: 첫 신고서로 읽은 회사를 최종 신고서로 다시 읽는다 (한 번). 숫자가 같으면 AI를 쓰지 않고, EST_MAX_USD에서 멈춘다
  if (process.env.EST_FINAL) {
    const max = Number(process.env.EST_MAX_USD ?? 7), until = Date.now() + 100 * 60_000;
    const n = { same: 0, equal: 0, changed: 0, kept: 0, left: 0 }, queue = finalTargets(records, byId, docs.of);
    let stop = false;
    console.log(`최종 신고서로 다시 볼 회사 ${queue.length}곳`);
    const work = async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        const { r, e, rcept } = t;
        if (stop || cost >= max || Date.now() > until) { n.left++; continue; }
        try {
          const before = await excerptOf(e.rcept), after = await excerptOf(rcept);
          if (sameFigures(before, after)) { e.rcept = rcept; n.same++; continue; }
          const next = after ? await ask(r, after, rcept) : undefined, got = next === 'stopped' ? undefined : reread(e, next);
          if (!got) { n.kept++; console.log(`옛 값 유지 ${r.name}: ${after ? '확인 안 됨' : '추정표 없음'}`); continue; }
          if (JSON.stringify([got.est, got.used, got.statement]) === JSON.stringify([e.est, e.used, e.statement])) n.equal++;
          else { n.changed++; console.log(`바뀜 ${r.name}: ${JSON.stringify(e.est)} → ${JSON.stringify(got.est)}`); }
          byId[r.id] = got;
        } catch (err) {
          n.kept++; console.log(`${r.name}: ${String(err).slice(0, 160)}`);
          if (err instanceof Anthropic.APIError && /usage limit/i.test(err.message)) stop = true;
        }
      }
    };
    await Promise.all([1, 2, 3, 4].map(work));
    console.log(`다시 읽기: 숫자 같음 ${n.same}, AI로 읽어 같음 ${n.equal}, 바뀜 ${n.changed}, 옛 값 유지 ${n.kept}, 못 읽음 ${n.left}, 비용 약 $${cost.toFixed(2)}`);
  } else
  for (const { r, rcept } of estimateTargets(records, { v: ESTIMATES_V, byId }, docs.of, today, LIMIT, retry)) {
    try {
      const doc = await fetchDocument(rcept, KEY);
      if (!doc) continue;
      const ex = estimateExcerpt(plain(doc).replace(/&cr;/g, ' '));
      if (!ex) { byId[r.id] = { none: true }; none++; continue; }   // 추정 손익계산서가 없음 (실적치로 공모가 산정)
      const e = await ask(r, ex, rcept);
      if (e === 'stopped') continue;
      byId[r.id] = e ?? { none: true };
      if (e) made++; else none++;
    } catch (err) {
      console.log(`${r.name}: ${err instanceof Anthropic.APIError ? `API ${err.status} ${String(err.message).slice(0, 120)}` : String(err).slice(0, 160)}`);
      if (err instanceof Anthropic.APIError && /usage limit/i.test(err.message)) break;
    }
  }
} else console.log('ANTHROPIC_API_KEY 없음: 추정치 읽기 건너뜀');

// 2) 실제 실적: 사업보고서가 나온 추정 연도의 주요 계정 (AI 없음). 이미 받은 해도 한 달에 한 번 다시 읽어, 회사가 정정한 값을 따라간다
let filled = 0, rechecked = 0;
const fixed: string[] = [];
const accounts = async (corp: string, y: string) => JSON.parse(await fetchText(`https://opendart.fss.or.kr/api/fnlttSinglAcnt.json?crtfc_key=${KEY}&corp_code=${corp}&bsns_year=${y}&reprt_code=11011`, { minIntervalMs: 300 }));
const corpOf = new Map(records.map(r => [r.id, r.corpCode]));
for (const [id, e] of Object.entries(byId)) {
  if (!isEstimate(e) || filled >= ACTUAL_LIMIT) continue;
  const corp = corpOf.get(id);
  if (!corp) continue;
  const had = Object.keys(e.actual);
  for (const y of actualYearsDue(e, today)) {
    try {
      const a = parseKeyAccounts(await accounts(corp, y), e.statement);
      if (a) { e.actual[y] = a; filled++; }
    } catch (err) { console.log(`실적 ${id} ${y}: ${String(err).slice(0, 120)}`); }
  }
  for (const y of recheckToday(id, today) ? had : []) {
    try {
      const next = fresherActual(e.actual[y], parseKeyAccounts(await accounts(corp, y), e.statement), e.statement);
      rechecked++;
      if (next) { fixed.push(`${id} ${y}: 매출 ${e.actual[y].rev} → ${next.rev}, 영업이익 ${e.actual[y].op} → ${next.op}, 순이익 ${e.actual[y].net} → ${next.net}`); e.actual[y] = next; }
    } catch (err) { console.log(`실적 다시 읽기 ${id} ${y}: ${String(err).slice(0, 120)}`); }
  }
}

console.log(`실적 다시 읽기: ${rechecked}건 확인, 바뀐 값 ${fixed.length}건${fixed.map(f => `\n  ${f}`).join('')}`);
const sorted = Object.fromEntries(Object.entries(byId).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: ESTIMATES_V, byId: sorted }) + '\n');
console.log(`추정 vs 실제: 추정치 새로 ${made}곳, 추정 없음 ${none}곳, 실적 채움 ${filled}건, 전체 ${Object.values(sorted).filter(isEstimate).length}곳, 이번 비용 약 $${cost.toFixed(2)}`);
