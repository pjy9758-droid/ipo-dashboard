/** 정책·규제 쟁점 자동 갱신: 하루 한 번 아침 수집에서만. 새 자료가 없으면 AI를 부르지 않는다 (비용 0) */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { POLICY_ISSUES, mergePolicy } from '../src/lib/policy-issues';
import { todayKst } from '../src/lib/dates';
import type { NewsItem, PressRelease } from '../src/lib/types';
import { FEEDS } from './sources/news-links';
import { costUsd } from './sources/ai-brief';
import { FSS_LISTS, POLICY_SYSTEM, applyChanges, bodyOf, fssPress, isMorning, policyPrompt, policySchema, ruleNews, unread, type Doc, type PolicyFile, type RawChange } from './sources/policy-issues';

const FILE = 'data/policy-issues.json', DRY = process.env.POLICY_DRY === '1';
if (!DRY && !process.env.POLICY_FORCE && !isMorning(new Date())) { console.log('정책·규제: 아침 수집이 아니라 건너뜀'); process.exit(0); }
const read = <T>(f: string, or: T): T => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf-8')) as T : or);
const file = read<PolicyFile>(FILE, { seen: [], added: [], updates: {} }), today = todayKst();
const get = async (u: string) => {
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const b = await r.arrayBuffer(), enc = /(?:charset|encoding)=["']?([\w-]+)/i.exec(`${r.headers.get('content-type')} ${new TextDecoder('latin1').decode(b.slice(0, 2000))}`)?.[1] ?? 'utf-8';
  return new TextDecoder(enc).decode(b);
};
const news = (await Promise.all(FEEDS.map(async u => { try { return ruleNews(await get(u), u); } catch (e) { console.log(`rss 건너뜀: ${u} (${(e as Error).message})`); return [] as NewsItem[]; } }))).flat().sort((a, b) => b.published.localeCompare(a.published));
const fss = (await Promise.all(FSS_LISTS.map(async u => { try { return fssPress(await get(u)); } catch (e) { console.log(`금감원 목록 건너뜀 (${(e as Error).message})`); return []; } }))).flat();
const todo = unread([...read<PressRelease[]>('data/press.json', []), ...fss], news, file.seen, today, file.wait);
const docs: Doc[] = [];
for (const [i, d] of todo.entries()) {
  try {
    const text = bodyOf(await get(d.url), d.title); if (text.length < 200) throw new Error(`본문 ${text.length}자`);
    docs.push({ ...d, id: `${i + 1}`, text });
  } catch (e) { console.log(`읽지 못함: ${d.title} (${(e as Error).message})`); }
}
console.log(`정책·규제: 금감원 ${fss.length}건, 제도 기사 ${news.length}건, 새 자료 ${todo.length}건, 읽은 것 ${docs.length}건`); for (const d of docs) console.log(`  ${d.date} ${d.label} ${d.title} (${d.text.length}자)`);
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
