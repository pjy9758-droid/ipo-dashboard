import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BULK, CHECKS } from '../../collector/data-checks';

const screen = new Set(readdirSync('src/lib').filter(f => f.endsWith('.ts')).flatMap(f => [...readFileSync(`src/lib/${f}`, 'utf-8').matchAll(/read(?:<[^\n]*?>)?\('([a-z-]+\.json)'/g)].map(m => m[1])));
it('화면이 읽는 자료는 모두 어떻게 확인하는지 적혀 있다 (검사 없는 자료를 몰래 넣지 못한다)', () => { expect(screen.size).toBeGreaterThan(25); expect([...screen].filter(f => !CHECKS[f])).toEqual([]); });
it('적어 둔 검사는 매일 도는 교차검증에 정말 들어 있다', () => { const run = readFileSync('collector/crosscheck.ts', 'utf-8'); for (const [f, c] of Object.entries(CHECKS)) if ('check' in c) for (const n of c.check.split(', ')) expect(run.includes(`${n}(`), `${f} ${n}`).toBe(true); });
it('수집 작업은 교차검증 앞에서 한꺼번에 사라진 자료를 되돌리고 표본을 대조한다', () => {
  const y = readFileSync('.github/workflows/update.yml', 'utf-8'); expect(y.indexOf('npm run bulk')).toBeGreaterThan(y.indexOf('npm run estimates')); expect(y.indexOf('npm run sample')).toBeGreaterThan(y.indexOf('npm run bulk')); expect(y.indexOf('npm run crosscheck')).toBeGreaterThan(y.indexOf('npm run sample')); expect(BULK).toContain('raw.json'); expect(BULK).not.toContain('live-prices.json');
});
