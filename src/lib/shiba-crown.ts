/** 도트 왕관 (K 테두리, G 몸통, R 보석)과 오늘 순위 기억 */
import { todayKst } from './dates';

export const CROWN = ['.K...K...K.', 'KGK.KGK.KGK', 'KGGKGGGKGGK', 'KGGGGGGGGGK', 'KGGRGGGRGGK', 'KGGGGGGGGGK', 'KKKKKKKKKKK'];
const INK: Record<string, string> = { K: '#2a1a12', R: '#c8283e' };
const METAL = ['', '#ffc83d', '#c9d1da', '#cd7f3c'];   // 1위 금, 2위 은, 3위 동
export const crownInk = (c: string, rank: number) => INK[c] ?? METAL[rank || 1];

/** 놀이마다 따로: 높이뛰기, 장애물 넘기. 날짜와 순위를 적어 다른 화면으로 옮겨도 쓰고 있게 한다 */
export const JUMP_CROWN = 'shiba-crown', RUN_CROWN = 'shiba-crown-run';
/** 오늘 1~3위면 그 순위, 아니면 0 */
export function savedCrown(key: string): number {
  try { const [day, rank] = (localStorage.getItem(key) ?? '').split(' '); return day === todayKst() && METAL[Number(rank)] ? Number(rank) : 0; } catch { return 0; }   // 저장소를 막아 둔 브라우저
}
export function saveCrown(key: string, rank: number): number {
  const on = rank <= 3 ? rank : 0;
  try { if (on) localStorage.setItem(key, `${todayKst()} ${rank}`); else localStorage.removeItem(key); } catch { /* 저장소를 막아 둔 브라우저 */ }
  return on;
}
