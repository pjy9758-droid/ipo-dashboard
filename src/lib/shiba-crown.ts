/** 왕관 그림과 오늘 순위 기억 */
import { todayKst } from './dates';

/** 1위 금, 2위 은, 3위 동. 시바와 같은 촘촘함으로 그린 23×17칸 도트 그림 */
export const crownPic = (rank: number) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/shiba-crown-${rank}.png`;
/** 94칸짜리 시바 그림에서 왕관의 자리와 크기 (shiba.module.css의 .crown 과 같은 값) */
export const CROWN = { x: 0.436, y: -0.307, w: 0.245, h: 0.181, up: 0.19 };

/** 놀이마다 따로: 높이뛰기, 장애물 넘기. 날짜와 순위를 적어 다른 화면으로 옮겨도 쓰고 있게 한다 */
export const JUMP_CROWN = 'shiba-crown', RUN_CROWN = 'shiba-crown-run';
/** 오늘 1~3위면 그 순위, 아니면 0 */
export function savedCrown(key: string): number {
  try { const [day, rank] = (localStorage.getItem(key) ?? '').split(' '); return day === todayKst() && ['1', '2', '3'].includes(rank) ? Number(rank) : 0; } catch { return 0; }   // 저장소를 막아 둔 브라우저
}
export function saveCrown(key: string, rank: number): number {
  const on = rank <= 3 ? rank : 0;
  try { if (on) localStorage.setItem(key, `${todayKst()} ${rank}`); else localStorage.removeItem(key); } catch { /* 저장소를 막아 둔 브라우저 */ }
  return on;
}
