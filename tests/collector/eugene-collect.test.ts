import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { collectEugene } from '../../collector/eugene';
import type { IpoRecord } from '../../src/lib/types';

const fx = (f: string) => readFileSync(`tests/fixtures/dart/${f}`, 'utf-8');
const rec = (over: Partial<IpoRecord>): IpoRecord => ({ id: 'id', name: '유캐스트', market: 'KOSDAQ', listingType: 'general', corpCode: '001',
  dates: { registrationFiled: '2026-10-20', listing: '2026-11-30' }, offer: { underwriters: ['유진투자증권(주)'], finalPrice: 19_000 },
  results: {}, prices: {}, links: {}, ...over });
const raw = {
  dart: [{ corpCode: '001', name: '유캐스트', rceptNo: '20261020000001', registrationFiled: '2026-10-20', underwriters: [], bandRceptNo: '20261117000109' }],
  results: [{ corpCode: '001', name: '유캐스트', rceptNo: '20261117000109', filed: '2026-11-17' },
    { corpCode: '001', name: '유캐스트', rceptNo: '20261123000249', filed: '2026-11-23' }],
};
const docs: Record<string, string> = { '20261117000109': fx('final-ucast-20261117000109.xml'), '20261123000249': fx('issuance-ucast-20261123000249.xml') };

describe('collectEugene', () => {
  it('reads the final terms and the issuance report of a recent Eugene-led offering', async () => {
    const asked: string[] = [];
    const rows = await collectEugene([rec({})], raw, '2026-12-15', async n => { asked.push(n); return docs[n]; });
    expect(asked).toEqual(['20261117000109', '20261123000249']);
    expect(rows.map(r => r.kind)).toEqual(['investment', 'warrant', 'unsubscribed']);
    expect(rows[0].source).toBe('https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261117000109');
  });
  it('skips offerings led by others and those listed more than two years ago', async () => {
    const asked: string[] = [];
    await collectEugene([rec({ offer: { underwriters: ['삼성증권'] } }), rec({ dates: { registrationFiled: '2026-10-20', listing: '2024-11-01' } })],
      raw, '2026-12-15', async n => { asked.push(n); return docs[n]; });
    expect(asked).toEqual([]);
  });
  it('a document that cannot be read gives no rows for that offering instead of failing', async () => {
    expect(await collectEugene([rec({})], raw, '2026-12-15', async () => undefined)).toEqual([]);
  });
});
