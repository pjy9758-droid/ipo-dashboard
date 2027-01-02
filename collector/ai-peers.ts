/** 공모 기업의 증권신고서를 Claude가 읽고 유사기업(신고서 비교회사·비슷한 상장사·비슷한 IPO 딜)을 data/ai-peers.json 에 쌓는다 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { IpoRecord } from '../src/lib/types';
import type { AiPeersFile } from '../src/lib/ai-peers';
import { todayKst } from '../src/lib/dates';
import { fetchDocument } from './sources/dart';
import { plain } from './sources/dart-terms';
import { aiExcerpts, costUsd, briefDoc } from './sources/ai-brief';
import type { ListedCorp } from './sources/corp-list';
import { peerPool, poolText, peersSchema, peersPrompt, checkPeers, toPeers, peersTargets, PEERS_SYSTEM, type PeersOutput } from './sources/ai-peers';

const MODEL = 'claude-opus-5-5';
const V = 1;
const LIMIT = Number(process.env.AI_PEERS_LIMIT ?? 12);   // 한 번에 새로 만들 최대 건수 (건당 약 $0.17)
const today = todayKst();
const FROM = process.env.AI_PEERS_FROM ?? `${Number(today.slice(0, 4)) - 1}-01-01`;   // 기본: 작년 1월부터
const KEY = process.env.DART_API_KEY;
if (!KEY || !process.env.ANTHROPIC_API_KEY) { console.log('DART_API_KEY 또는 ANTHROPIC_API_KEY 없음: 유사기업 건너뜀'); process.exit(0); }
if (!existsSync('data/corp-list.json')) { console.log('상장사 목록 없음: 유사기업 건너뜀'); process.exit(0); }

const file = 'data/ai-peers.json';
const records: IpoRecord[] = JSON.parse(readFileSync('data/ipo.json', 'utf-8'));
const raw = JSON.parse(readFileSync('data/raw.json', 'utf-8')) as { dart: { corpCode: string; rceptNo: string }[] };
const disclosures: Record<string, { rceptNo: string; title: string }[]> = existsSync('data/disclosures.json') ? JSON.parse(readFileSync('data/disclosures.json', 'utf-8')) : {};
const themes: { byId: Record<string, { s?: string }> } = existsSync('data/themes.json') ? JSON.parse(readFileSync('data/themes.json', 'utf-8')) : { byId: {} };
const corps: ListedCorp[] = JSON.parse(readFileSync('data/corp-list.json', 'utf-8'));
const first = new Map(raw.dart.map(d => [d.corpCode, d.rceptNo]));
const prev: AiPeersFile = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : { v: V, byId: {} };
const byId = prev.v === V ? { ...prev.byId } : {};

const pool = peerPool(records, themes.byId, today);
// 후보 목록은 모든 회사에 같으므로 시스템 프롬프트에 두고 캐시한다
const system = [{ type: 'text', text: `${PEERS_SYSTEM}\n\n<상장_후보>\n회사 | 시장 | 업종 | 주요제품\n${poolText(pool, corps)}\n</상장_후보>`, cache_control: { type: 'ephemeral' } }];
const targets = peersTargets(records, byId, r => {
  const init = r.corpCode ? first.get(r.corpCode) : undefined;
  return init ? briefDoc(disclosures[r.id], init) : undefined;
}, LIMIT, FROM);

const client = new Anthropic();
let total = 0, made = 0;
for (const { r, rcept } of targets) {
  try {
    const doc = await fetchDocument(rcept, KEY);
    if (!doc) continue;
    // 비교회사 표가 공모가 산정 구간 뒤쪽에 있어 길게 읽는다
    const ex = aiExcerpts(plain(doc).replace(/&cr;/g, ' '), { valMax: 40000 });
    if (!ex.business && !ex.valuation) { console.log(`${r.name}: 사업 내용·공모가 산정 구간을 못 찾음, 건너뜀`); continue; }
    const { user, source } = peersPrompt(r, ex);
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'medium', format: jsonSchemaOutputFormat(peersSchema() as never) },
      system, messages: [{ role: 'user', content: user }],
    } as never) as Anthropic.Beta.BetaMessage;
    total += costUsd(res.usage);
    if (res.stop_reason !== 'end_turn') { console.log(`${r.name}: 멈춤 (${res.stop_reason})`); continue; }
    const out = JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as PeersOutput;
    byId[r.id] = toPeers(checkPeers(out, pool, source, r.id, corps, r.name), rcept, today, res.model, source);
    made++;
    console.log(`${r.name}: ${res.usage.input_tokens} in (+${res.usage.cache_read_input_tokens ?? 0} cached) / ${res.usage.output_tokens} out`);
  } catch (e) {
    console.log(`${r.name}: ${e instanceof Anthropic.APIError ? `API ${e.status} ${String(e.message).slice(0, 300)}` : String(e).slice(0, 160)}`);
  }
}
const sorted = Object.fromEntries(Object.entries(byId).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: V, byId: sorted }) + '\n');
console.log(`유사기업: 새로 ${made}곳 (대상 ${targets.length}곳), 전체 ${Object.keys(sorted).length}곳, 이번 비용 약 $${total.toFixed(2)}`);
