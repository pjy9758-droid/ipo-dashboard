import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

/** 글자 크기 8단계 (사용자 결정, 2026-12-26): PC 40, 28, 20, 16, 15, 14, 13, 11 / 휴대폰 22, 18, 15, 14, 13, 12, 11.
    폭과 상관없는 규칙은 --t-* 이름으로만 쓰고, 좁은 화면을 위한 규칙(@media)은 정한 크기만 쓴다. 놀이(시바) 화면은 뺀다 */
const files = [...readdirSync('src/components').filter(f => f.endsWith('.css') && !/^shiba/.test(f)).map(f => `src/components/${f}`), 'src/app/globals.css'];
const ALLOWED = ['11', '12', '13', '14', '15', '16', '18', '20', '22', '28', '40'];
/** 파일을 @media 안과 밖으로 나눈다 */
function split(css: string) {
  const t = css.replace(/\/\*[\s\S]*?\*\//g, ''); let out = '', inside = '', i = 0;
  while (i < t.length) { const m = t.indexOf('@media', i); if (m < 0) { out += t.slice(i); break; } out += t.slice(i, m); let j = t.indexOf('{', m) + 1, d = 1; const a = j; while (d && j < t.length) { if (t[j] === '{') d++; if (t[j] === '}') d--; j++; } inside += t.slice(a, j - 1); i = j; }
  return { out, inside };
}
const px = (s: string) => [...s.matchAll(/font-size:\s*([\d.]+)px/g)].map(m => m[1]);
describe('글자 크기 8단계', () => {
  it.each(files)('%s', f => { const { out, inside } = split(readFileSync(f, 'utf8')); expect(px(out)).toEqual([]); expect(px(inside).filter(x => !ALLOWED.includes(x))).toEqual([]); });
  it('the steps', () => { const g = readFileSync('src/app/globals.css', 'utf8'); expect(g).toMatch(/--t-num: 40px; --t-page: 28px; --t-sec: 20px; --t-item: 16px; --t-menu: 16px; --t-body: 15px; --t-label: 14px; --t-help: 13px; --t-note: 13px; --t-tag: 11px;/); });
});
