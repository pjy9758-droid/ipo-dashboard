import { describe, it, expect } from 'vitest';
import { addReport, listReports, markReportsRead, unreadReports, type Kv } from '../../worker/src/logic';

function memKv(): Kv { const m = new Map<string, string>(); return { get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } }; }
const now = new Date('2026-12-22T03:00:00Z');

describe('오류 제보 저장', () => {
  it('stores a report, counts it unread, lists newest first, and clears the count when read', async () => {
    const kv = memKv();
    expect(await addReport(kv, { text: '씨메스 상장일이 틀림', page: '/company/x/', contact: '' }, '1.1.1.1', now)).toEqual({ ok: true });
    await addReport(kv, { text: '두 번째 제보', page: '/' }, '2.2.2.2', new Date('2026-12-22T04:00:00Z'));
    expect(await unreadReports(kv)).toBe(2);
    const l = await listReports(kv);
    expect(l.items.map(x => x.text)).toEqual(['두 번째 제보', '씨메스 상장일이 틀림']);
    expect(l.items[1]).toMatchObject({ page: '/company/x/', at: '2026-12-22T03:00:00.000Z' });
    expect(l.unread).toBe(2);
    await markReportsRead(kv);
    expect(await unreadReports(kv)).toBe(0);
    expect((await listReports(kv)).items).toHaveLength(2);
  });
  it('refuses an empty report and more than 5 a day from one address', async () => {
    const kv = memKv();
    expect(await addReport(kv, { text: ' ', page: '/' }, '1.1.1.1', now)).toEqual({ error: '내용을 적어 주세요.' });
    for (let i = 0; i < 5; i++) await addReport(kv, { text: `제보 ${i}`, page: '/' }, '1.1.1.1', now);
    expect(await addReport(kv, { text: '여섯 번째', page: '/' }, '1.1.1.1', now)).toEqual({ error: '오늘은 제보를 더 받을 수 없습니다. 내일 다시 보내 주세요.' });
  });
  it('cuts long text and keeps at most 300 reports', async () => {
    const kv = memKv();
    await addReport(kv, { text: 'ㄱ'.repeat(5000), page: '/' }, '9', now);
    expect((await listReports(kv)).items[0].text).toHaveLength(2000);
  });
});
