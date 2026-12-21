/** 최근 공모 기업의 증권신고서를 Claude가 읽고 한눈 요약·테마·정정 변경점을 data/ai-briefs.json 에 쌓는다 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { IpoRecord } from '../src/lib/types';
import type { AiBriefsFile } from '../src/lib/ai-brief';
import { THEMES } from '../src/lib/themes';
import { todayKst } from '../src/lib/dates';
import { fetchDocument } from './sources/dart';
import { plain } from './sources/dart-terms';
import { aiExcerpts, costUsd, briefSchema, briefDoc, briefTargets, toBrief, briefPrompt, BRIEF_SYSTEM, type BriefOutput } from './sources/ai-brief';

const MODEL = 'claude-opus-5-5';
const V = 1;
const LIMIT = Number(process.env.AI_LIMIT ?? 12);   // 한 번 수집에서 새로 만들 최대 건수 (건당 약 $0.25)
const KEY = process.env.DART_API_KEY;
if (!KEY || !process.env.ANTHROPIC_API_KEY) { console.log('DART_API_KEY 또는 ANTHROPIC_API_KEY 없음: AI 요약 건너뜀'); process.exit(0); }

const file = 'data/ai-briefs.json';
const records: IpoRecord[] = JSON.parse(readFileSync('data/ipo.json', 'utf-8'));
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as { dart: { corpCode: string; rceptNo: string }[] };
const disclosures: Record<string, { rceptNo: string; title: string }[]> = existsSync('data/disclosures.json') ? JSON.parse(readFileSync('data/disclosures.json', 'utf-8')) : {};
const first = new Map(raw.dart.map(d => [d.corpCode, d.rceptNo]));   // AI 비용이 드는 작업은 보충 목록을 쓰지 않는다
const prev: AiBriefsFile = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { v: V, byId: {} };
const byId = prev.v === V ? { ...prev.byId } : {};

const today = todayKst();
const targets = briefTargets(records, byId, today, r => {
  const init = r.corpCode ? first.get(r.corpCode) : undefined;
  return init ? briefDoc(disclosures[r.id], init) : undefined;
}, LIMIT);

const client = new Anthropic();
let total = 0, made = 0;
for (const { r, rcept } of targets) {
  try {
    const doc = await fetchDocument(rcept, KEY);
    if (!doc) continue;
    const ex = aiExcerpts(plain(doc).replace(/&cr;/g, ' '));
    if (!ex.business && !ex.valuation) { console.log(`${r.name}: 사업 내용·공모가 산정 구간을 못 찾음, 건너뜀`); continue; }
    const { user, source } = briefPrompt(r, ex, THEMES);
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'medium', format: jsonSchemaOutputFormat(briefSchema(THEMES) as never) },
      system: BRIEF_SYSTEM, messages: [{ role: 'user', content: user }],
    } as never) as Anthropic.Beta.BetaMessage;
    total += costUsd(res.usage);
    if (res.stop_reason !== 'end_turn') { console.log(`${r.name}: 멈춤 (${res.stop_reason})`); continue; }
    const out = JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as BriefOutput;
    byId[r.id] = toBrief(out, source, rcept, today, res.model);
    made++;
    console.log(`${r.name}: ${res.usage.input_tokens} in / ${res.usage.output_tokens} out`);
  } catch (e) {
    console.log(`${r.name}: ${e instanceof Anthropic.APIError ? `API ${e.status}` : String(e).slice(0, 160)}`);
  }
}
const sorted = Object.fromEntries(Object.entries(byId).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: V, byId: sorted }) + '\n');
console.log(`AI 요약: 새로 ${made}곳 (대상 ${targets.length}곳), 전체 ${Object.keys(sorted).length}곳, 이번 비용 약 $${total.toFixed(2)}`);
