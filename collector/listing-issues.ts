/** 상장까지 있었던 이슈와 조치를 증권신고서에서 Claude가 뽑아 data/listing-issues.json 에 쌓는다 (근거 문장이 원문에 있는 것만) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { IpoRecord } from '../src/lib/types';
import { fetchDocument } from './sources/dart';
import { finalDocs } from './final-docs';
import { todayKst } from '../src/lib/dates';
import { riskSectionLines } from './sources/risks';
import { costUsd } from './sources/ai-brief';
import { ISSUES_SYSTEM, ISSUES_V, issuesSchema, looksLikeIssue, updateIssues, type IssuesFile, type RawIssue } from './sources/listing-issues';

const KEY = process.env.DART_API_KEY;
if (!KEY || !process.env.ANTHROPIC_API_KEY) { console.log('DART_API_KEY 또는 ANTHROPIC_API_KEY 없음: 상장 이슈 건너뜀'); process.exit(0); }
const json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const file = 'data/listing-issues.json';
const first = new Map((json('data/raw.json').dart as { corpCode: string; rceptNo: string }[]).map(d => [d.corpCode, d.rceptNo]));   // AI 비용이 드는 작업은 보충 목록을 쓰지 않는다
const client = new Anthropic();
const write = (f: IssuesFile) => writeFileSync(file, JSON.stringify({ v: f.v, byId: Object.fromEntries(Object.entries(f.byId).sort(([a], [b]) => a.localeCompare(b))) }) + '\n');
// 신고서 원문을 받는 데 1분씩 걸리는 날이 있다: 받아 둔 위험 요약(data/risk-text)에 해당 글이 보이는 회사부터 읽는다
const likely = (r: IpoRecord) => { const f = `data/risk-text/${r.id}.json`; return existsSync(f) && looksLikeIssue(readFileSync(f, 'utf-8')); };
const records = (json('data/ipo.json') as IpoRecord[]).map(r => [r, likely(r) ? 0 : 1] as const).sort((a, b) => a[1] - b[1]).map(x => x[0]);
const out = await updateIssues(records, existsSync(file) ? json(file) as IssuesFile : { v: ISSUES_V, byId: {} }, finalDocs(records, first, todayKst()).of,
  async no => { const xml = await fetchDocument(no, KEY); return xml ? riskSectionLines(xml) : undefined; },
  async (r, ex) => {
    const res = await client.beta.messages.create({
      model: 'claude-opus-5-5', max_tokens: 6000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'low', format: jsonSchemaOutputFormat(issuesSchema as never) },
      system: ISSUES_SYSTEM, messages: [{ role: 'user', content: `회사: ${r.name}\n\n<원문>\n${ex}\n</원문>` }],
    } as never) as Anthropic.Beta.BetaMessage;
    if (res.stop_reason !== 'end_turn') throw new Error(`멈춤 (${res.stop_reason})`);
    return { issues: (JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as { issues: RawIssue[] }).issues, usd: costUsd(res.usage) };
  }, { limit: Number(process.env.ISSUES_LIMIT ?? 20), usd: Number(process.env.ISSUES_USD ?? 0.2), until: Date.now() + Number(process.env.ISSUES_MIN ?? 10) * 60_000, save: write });
write(out);
const byId = out.byId;
console.log(`상장 이슈: ${Object.values(byId).filter(x => x.list.length).length}곳 (읽은 회사 ${Object.keys(byId).length}곳), 이번 비용 약 $${out.usd.toFixed(2)}`);
