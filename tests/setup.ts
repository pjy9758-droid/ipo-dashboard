import { afterEach } from 'vitest';
/** 고른 조건이 주소에 남으므로, 시험이 끝날 때마다 주소를 처음으로 돌린다 */
afterEach(() => { if (typeof window !== 'undefined') window.history.replaceState(null, '', '/'); });
