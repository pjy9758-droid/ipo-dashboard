/** 정책·규제 쟁점 자동 갱신: 하루 한 번 아침 수집에서만. 새 자료가 없으면 AI를 부르지 않는다 (비용 0) */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { isPolicyNews, onePerTopic } from '../src/lib/policy-filter';
import { POLICY_ISSUES, mergePolicy } from '../src/lib/policy-issues';
import { todayKst } from '../src/lib/dates';
import type { NewsItem, PressRelease } from '../src/lib/types';
import { costUsd } from './sources/ai-brief';
import { POLICY_SYSTEM, applyChanges, bodyOf, isMorning, policyPrompt, policySchema, unread, type Doc, type PolicyFile, type RawChange } from './sources/policy-issues';

const FILE = 'data/policy-issues.json', DRY = process.env.POLICY_DRY === '1';
if (!DRY && !process.env.POLICY_FORCE && !isMorning(new Date())) { console.log('정책·규제: 아침 수집이 아니라 건너뜀'); process.exit(0); }
const read = <T>(f: string, or: T): T => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf-8')) as T : or);
const file = read<PolicyFile>(FILE, { seen: [], added: [], updates: {} }), today = todayKst();
const links = read<Record<string, string>>('data/news-links.json', {});
const news = read<NewsItem[]>('data/policy-news.json', []).filter(n => isPolicyNews(n.title));
const lead = new Set(onePerTopic(news).map(n => n.url));   // 주제마다 가장 알찬 기사부터 읽는다
const todo = unread(read<PressRelease[]>('data/press.json', []), [...news].sort((a, b) => Number(lead.has(b.url)) - Number(lead.has(a.url))).map(n => ({ ...n, url: links[n.url] ?? n.url })).filter(n => !/news\.google\.com/.test(n.url)), file.seen, today);
const docs: Doc[] = [];
for (const [i, d] of todo.entries()) {
  try {
    const r = await fetch(d.url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const b = await r.arrayBuffer(), enc = /charset=["']?([\w-]+)/i.exec(`${r.headers.get('content-type')} ${new TextDecoder('latin1').decode(b.slice(0, 2000))}`)?.[1] ?? 'utf-8';
    const text = bodyOf(new TextDecoder(enc).decode(b), d.title); if (text.length < 200) throw new Error(`본문 ${text.length}자`);
    docs.push({ ...d, id: `${i + 1}`, text });
  } catch (e) { console.log(`읽지 못함: ${d.title} (${(e as Error).message})`); }
}
console.log(`정책·규제: 새 자료 ${todo.length}건, 읽은 것 ${docs.length}건`); for (const d of docs) console.log(`  ${d.date} ${d.label} ${d.title} (${d.text.length}자)`);
if (DRY) { for (const d of docs) console.log(`\n### ${d.title}\n${d.text.slice(0, 700)}`); process.exit(0); }
const save = (f: PolicyFile) => writeFileSync(FILE, JSON.stringify({ ...f, checked: today, seen: f.seen.slice(-400) }, null, 1) + '\n');
if (!docs.length) { save(file); process.exit(0); }
if (!process.env.ANTHROPIC_API_KEY) { console.log('ANTHROPIC_API_KEY 없음: 건너뜀'); process.exit(0); }
const res = await new Anthropic().beta.messages.create({
  model: 'claude-opus-5-5', max_tokens: 8000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
  output_config: { effort: 'low', format: jsonSchemaOutputFormat(policySchema as never) },
  system: POLICY_SYSTEM, messages: [{ role: 'user', content: policyPrompt(mergePolicy(POLICY_ISSUES, file), docs, today) }],
} as never) as Anthropic.Beta.BetaMessage;
if (res.stop_reason !== 'end_turn') throw new Error(`멈춤 (${res.stop_reason})`);
const { changes } = JSON.parse(res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('')) as { changes: RawChange[] };
const out = applyChanges(file, POLICY_ISSUES, changes, docs, today);
save({ ...out.file, seen: [...file.seen, ...docs.map(d => d.url)] });
for (const l of out.log) console.log(l);
console.log(`정책·규제: 바뀐 것 ${out.log.filter(l => !l.startsWith('버림')).length}건, 이번 비용 약 $${costUsd(res.usage).toFixed(2)}`);
