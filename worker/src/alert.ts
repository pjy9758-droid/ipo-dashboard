import { addReport, type Kv } from './logic';

/** 자동 알림을 제보함에 넣는다. 같은 일은 하루에 한 번만 (넣었으면 true) */
export async function addAlert(kv: Kv, a: { key?: string; text?: string }, now: Date): Promise<boolean> {
  const seen = `alert:${now.toISOString().slice(0, 10)}:${(a.key ?? '').slice(0, 200)}`;
  if (!a.text || await kv.get(seen)) return false;
  const r = await addReport(kv, { text: `[자동 알림] ${a.text}` }, seen, now);
  if ('error' in r) return false;
  await kv.put(seen, '1', { expirationTtl: 2 * 86400 });
  return true;
}

const LIMIT_HOURS = 20;   // 정기 수집은 깃허브 사정으로 몇 시간씩 늦는다. 주말 두 번 간격에 늦음을 더해도 넘지 않는 시간
/** 사이트에 올라가 있는 자료가 너무 오래됐으면 그 사정을 말한다. dataAt은 version.json의 갱신 시각 */
export function staleText(dataAt: string | undefined, now: Date): string | undefined {
  const t = Date.parse(dataAt ?? '');
  if (!Number.isFinite(t)) return '사이트 자료의 갱신 시각을 확인하지 못했습니다. 사이트가 열리는지 확인이 필요합니다.';
  const h = Math.floor((now.getTime() - t) / 3_600_000);
  if (h < LIMIT_HOURS) return undefined;
  const k = new Date(t + 9 * 3_600_000).toISOString();
  return `사이트 자료가 ${h}시간째 그대로입니다. 마지막 갱신 ${+k.slice(2, 4)}.${+k.slice(5, 7)}.${+k.slice(8, 10)} ${k.slice(11, 16)}. 정기 수집이 돌지 않았거나 배포가 막혔습니다.`;
}
