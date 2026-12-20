/** 전체 상장사 목록(업종·주요제품)을 data/corp-list.json 에 쓴다. 못 받으면 이전 파일을 그대로 둔다 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CORP_LIST_URL, decodeKind, parseCorpList } from './sources/corp-list';

const file = process.argv[2];   // 받은 파일을 직접 줄 수도 있다 (시험·처음 만들 때)
try {
  const html = file ? decodeKind(readFileSync(file)) : decodeKind(await (await fetch(CORP_LIST_URL, { headers: { 'user-agent': 'Mozilla/5.0' } })).arrayBuffer());
  const list = parseCorpList(html).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (list.length < 2000) throw new Error(`too few companies (${list.length})`);
  writeFileSync('data/corp-list.json', JSON.stringify(list) + '\n');
  console.log(`상장사 목록: ${list.length}곳`);
} catch (e) {
  console.log(`상장사 목록 못 받음, 이전 파일 유지: ${String(e).slice(0, 160)}`);
}
