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
  it('교차검증에서 걸리면 회사 이름과 이유를 적고, 새로 걸린 회사가 있으면 같은 날에도 다시 알린다 (사용자 요청, 2027-01-01)', () => {
    const p = (n: string) => ({ name: n, what: '배정 비율 합 1.5%' }), one = alertText({ jobs: [jobs[0]], soft: 'crosscheck', url: 'u', problems: [p('이나인페이')] })!;
    expect(one.text).toBe('사이트는 갱신됐습니다. 교차검증에서 값을 확인할 회사 1곳이 나왔습니다. 이나인페이: 배정 비율 합 1.5%. 기록: u');
    const many = alertText({ jobs: [jobs[0]], soft: 'crosscheck,ai', url: 'u', problems: ['가', '나', '다', '라', '마', '바', '사'].map(p) })!;
    expect(many.text).toContain('일부 자료를 새로 받지 못했습니다: AI 한눈 요약.'); expect(many.text).toContain('회사 7곳'); expect(many.text).toContain('마: 배정 비율 합 1.5% 외 2곳'); expect(many.text).not.toContain('바:'); expect(many.key).not.toBe(one.key);
    expect(alertText({ jobs: [jobs[0]], soft: 'crosscheck', url: 'u' })!.text).toContain('교차검증을 끝내지 못했습니다');
  });
  it('알림 작업은 방금 모은 자료의 교차검증 결과를 읽는다', () => { const job = yml.slice(yml.indexOf('\n  alert:')); expect(job).toContain("ref: '${{ github.ref_name }}'"); expect(job).toContain('node .github/alert.mjs'); });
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
