/** 기록을 합쳐 없어진 id에 묶인 자료(테마, 위험요소, 추정 실적 등)를 남은 id로 옮긴다 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const empty = (v: unknown) => v == null || (typeof v === 'object' && v !== null && 'none' in v);

export const ID_FILES = ['ai-briefs', 'ai-peers', 'company-news', 'disclosure-index', 'disclosures', 'estimates', 'industry', 'long-prices', 'now-fin', 'risks', 'themes']
  .map(f => `data/${f}.json`);

/** 옮긴 항목 수를 돌려준다. 남은 id에 이미 제대로 된 값이 있으면 그것을 두고, 빈 값('none')이면 옮겨 온 값으로 바꾼다 */
export function moveIds(moves: Record<string, string>, files: string[] = ID_FILES): number {
  let n = 0;
  if (!Object.keys(moves).length) return 0;
  for (const f of files) {
    if (!existsSync(f)) continue;
    const text = readFileSync(f, 'utf-8');
    const d = JSON.parse(text);
    const indent = text.split('\n')[1]?.match(/^\s*/)?.[0].length ?? 0;   // 원래 들여쓰기를 지킨다
    const map: Record<string, unknown> = d && typeof d === 'object' && !Array.isArray(d) && d.byId && typeof d.byId === 'object' ? d.byId : d;
    if (!map || typeof map !== 'object' || Array.isArray(map)) continue;
    let changed = false;
    for (const [from, to] of Object.entries(moves)) {
      if (!(from in map)) continue;
      if (empty(map[to]) && !empty(map[from])) map[to] = map[from];
      else if (!(to in map)) map[to] = map[from];
      delete map[from]; changed = true; n++;
    }
    if (changed) writeFileSync(f, JSON.stringify(d, null, indent || undefined) + (text.endsWith('\n') ? '\n' : ''));
  }
  return n;
}
