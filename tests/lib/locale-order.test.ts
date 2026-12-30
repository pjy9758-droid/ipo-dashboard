import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
/** 빌드하는 기계와 보는 사람의 브라우저가 같은 순서로 늘어놓아야 한다. 언어를 안 적으면 동점 회사의 순서가 달라져 한국어 브라우저에서만 오류(React #418)가 났다 (2026-12-29) */
describe('글자순 정렬은 언어를 정해 둔다', () => {
  it("localeCompare에는 늘 'ko'를 적는다", () => {
    const bad: string[] = [];
    for (const f of (readdirSync('src', { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f))) {
      const t = readFileSync(`src/${f}`, 'utf8');
      for (const m of t.matchAll(/\.localeCompare\(/g)) { let i = m.index! + m[0].length, d = 1; const s = i; for (; d; i++) d += t[i] === '(' ? 1 : t[i] === ')' ? -1 : 0; if (!t.slice(s, i - 1).endsWith("'ko'")) bad.push(`${f}: ${t.slice(s, i - 1)}`); }
    }
    expect(bad).toEqual([]);
  });
});
