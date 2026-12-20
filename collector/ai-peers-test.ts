/** Claude 유사기업 시험: 최근 공모 10곳의 신고서 비교회사와 유사 IPO 딜 5곳을 out/ai-peers 에 쓴다 (사이트에는 안 씀) */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { IpoRecord } from '../src/lib/types';
import { todayKst } from '../src/lib/dates';
import { fetchDocument } from './sources/dart';
import { plain } from './sources/dart-terms';
import { aiExcerpts, costUsd, briefDoc } from './sources/ai-brief';
import { peerPool, poolText, peersSchema, peersPrompt, checkPeers, PEERS_SYSTEM, type PeersOutput } from './sources/ai-peers';

const N = 10;
const MODEL = 'claude-opus-5-5';
const key = process.env.DART_API_KEY;
if (!key || !process.env.ANTHROPIC_API_KEY) throw new Error('DART_API_KEY and ANTHROPIC_API_KEY are required');

const records: IpoRecord[] = JSON.parse(readFileSync('data/ipo.json', 'utf-8'));
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as { dart: { corpCode: string; rceptNo: string }[] };
const disclosures: Record<string, { rceptNo: string; title: string }[]> = existsSync('data/disclosures.json') ? JSON.parse(readFileSync('data/disclosures.json', 'utf-8')) : {};
const themes: { byId: Record<string, { s?: string }> } = existsSync('data/themes.json') ? JSON.parse(readFileSync('data/themes.json', 'utf-8')) : { byId: {} };
const first = new Map(raw.dart.map(d => [d.corpCode, d.rceptNo]));
const today = todayKst();
const pool = peerPool(records, themes.byId, today);
// 후보 목록은 10곳 모두 같으므로 시스템 프롬프트에 두고 캐시한다
const system = [{ type: 'text', text: `${PEERS_SYSTEM}\n\n<상장_후보>\nid | 회사 | 상장연도 | 업종 | 사업\n${poolText(pool)}\n</상장_후보>`, cache_control: { type: 'ephemeral' } }];

const picks = records
  .filter(r => r.listingType === 'general' && r.corpCode && first.has(r.corpCode))
  .sort((a, b) => (b.dates.registrationFiled ?? '').localeCompare(a.dates.registrationFiled ?? ''))
  .slice(0, N);

const client = new Anthropic();
const results: Record<string, unknown>[] = [];
let total = 0;
for (const r of picks) {
  const rcept = briefDoc(disclosures[r.id], first.get(r.corpCode!)!);
  const doc = await fetchDocument(rcept, key);
  if (!doc) { results.push({ id: r.id, name: r.name, error: 'document not available' }); continue; }
  const ex = aiExcerpts(plain(doc).replace(/&cr;/g, ' '));
  const { user, source } = peersPrompt(r, ex);
  try {
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'medium', format: jsonSchemaOutputFormat(peersSchema() as never) },
      system, messages: [{ role: 'user', content: user }],
    } as never) as Anthropic.Beta.BetaMessage;
    if (res.stop_reason === 'refusal') { results.push({ id: r.id, name: r.name, error: 'refusal' }); continue; }
    const out = JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as PeersOutput;
    const cost = costUsd(res.usage); total += cost;
    results.push({ id: r.id, name: r.name, rcept, sections: Object.keys(ex), ...checkPeers(out, pool, source, r.id),
      model: res.model, usage: res.usage, costUsd: +cost.toFixed(4), stop: res.stop_reason });
    console.log(`${r.name}: ${res.usage.input_tokens} in (+${res.usage.cache_read_input_tokens ?? 0} cached) / ${res.usage.output_tokens} out, $${cost.toFixed(3)}`);
  } catch (e) {
    const msg = e instanceof Anthropic.APIError ? `API ${e.status}: ${e.message}` : String(e);
    results.push({ id: r.id, name: r.name, error: msg.slice(0, 300) });
    console.log(`${r.name}: ${msg.slice(0, 200)}`);
  }
}

mkdirSync('out/ai-peers', { recursive: true });
writeFileSync('out/ai-peers/results.json', JSON.stringify({ model: MODEL, poolSize: pool.length, totalUsd: +total.toFixed(4), results }, null, 2));
console.log(`pool ${pool.length} companies, total $${total.toFixed(3)} for ${results.length} companies`);
