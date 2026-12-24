/** 제시간 수집: 깃허브 예약 실행은 몇 시간씩 밀려서, 정각에 도는 Worker가 수집 작업을 직접 깨운다 */
const KST = 9 * 3_600_000;
const URL_ = 'https://api.github.com/repos/pjy9758-droid/ipo-dashboard/actions/workflows/update.yml/dispatches';

/** 지금이 수집할 시각인가 (한국시간 7시·19시, 평일은 12시·16시도) */
export function collectSlot(now: Date): boolean {
  const k = new Date(now.getTime() + KST), h = k.getUTCHours(), d = k.getUTCDay();
  return h === 7 || h === 19 || ((h === 12 || h === 16) && d > 0 && d < 6);
}

/** 수집 작업을 시작시킨다. 못 하면 까닭을 돌려준다 */
export async function wakeCollect(token: string, f: typeof fetch = fetch, waitMs = 10_000): Promise<string | undefined> {
  let status = 0;
  for (let i = 0; i < 2; i++) {
    if (i) await new Promise(r => setTimeout(r, waitMs));
    try {
      status = (await f(URL_, { method: 'POST', body: JSON.stringify({ ref: 'main' }), headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'ipoipoipo-clock' } })).status;
      if (status >= 200 && status < 300) return undefined;
    } catch { status = 0; }
  }
  const why = [401, 403, 404].includes(status) ? 'GitHub 열쇠가 만료됐거나 권한이 없습니다. COLLECT_TOKEN을 새로 만들어 넣어야 합니다' : status ? `GitHub 응답 ${status}` : 'GitHub에 닿지 않습니다';
  return `제시간 수집을 깨우지 못했습니다. ${why}. 그동안은 GitHub 예약이 늦게라도 수집합니다.`;
}
