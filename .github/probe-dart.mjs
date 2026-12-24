// DART 응답 시간 재기: 순서대로, 그리고 동시에. 키는 출력하지 않는다
import { readFileSync, writeFileSync } from 'node:fs';
const K = process.env.DART_API_KEY, B = 'https://opendart.fss.or.kr/api', out = [];
const say = s => { out.push(s); console.log(s); };
const ipo = JSON.parse(readFileSync('repo/data/ipo.json', 'utf-8')), raw = JSON.parse(readFileSync('repo/data/raw.json', 'utf-8'));
const corps = [...new Set(ipo.filter(r => r.corpCode).map(r => r.corpCode))].slice(0, 60), docs = raw.dart.map(o => o.rceptNo).slice(-24);
const kinds = { 회사목록: c => `${B}/list.json?crtfc_key=${K}&corp_code=${c}&bgn_de=20260101&end_de=20261224&page_count=30`, 개황: c => `${B}/company.json?crtfc_key=${K}&corp_code=${c}`, 신고서: (c, i) => `${B}/document.xml?crtfc_key=${K}&rcept_no=${docs[i % docs.length]}` };
const one = async u => { const t = Date.now(); try { const r = await fetch(u, { signal: AbortSignal.timeout(60000) }); const h = Date.now() - t; const b = await r.arrayBuffer(); return { ms: Date.now() - t, h, st: r.status, n: b.byteLength }; } catch (e) { return { ms: Date.now() - t, h: -1, st: String(e.name), n: 0 }; } };
const sum = (name, xs, wall) => { const m = xs.map(x => x.ms).sort((a, b) => a - b); say(`${name}: ${xs.length}건 전체 ${(wall / 1000).toFixed(1)}초, 한 건 최소 ${m[0]} 중간 ${m[m.length >> 1]} 최대 ${m.at(-1)}ms, 첫응답 중간 ${xs.map(x => x.h).sort((a, b) => a - b)[xs.length >> 1]}ms, 상태 ${[...new Set(xs.map(x => x.st))]}, 크기 중간 ${xs.map(x => x.n).sort((a, b) => a - b)[xs.length >> 1]}`); };
say(new Date().toISOString());
let at = 0;
for (const [k, f] of Object.entries(kinds)) { const t = Date.now(), xs = []; for (let i = 0; i < 8 && Date.now() - t < 60000; i++) xs.push(await one(f(corps[at++ % 60], i))); sum(`${k} 순서대로`, xs, Date.now() - t); }
for (const n of [4, 8]) for (const k of ['회사목록', '신고서']) { const t = Date.now(), q = Array.from({ length: 24 }, (_, i) => i), xs = []; await Promise.all(Array.from({ length: n }, async () => { while (q.length && Date.now() - t < 60000) { const i = q.shift(); xs.push(await one(kinds[k](corps[at++ % 60], i))); } })); sum(`${k} 동시 ${n}`, xs, Date.now() - t); }
writeFileSync('out/dart-speed.txt', out.join('\n') + '\n');
