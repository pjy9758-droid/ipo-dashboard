import { mkdirSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import { fetchDartList, fetchDocument } from './sources/dart';
mkdirSync('out', { recursive: true }); const K = process.env.DART_API_KEY!;
writeFileSync('out/list.json', JSON.stringify(await fetchDartList('2025-01-01', '2027-01-01', K)));
for (const no of process.env.NOS!.split(',')) writeFileSync(`out/${no}.gz`, gzipSync((await fetchDocument(no, K)) ?? ''));
