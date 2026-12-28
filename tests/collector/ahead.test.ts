import { describe, it, expect } from 'vitest';
import { ahead } from '../../collector/sources/ahead';

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
describe('원문을 미리 몇 개씩 함께 받는다 (DART 원문 하나에 18초 걸리는 날이 있다)', () => {
  it('순서대로 달라고 해도 다음 것들이 이미 오고 있고, 한 번에 width개까지만, 같은 문서는 한 번만', async () => {
    let now = 0, most = 0; const asked: string[] = [];
    const get = ahead(['1', '2', '3', '4', '5'], async n => { asked.push(n); most = Math.max(most, ++now); await wait(10); now--; return `글${n}`; }, 3);
    expect(await get('1')).toBe('글1'); expect(asked.slice(0, 3)).toEqual(['1', '2', '3']);
    for (const n of ['2', '3', '4', '5']) expect(await get(n)).toBe(`글${n}`);
    expect(asked).toEqual(['1', '2', '3', '4', '5']); expect(most).toBe(3);
  });
  it('목록에 없는 문서도 받고, 받지 못한 문서의 오류는 그 문서를 달라고 할 때만 난다', async () => {
    const get = ahead(['1', '2'], async n => { if (n === '2') throw new Error('끊김'); return n; }, 2);
    expect(await get('1')).toBe('1'); await wait(5); await expect(get('2')).rejects.toThrow('끊김'); expect(await get('9')).toBe('9');
  });
});
