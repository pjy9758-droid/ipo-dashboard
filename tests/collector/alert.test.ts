import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { alertText } from '../../.github/alert.mjs';
const jobs = [{ name: 'collect', conclusion: 'success', steps: [] }, { name: 'deploy', conclusion: 'failure', steps: [{ name: 'Run npm ci', conclusion: 'success' }, { name: 'Run npx vitest run --retry=2', conclusion: 'failure' }] }];
const yml = readFileSync('.github/workflows/update.yml', 'utf-8');

describe('수집 실패 알림 글', () => {
  it('names the step that failed and links the log', () => {
    expect(alertText({ jobs, soft: '', url: 'https://github.com/a/b/actions/runs/1' })).toEqual({ key: 'run-fail', text: '새 자료를 사이트에 올리지 못했습니다. 수집은 됐고 배포에서 멈췄습니다. 멈춘 단계: Run npx vitest run --retry=2. 기록: https://github.com/a/b/actions/runs/1' });
    expect(alertText({ jobs: [{ name: 'collect', conclusion: 'failure', steps: [{ name: 'Collect last 2 years', conclusion: 'failure' }] }], soft: '', url: 'u' })!.text).toContain('수집 자체가 실패했습니다');
  });
  it('a skipped-over step is told apart: the site was updated, that part was not', () => {
    expect(alertText({ jobs: [jobs[0]], soft: 'nowfin,ai', url: 'u' })).toEqual({ key: 'soft-ai,nowfin', text: '사이트는 갱신됐지만 일부 자료를 새로 받지 못했습니다: AI 한눈 요약, 최근 실적과 주식수. 다음 수집에서 다시 시도합니다. 기록: u' });
  });
});
describe('정기 수집 작업', () => {
  it('gives every step that may fail quietly an id the alert knows by name', async () => {
    const { NAMES } = await import('../../.github/alert.mjs');
    const quiet = yml.split(/\n      - /).filter(x => /continue-on-error: true/.test(x) && /npm run /.test(x)); expect(quiet.length).toBeGreaterThan(10);
    for (const x of quiet) { const id = x.match(/\n        id: (\w+)/)?.[1]; expect(id, x.slice(0, 60)).toBeTruthy(); expect(NAMES[id!], id).toBeTruthy(); }
  });
  it('one unlucky test or a hiccup at GitHub does not keep new data off the site', () => { expect(yml).toContain('npx vitest run --retry=2'); expect(yml.match(/uses: actions\/deploy-pages@v4/g)).toHaveLength(2); });
  it('does not start on the hour, when GitHub is busiest', () => { for (const m of yml.matchAll(/cron: '(\d+) /g)) expect(Number(m[1])).toBeGreaterThan(5); });
});
