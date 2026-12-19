/** Claude 시험: 최근 공모 10곳의 기업 한눈 요약 · 테마 · 정정 변경점을 out/ai-test 에 쓴다 (사이트에는 아직 안 씀) */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import type { IpoRecord } from '../src/lib/types';
import { THEMES } from '../src/lib/themes';
import { fetchDocument } from './sources/dart';
import { plain } from './sources/dart-terms';
import { aiExcerpts, evidenceFound, costUsd, briefSchema } from './sources/ai-brief';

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

const SYSTEM = `당신은 한국 IPO 공시를 읽고 IPO 업무 담당자를 위한 짧은 요약을 쓰는 분석가입니다.
규칙:
- 주어진 증권신고서 발췌문에 있는 내용만 씁니다. 발췌문에 없는 숫자나 사실은 쓰지 않습니다.
- 각 *_evidence 와 risks[].evidence 에는 발췌문에서 그대로 복사한 짧은 구절(40자 이내)을 넣습니다. 고쳐 쓰지 않습니다.
- summary: 무엇을 만들거나 파는 회사인지 2문장 이내. 홍보 문구는 빼고 사실만.
- valuation_note: 공모가를 어떤 방법·비교회사·배수·할인율로 정했는지 1~2문장. 발췌문에 없으면 "발췌문에서 확인 불가".
- risks: 이 회사에 고유한 위험 3개 (경기 변동 같은 일반론은 뺍니다).
- themes: 주어진 목록에서 이 회사의 주력 사업에 맞는 것만 0~3개. 부수 사업이나 고객사 업종으로 고르지 않습니다. 맞는 것이 없으면 빈 배열.
- amendment: 정정 전·후 표가 있으면 공모 조건(희망공모가, 주식 수, 일정, 비교회사, 배수 등) 중 바뀐 것만 items에 쓰고 note에 한 줄 요약. 단순 문구·기재 오류 정정은 빼고, 정정표가 없거나 바뀐 공모 조건이 없으면 changed=false.
- 투자 권유나 전망은 쓰지 않습니다. 문체는 "~한다/~이다".`;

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
  const facts = { 회사: r.name, 시장: r.market, 희망공모가: [r.offer.priceBandLow, r.offer.priceBandHigh], 확정공모가: r.offer.finalPrice ?? null,
    밸류에이션_파싱값: r.offer.valuation ?? null };
  const source = [ex.amendment, ex.business, ex.risk, ex.valuation].filter(Boolean).join('\n');
  const user = `회사 기본 정보 (사이트가 이미 가진 값):\n${JSON.stringify(facts)}\n\n테마 목록: ${THEMES.join(', ')}\n\n`
    + `<정정표>\n${ex.amendment ?? '(없음: 최초 신고서)'}\n</정정표>\n<사업의_내용>\n${ex.business ?? '(못 찾음)'}\n</사업의_내용>\n`
    + `<투자위험요소>\n${ex.risk ?? '(못 찾음)'}\n</투자위험요소>\n<공모가격_산정>\n${ex.valuation ?? '(못 찾음)'}\n</공모가격_산정>`;
  try {
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'medium', format: jsonSchemaOutputFormat(briefSchema(THEMES) as never) },
      system: SYSTEM, messages: [{ role: 'user', content: user }],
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
