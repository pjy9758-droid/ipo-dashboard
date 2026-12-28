/** 회사가 어느 상장 트랙인지 증권신고서에서 스스로 밝힌 문장을 data/track-basis.json 에 쌓는다 (AI 없음) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IpoRecord } from '../src/lib/types';
import { firstFilings, loadCorpFill, withCorpFill } from './sources/corp-fill';
import { fetchDocument } from './sources/dart';
import { finalDocs } from './final-docs';
import { todayKst } from '../src/lib/dates';
import { updateTrackBasis, TRACK_V, type TrackFile } from './sources/track-basis';

const KEY = process.env.DART_API_KEY;
if (!KEY) { console.log('DART_API_KEY 없음: 트랙 근거 건너뜀'); process.exit(0); }
const json = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));
const file = 'data/track-basis.json', fill = loadCorpFill();
const recs = withCorpFill(json('data/ipo.json') as IpoRecord[], fill), docs = finalDocs(recs.filter(r => r.listingType === 'general'), firstFilings(json('data/raw.json').dart, fill), todayKst());
const prev: TrackFile = existsSync(file) ? json(file) : { v: TRACK_V, byId: {} };
const out = await updateTrackBasis(recs, { ...prev, byId: docs.stale('track', prev.byId) }, docs.of, async n => { const d = await fetchDocument(n, KEY); docs.saw(n); return d; }, Number(process.env.TRACK_LIMIT ?? 40));
const byId = Object.fromEntries(Object.entries(docs.settle('track', prev.byId, out.byId)).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(file, JSON.stringify({ v: out.v, byId }) + '\n');
console.log(`트랙 근거 문장: ${Object.values(byId).filter(x => 't' in x).length}곳 (읽었지만 특례 문장이 없는 곳 ${Object.values(byId).filter(x => 'none' in x).length}곳)`);
