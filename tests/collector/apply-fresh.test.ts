import { describe, it, expect } from 'vitest';
import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** 오래 도는 수집이 끝날 때: 그사이 올라온 다른 파일을 옛 것으로 되돌리면 안 된다 */
describe('수집 결과 올리기 (apply-fresh.sh)', () => {
  it('puts only the files this run changed on top of the newest branch, and keeps what others changed meanwhile', () => {
    const d = mkdtempSync(join(tmpdir(), 'fresh-')), sh = (c: string) => execSync(c, { cwd: d, encoding: 'utf-8' });
    const put = (f: string, t: string) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), t); }, get = (f: string) => readFileSync(join(d, f), 'utf-8');
    try {
      sh('git init -q -b main && git config user.email a@b.c && git config user.name t');
      put('data/news.json', 'old'); put('data/themes.json', 'old'); put('data/gone.json', 'x'); put('public/disclosures/a b.json', 'old'); sh('git add -A && git commit -qm base');
      // 그사이 다른 커밋: 테마를 고치고 새 파일을 올렸다
      put('data/themes.json', 'fixed'); put('data/news-links.json', 'new file'); sh('git add -A && git commit -qm other && git branch latest && git reset -q --hard HEAD~1');
      // 이번 실행: 뉴스와 공시를 새로 받고 하나를 지웠다
      put('data/news.json', 'fresh'); put('public/disclosures/a b.json', 'fresh'); put('data/added.json', 'added'); rmSync(join(d, 'data/gone.json')); sh('git add -A data public');
      const script = resolve('.github/apply-fresh.sh'), keep = join(d, '.git/keep');
      sh(`bash ${script} save ${keep} && git reset -q --hard latest && bash ${script} apply ${keep}`);
      expect([get('data/news.json'), get('public/disclosures/a b.json'), get('data/added.json')]).toEqual(['fresh', 'fresh', 'added']);
      expect([get('data/themes.json'), get('data/news-links.json')]).toEqual(['fixed', 'new file']); expect(existsSync(join(d, 'data/gone.json'))).toBe(false);
    } finally { rmSync(d, { recursive: true, force: true }); }
  });
  it('both collection workflows use it and rebuild the list with the newest code before committing', () => {
    for (const f of ['update', 'backfill']) {
      const y = readFileSync(`.github/workflows/${f}.yml`, 'utf-8');
      expect(y, f).toContain('apply-fresh.sh save'); expect(y, f).toContain('apply-fresh.sh apply'); expect(y, f).toContain('npm run remerge'); expect(y, f).not.toMatch(/rm -rf data /);
    }
  });
  it.each([[false, 'fresh', ['a.json', 'new.json']], [true, 'old', ['a.json']]])('themes backfill running: %s → risks %s and risk summaries %j', (active, risks, texts) => {
    // update.yml의 실제 줄을 그대로 돌려 본다
    const step = readFileSync('.github/workflows/update.yml', 'utf-8').split('\n').find(l => l.includes('rm -rf data/risk-text'))!;
    const d = mkdtempSync(join(tmpdir(), 'fresh-')), flag = join(d, '.git/active'), sh = (c: string) => execSync(c, { cwd: d, encoding: 'utf-8', shell: '/bin/bash' });
    try {
      sh('git init -q -b main && git config user.email a@b.c && git config user.name t && mkdir -p data/risk-text');
      for (const f of ['themes.json', 'risks.json', 'risk-text/a.json']) writeFileSync(join(d, 'data', f), 'old');
      sh('git add -A && git commit -qm base');
      for (const f of ['themes.json', 'risks.json', 'risk-text/new.json']) writeFileSync(join(d, 'data', f), 'fresh');
      if (active) writeFileSync(flag, '');
      sh(step.trim().replace(/^&& /, '').replace(/ \\$/, '').replaceAll('/tmp/themes-backfill-active', flag));
      expect([readFileSync(join(d, 'data/themes.json'), 'utf-8'), readFileSync(join(d, 'data/risks.json'), 'utf-8')]).toEqual([risks, risks]);
      expect(readdirSync(join(d, 'data/risk-text')).sort()).toEqual(texts);
    } finally { rmSync(d, { recursive: true, force: true }); }
  });
});
