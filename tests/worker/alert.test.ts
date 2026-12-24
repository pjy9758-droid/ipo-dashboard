import { describe, it, expect } from 'vitest';
import { addAlert, staleText } from '../../worker/src/alert';
import { listReports, unreadReports } from '../../worker/src/logic';
const memKv = () => { const m = new Map<string, string>(); return { get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => { m.set(k, v); } } as never; };
const at = new Date('2026-12-24T06:00:00Z');

describe('자동 알림', () => {
  it('lands in the owner’s inbox as unread, the same matter only once a day', async () => {
    const kv = memKv(); expect(await addAlert(kv, { key: 'run-fail', text: '올리지 못했습니다' }, at)).toBe(true); expect(await addAlert(kv, { key: 'run-fail', text: '올리지 못했습니다' }, at)).toBe(false);
    expect(await unreadReports(kv)).toBe(1); expect((await listReports(kv)).items[0].text).toBe('[자동 알림] 올리지 못했습니다');
    expect(await addAlert(kv, { key: 'run-fail', text: '또' }, new Date('2026-12-25T06:00:00Z'))).toBe(true); expect(await addAlert(kv, { key: 'stale', text: '다른 일' }, at)).toBe(true);
  });
  it('says the data stopped only after 20 hours, with how long and since when in Korean time', () => {
    expect(staleText('2026-12-23T11:00:00Z', at)).toBeUndefined(); expect(staleText('2026-12-23T08:00:00Z', at)).toBe('사이트 자료가 22시간째 그대로입니다. 마지막 갱신 26.12.23 17:00. 정기 수집이 돌지 않았거나 배포가 막혔습니다.');
    expect(staleText(undefined, at)).toContain('확인하지 못했습니다');
  });
});
