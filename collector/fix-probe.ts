import { mkdirSync, writeFileSync } from 'node:fs'; import { fetchDocument } from './sources/dart';
mkdirSync('out', { recursive: true });
for (const no of ['20261231000330', '20261221000229']) { const t = await (fetchDocument as any)(process.env.DART_API_KEY!, no); writeFileSync(`out/${no}.xml`, typeof t === 'string' ? t : JSON.stringify(t)); }
