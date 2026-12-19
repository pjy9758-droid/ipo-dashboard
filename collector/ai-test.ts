/** Claude 시험: 최근 공모 10곳의 기업 한눈 요약 · 테마 · 정정 변경점을 out/ai-test 에 쓴다 (사이트에는 아직 안 씀) */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { IpoRecord } from '../src/lib/types';
import { THEMES } from '../src/lib/themes';
import { fetchDocument } from './sources/dart';
import { plain } from './sources/dart-terms';
import { aiExcerpts, evidenceFound, costUsd, briefSchema, briefPrompt, BRIEF_SYSTEM } from './sources/ai-brief';

const N = 10;
const MODEL = 'claude-opus-5-5';
const key = process.env.DART_API_KEY;
if (!key || !process.env.ANTHROPIC_API_KEY) throw new Error('DART_API_KEY and ANTHROPIC_API_KEY are required');

const records: IpoRecord[] = JSON.parse(readFileSync('data/ipo.json', 'utf-8'));
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8'));
const disclosures: Record<string, { rceptNo: string; title: string }[]> = JSON.parse(readFileSync('data/disclosures.json', 'utf-8'));
const dart = new Map<string, { rceptNo: string }>(raw.dart.map((d: { corpCode: string; rceptNo: string }) => [d.corpCode, d]));

const picks = records
  .filter(r => r.listingType === 'general' && r.corpCode && dart.has(r.corpCode))
  .sort((a, b) => (b.dates.registrationFiled ?? '').localeCompare(a.dates.registrationFiled ?? ''))
  .slice(0, N);



const client = new Anthropic();
const results: unknown[] = [];
let total = 0;

for (const r of picks) {
  const d = dart.get(r.corpCode!)!;
  const amend = (disclosures[r.id] ?? []).find(x => /^\[기재정정\]증권신고서/.test(x.title.replace(/\s/g, '')));
  const rcept = amend?.rceptNo ?? d.rceptNo;
  const doc = await fetchDocument(rcept, key);
  if (!doc) { results.push({ id: r.id, name: r.name, error: 'document not available' }); continue; }
  const ex = aiExcerpts(plain(doc).replace(/&cr;/g, ' '));
  const { user, source } = briefPrompt(r, ex, THEMES);
  try {
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'medium', format: jsonSchemaOutputFormat(briefSchema(THEMES) as never) },
      system: BRIEF_SYSTEM, messages: [{ role: 'user', content: user }],
    } as never) as Anthropic.Beta.BetaMessage;
    if (res.stop_reason === 'refusal') { results.push({ id: r.id, name: r.name, error: 'refusal' }); continue; }
    const text = res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('');
    const brief = JSON.parse(text);
    const cost = costUsd(res.usage);
    total += cost;
    const check = {
      summary: evidenceFound(brief.summary_evidence, source),
      valuation: evidenceFound(brief.valuation_evidence, source),
      risks: brief.risks.map((x: { evidence: string }) => evidenceFound(x.evidence, source)),
    };
    results.push({ id: r.id, name: r.name, rcept, sections: Object.keys(ex), chars: source.length, brief, check,
      model: res.model, usage: res.usage, costUsd: +cost.toFixed(4), stop: res.stop_reason });
    console.log(`${r.name}: ${res.usage.input_tokens} in / ${res.usage.output_tokens} out, $${cost.toFixed(3)}`);
  } catch (e) {
    const msg = e instanceof Anthropic.APIError ? `API ${e.status}: ${e.message}` : String(e);
    results.push({ id: r.id, name: r.name, error: msg.slice(0, 300) });
    console.log(`${r.name}: ${msg.slice(0, 200)}`);
  }
}

mkdirSync('out/ai-test', { recursive: true });
writeFileSync('out/ai-test/results.json', JSON.stringify({ model: MODEL, totalUsd: +total.toFixed(4), results }, null, 2));
console.log(`total $${total.toFixed(3)} for ${results.length} companies`);
