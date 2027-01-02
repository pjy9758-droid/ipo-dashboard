/** 정기 수집·배포가 실패하면 관리자에게 알린다: 어느 단계에서 멈췄는지 글로 만들어 채팅 서버의 알림함에 넣는다 (사이트의 '관리' 글자가 진해진다) */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** 실패해도 넘어가는 단계의 이름 (update.yml의 id) */
export const NAMES = {
  index: '지수', industry: '업종', nowfin: '최근 실적과 주식수', newslinks: '뉴스 링크', themes: '테마', tracks: '트랙 근거', history: '회사 연혁', float: '유통물량', split: '신주·구주 주식수', withdrawals: '공모 철회 이유', final: '최종 조건', grades: '기술평가 등급',
  mergers: '스팩합병', dhistory: '10년치 공시', longprices: '상장주식수와 장기 주가', ai: 'AI 한눈 요약', estimates: '추정 실적', corp: '상장회사 목록', aipeers: 'AI 유사기업', issues: '상장 이슈', policy: '정책·규제 쟁점', biz: '사업 내용', crosscheck: '교차검증', bulk: '한꺼번에 사라진 자료 확인', sample: '무작위 원문 대조',
};

const SHOWN = 5;   // 한 알림에 적는 회사 수
export function alertText({ jobs, soft, url, problems = [] }) {
  const bad = jobs.find(j => ['failure', 'cancelled', 'timed_out'].includes(j.conclusion));
  if (bad) {
    const step = (bad.steps ?? []).find(s => ['failure', 'cancelled', 'timed_out'].includes(s.conclusion))?.name ?? '알 수 없음';
    const where = bad.name === 'collect' ? '수집 자체가 실패했습니다.' : jobs.some(j => j.name === 'collect' && j.conclusion === 'success') ? '수집은 됐고 배포에서 멈췄습니다.' : '배포에서 멈췄습니다.';
    return { key: 'run-fail', text: `새 자료를 사이트에 올리지 못했습니다. ${where} 멈춘 단계: ${step}. 기록: ${url}` };
  }
  const all = soft.split(',').filter(Boolean).sort(), checked = all.includes('crosscheck'), ids = all.filter(i => i !== 'crosscheck');
  if (!all.length) return undefined;
  const say = [ids.length ? `사이트는 갱신됐지만 일부 자료를 새로 받지 못했습니다: ${ids.map(i => NAMES[i] ?? i).join(', ')}. 다음 수집에서 다시 시도합니다.` : '사이트는 갱신됐습니다.'];
  if (checked) say.push(problems.length
    ? `교차검증에서 값을 확인할 회사 ${problems.length}곳이 나왔습니다. ${problems.slice(0, SHOWN).map(p => `${p.name}: ${p.what}`).join(' / ')}${problems.length > SHOWN ? ` 외 ${problems.length - SHOWN}곳` : ''}.`
    : '교차검증을 끝내지 못했습니다. 다음 수집에서 다시 시도합니다.');
  // 같은 알림은 하루 한 번: 걸린 회사가 달라지면 새 알림이다
  const what = checked ? `-${createHash('sha256').update(problems.map(p => `${p.name}|${p.what}`).sort().join()).digest('hex').slice(0, 10)}` : '';
  return { key: `soft-${all.join(',')}${what}`, text: `${say.join(' ')} 기록: ${url}` };
}

/** 방금 끝난 교차검증의 결과. 검사가 중간에 멈춰 파일이 옛것이면 쓰지 않는다 */
function checkedNow() { try { const c = JSON.parse(readFileSync('data/crosscheck.json', 'utf-8')); return Date.now() - Date.parse(c.checkedAt) < 3 * 3600e3 ? c.problems : []; } catch { return []; } }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GH_TOKEN, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID, RUN_ID, SOFT = '', TEST = '', ADMIN_PASSWORD: pw } = process.env, run = RUN_ID || GITHUB_RUN_ID;
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/runs/${run}/jobs`, { headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`jobs HTTP ${res.status}`);
  const a = TEST ? { key: `test-${run}`, text: '알림이 잘 오는지 보내 본 시험입니다. 사이트에는 문제가 없습니다.' } : alertText({ jobs: (await res.json()).jobs, soft: SOFT, problems: checkedNow(), url: `https://github.com/${repo}/actions/runs/${run}` });
  if (!a) { console.log('알릴 것 없음'); process.exit(0); }
  console.log(a.text);
  if (!pw) throw new Error('ADMIN_PASSWORD 없음');
  const r = await fetch(`${JSON.parse(readFileSync('public/chat-endpoint.json', 'utf-8')).url}/alert`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-stats-key': createHash('sha256').update(`${pw}:chat-stats`).digest('hex') }, body: JSON.stringify(a) });
  if (!r.ok) throw new Error(`alert HTTP ${r.status}`);
  console.log('알림 보냄', await r.text());
}
