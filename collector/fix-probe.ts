import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fetchDocument } from './sources/dart';
const KEY = process.env.DART_API_KEY!; mkdirSync('out', { recursive: true });
const nos = [...new Set((JSON.parse(readFileSync('collector/fixlist.json', 'utf-8')) as { full?: string; terms?: string }[]).flatMap(x => [x.full, x.terms]).filter((x): x is string => !!x))];
await Promise.all(Array.from({ length: 5 }, async () => { for (let n = nos.shift(); n; n = nos.shift()) { try { writeFileSync(`out/${n}.gz`, gzipSync((await fetchDocument(n, KEY)) ?? '')); } catch (e) { console.log(n, String(e).slice(0, 80)); } } }));
