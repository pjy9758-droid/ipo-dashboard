/** 시바 순위 서버와 주고받기 (높이뛰기, 장애물 넘기) */
import { chatEndpoint } from './chat-endpoint';

export interface Rank { rank: number; total: number; best: number; top?: number; say?: string }
/** 순위를 셀 때 쓰는 무작위 값. 이 브라우저에만 두고 이름이나 주소는 보내지 않는다 */
function myId(): string {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  try { const k = 'shiba-id'; const v = localStorage.getItem(k) ?? make(); localStorage.setItem(k, v); return v; } catch { return make(); }
}
async function ask<T>(path: string, body?: object): Promise<T | null> {
  try {
    const u = await chatEndpoint();
    if (!u) return null;
    const r = await fetch(u + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cid: myId(), ...body }) });
    return r.ok ? await r.json() as T : null;
  } catch { return null; }
}
const ranked = (x: Rank | null) => (x && typeof x.rank === 'number' ? x : null);
export const sendJump = async (px: number) => ranked(await ask<Rank>('/shiba', { px }));
export const sendRun = async (score: number, ms: number) => ranked(await ask<Rank>('/shiba/run', { score, ms }));
/** 오늘 1위 점수(아직 없으면 0)와 1위가 남긴 한마디 */
export const runTop = async () => { const x = await ask<{ top?: number; say?: string }>('/shiba/run'); return { top: x?.top ?? 0, say: x?.say ?? '' }; };
/** 1위 한마디 남기기. 못 남기면 까닭을 돌려준다 */
export async function sendSay(text: string): Promise<{ say: string } | { error: string }> {
  const fail = { error: '남기지 못했습니다. 잠시 뒤 다시 눌러 주십시오.' };
  try {
    const u = await chatEndpoint();
    if (!u) return fail;
    const x = await (await fetch(`${u}/shiba/run/say`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cid: myId(), text }) })).json() as { say?: string; error?: string };
    return x.say ? { say: x.say } : { error: x.error ?? fail.error };
  } catch { return fail; }
}
