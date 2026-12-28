/** 받아 둔 원본(data/raw.json)으로 회사 목록을 다시 만든다. 오래 돈 수집이 옛 코드로 만든 목록을 올리지 않도록, 커밋 직전에 최신 코드로 돌린다 */
import { readFileSync, writeFileSync } from 'node:fs';
import { mergeSources } from './merge';
import { loadCorpFill } from './sources/corp-fill';
import { loadBandFill } from './sources/band-fill';
import { moveIds } from './sources/id-moves';

const json = (v: unknown) => JSON.stringify(v, null, 1) + '\n';
const { records, unmatched, moves } = mergeSources(JSON.parse(readFileSync('data/raw.json', 'utf-8')), loadCorpFill(), loadBandFill());
const was = readFileSync('data/ipo.json', 'utf-8'), now = json(records);
if (moves && Object.keys(moves).length) moveIds(moves);
writeFileSync('data/ipo.json', now); writeFileSync('data/unmatched.json', json(unmatched));
console.log(`remerge: ${records.length}곳, ${was === now ? '달라진 것 없음' : '최신 코드로 바로잡음'}`);
