/** 고른 회사(AI_PEERS_IDS)의 신고서 비교회사와 배수만 마지막 신고서로 다시 읽는다. 손으로만 실행 (한 곳에 약 $0.12) */
import { readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { IpoRecord } from '../src/lib/types';
import type { AiPeersFile } from '../src/lib/ai-peers';
import { todayKst } from '../src/lib/dates';
import { correctedBody, fetchDocument } from './sources/dart';
import { plain } from './sources/dart-terms';
import { aiExcerpts, costUsd } from './sources/ai-brief';
import { firstFilings, loadCorpFill } from './sources/corp-fill';
import { DISCLOSED_SYSTEM, disclosedSchema, mergeDisclosed, type PeersOutput } from './sources/ai-peers';
import { finalDocs } from './final-docs';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const file = 'data/ai-peers.json', today = todayKst(), MAX = Number(process.env.AI_PEERS_MAX_USD ?? 12);
const KEY = process.env.DART_API_KEY, queue = (process.env.AI_PEERS_IDS ?? '').split(/[\s,]+/).filter(Boolean);
if (!KEY || !process.env.ANTHROPIC_API_KEY || !queue.length) { console.log('열쇠나 회사 번호 없음: 건너뜀'); process.exit(0); }
const records = json('data/ipo.json') as IpoRecord[], prev = json(file) as AiPeersFile, by = new Map(records.map(r => [r.id, r]));
const docs = finalDocs(records, firstFilings(json('data/raw.json').dart, loadCorpFill()), today), client = new Anthropic();
let cost = 0, made = 0;
const kept: string[] = [];

async function one(id: string): Promise<string | undefined> {
  const r = by.get(id), old = prev.byId[id], no = r?.corpCode ? docs.of(r.corpCode) : undefined;
  if (!r || !old || !no || no === old.rcept) return '문서 없음 또는 같은 문서';
  if (cost >= MAX) return '비용 한도';
  const doc = await fetchDocument(no, KEY!);
  const source = doc && aiExcerpts(plain(correctedBody(doc)).replace(/&cr;/g, ' '), { valMax: 40000 }).valuation;
  if (!source) return '산정 구간 없음';
  const res = await client.beta.messages.create({
    model: 'claude-opus-5-5', max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'medium', format: jsonSchemaOutputFormat(disclosedSchema() as never) },
    system: DISCLOSED_SYSTEM, messages: [{ role: 'user', content: `회사: ${r.name}\n\n<공모가격_산정>\n${source}\n</공모가격_산정>` }],
  } as never) as Anthropic.Beta.BetaMessage;
  cost += costUsd(res.usage);
  if (res.stop_reason !== 'end_turn') return `멈춤 ${res.stop_reason}`;
  const out = JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as PeersOutput['disclosed'];
  const next = mergeDisclosed(old, out, source, no, today, res.model);
  if (!next) return '근거 확인 안 됨';
  prev.byId[id] = next; made++;
}

await Promise.all([0, 1, 2, 3].map(async () => {
  for (let id; (id = queue.shift());) {
    const why = await one(id).catch(e => (e instanceof Anthropic.APIError ? `API ${e.status}` : String(e).slice(0, 80)));
    if (why) kept.push(`${by.get(id)?.name ?? id}(${why})`);
  }
}));
writeFileSync(file, JSON.stringify(prev) + '\n');
console.log(`비교회사 다시 읽기: ${made}곳 바꿈, 그대로 ${kept.length}곳 ${kept.join(', ')}, 비용 약 $${cost.toFixed(2)}`);
