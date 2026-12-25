import { describe, it, expect } from 'vitest';
import { execSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const update = readFileSync('.github/workflows/update.yml', 'utf-8');
const retry = existsSync('.github/workflows/retry-collect.yml') ? readFileSync('.github/workflows/retry-collect.yml', 'utf-8') : '';
/** 워크플로에 적힌 실제 줄: 이름 붙은 단계의 run: | 블록 */
const block = (y: string, id: string) => { const l = y.split('\n'), i = l.findIndex(x => x.includes(`id: ${id}`)), r = l.findIndex((x, n) => n > i && /^\s+run: \|$/.test(x)), pad = l[r + 1].search(/\S/), out: string[] = []; for (let n = r + 1; n < l.length && (l[n].trim() === '' || l[n].search(/\S/) >= pad); n++) out.push(l[n].slice(pad)); return out.join('\n'); };

describe('자료를 주는 곳이 접속을 거절하면 10분 뒤 한 번 더', () => {
  const run = (say: string, code: number) => {
    const d = mkdtempSync(join(tmpdir(), 'retry-')); writeFileSync(join(d, 'npm'), `#!/bin/bash\necho '${say}' >&2\nexit ${code}\n`); chmodSync(join(d, 'npm'), 0o755); writeFileSync(join(d, 'out'), '');
    const r = spawnSync('bash', ['-e', '-c', block(update, 'collect')], { env: { ...process.env, PATH: `${d}:${process.env.PATH}`, GITHUB_OUTPUT: join(d, 'out'), RUNNER_TEMP: d } });
    return [r.status, readFileSync(join(d, 'out'), 'utf-8').trim()];
  };
  it('the collect step still fails, and says so when the site refused or could not be reached', () => {
    expect(run('collect failed: fetch failed https://kind.krx.co.kr/x.do: HTTP 403', 1)).toEqual([1, 'refused=1']);
    expect(run('collect failed: KIND layout changed: x', 1)).toEqual([1, '']);   // 다시 돌려도 같은 결과라 바로 알린다
    expect(run('ok', 0)).toEqual([0, '']);
  });
  it('the first refusal is not alerted, a second one is; other failures are alerted at once', () => {
    expect(update).toContain("refused: '${{ steps.collect.outputs.refused }}'");
    expect(update).toContain("!(needs.collect.result == 'failure' && needs.collect.outputs.refused == '1' && github.run_attempt == 1)");
  });
  it('the retry picks only a first attempt whose collection failed without an alert', () => {
    const jq = retry.match(/PICK: '([^\n]+)'/)?.[1]; expect(jq).toBeTruthy();
    const pick = (jobs: object[]) => execSync(`jq -r '${jq}'`, { input: JSON.stringify({ jobs }), encoding: 'utf-8' }).trim();
    const j = (name: string, conclusion: string) => ({ name, conclusion });
    expect(pick([j('gate', 'success'), j('collect', 'failure'), j('deploy', 'skipped'), j('alert', 'skipped')])).toBe('true');
    expect(pick([j('collect', 'failure'), j('alert', 'success')])).toBe('false');
    expect(pick([j('collect', 'success'), j('deploy', 'failure'), j('alert', 'success')])).toBe('false');
    expect(retry).toContain("github.event.workflow_run.run_attempt == 1"); expect(retry).toContain("github.event.workflow_run.conclusion == 'failure'");
    expect(retry).toContain('sleep 600'); expect(retry).toContain('--failed'); expect(retry).toMatch(/permissions: \{[^}]*actions: write/);
  });
  it('if the retry itself cannot start, the admin is told about the run that failed', () => {
    expect(retry).toMatch(/if: failure\(\)\n\s+run: node \.github\/alert\.mjs/); expect(retry).toContain('RUN_ID:');
    expect(readFileSync('.github/alert.mjs', 'utf-8')).toContain('RUN_ID ||');
  });
});
