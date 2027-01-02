/** 수집이 끝난 뒤, 저장소의 앞 자료와 견줘 한꺼번에 사라진 칸이 있는 파일은 앞 자료로 되돌린다. 까닭은 data/bulk.json에 적어 교차검증 알림에 싣는다 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { bulkLoss } from './sources/bulk-guard';
import { BULK } from './data-checks';

const old = (f: string) => { try { return JSON.parse(execFileSync('git', ['show', `HEAD:data/${f}`], { maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch { return undefined; } };
const said: { name: string; what: string }[] = [], back = new Set<string>();
for (const f of BULK) {
  const before = old(f); if (!before || !existsSync(`data/${f}`)) continue;
  const lost = bulkLoss(before, JSON.parse(readFileSync(`data/${f}`, 'utf-8'))); if (!lost.length) continue;
  back.add(f); said.push({ name: f, what: `한꺼번에 줄어 앞 자료를 그대로 둠: ${lost.slice(0, 4).map(l => `${l.field} ${l.before} → ${l.after}`).join(', ')}${lost.length > 4 ? ` 외 ${lost.length - 4}칸` : ''}` });
}
// 회사 목록은 원자료에서 다시 만들어지므로 둘을 함께 되돌린다
if (back.has('ipo.json') || back.has('raw.json')) for (const f of ['ipo.json', 'raw.json']) back.add(f);
for (const f of back) execFileSync('git', ['checkout', 'HEAD', '--', `data/${f}`]);
const text = JSON.stringify(said) + '\n'; if (!existsSync('data/bulk.json') || readFileSync('data/bulk.json', 'utf-8') !== text) writeFileSync('data/bulk.json', text);
console.log(said.length ? said.map(s => `${s.name}: ${s.what}`).join('\n') : '한꺼번에 줄어든 자료 없음');
