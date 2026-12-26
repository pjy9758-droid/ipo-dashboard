/** 회사가 하는 사업을 증권신고서에서 Claude가 키워드별로 정리해 data/business.json 에 쌓는다 (근거 구절이 원문에 있는 것만) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { loadRecords, loadDisclosures } from '../src/lib/data';
import { todayKst } from '../src/lib/dates';
import type { BizFile } from '../src/lib/business';
import { fetchDocument } from './sources/dart';
import { plain } from './sources/dart-terms';
import { briefDoc, costUsd } from './sources/ai-brief';
import { BIZ_SYSTEM, BIZ_V, bizSchema, updateBiz, type RawBiz } from './sources/business-detail';

const KEY = process.env.DART_API_KEY;
if (!KEY || !process.env.ANTHROPIC_API_KEY) { console.log('DART_API_KEY 또는 ANTHROPIC_API_KEY 없음: 사업 내용 건너뜀'); process.exit(0); }
const json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const file = 'data/business.json';
const first = new Map((json('data/raw.json').dart as { corpCode: string; rceptNo: string }[]).map(d => [d.corpCode, d.rceptNo]));   // AI 비용이 드는 작업은 보충 목록을 쓰지 않는다
const disclosures = loadDisclosures();
const client = new Anthropic();
const write = (f: BizFile) => writeFileSync(file, JSON.stringify({ v: f.v, byId: Object.fromEntries(Object.entries(f.byId).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
const out = await updateBiz(loadRecords(), existsSync(file) ? json(file) as BizFile : { v: BIZ_V, byId: {} }, {
  doc: r => { if (r.merger?.rcept) return r.merger.rcept; const init = r.corpCode ? first.get(r.corpCode) : undefined; return init && briefDoc(disclosures[r.id], init); },
  text: async no => { const xml = await fetchDocument(no, KEY); return xml ? plain(xml) : undefined; },
}, async (r, ex) => {
  const res = await client.beta.messages.create({
    model: 'claude-opus-5-5', max_tokens: 8000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low', format: jsonSchemaOutputFormat(bizSchema as never) },
    system: BIZ_SYSTEM, messages: [{ role: 'user', content: `회사: ${r.name}\n\n<원문>\n${ex}\n</원문>` }],
  } as never) as Anthropic.Beta.BetaMessage;
  if (res.stop_reason !== 'end_turn') throw new Error(`멈춤 (${res.stop_reason})`);
  return { items: (JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as { items: RawBiz[] }).items, usd: costUsd(res.usage) };
}, { limit: Number(process.env.BIZ_LIMIT ?? 12), usd: Number(process.env.BIZ_USD ?? 1.5), today: todayKst(), lanes: 4, until: Date.now() + Number(process.env.BIZ_MIN ?? 10) * 60_000, save: write });
write(out);
console.log(`사업 내용: 새로 ${out.made}곳, 전체 ${Object.values(out.byId).filter(x => x.list.length).length}곳, 이번 비용 약 $${out.usd.toFixed(2)}`);
