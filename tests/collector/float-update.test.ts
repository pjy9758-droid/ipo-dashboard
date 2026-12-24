import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { updateFloat, filingsFor, offeringOf } from '../../collector/sources/float';
import type { IpoRecord } from '../../src/lib/types';
const f = (p: string) => readFileSync(`tests/fixtures/float/${p}`, 'utf-8');
const rec = (o: object = {}) => ({ id: 'a', name: '가', corpCode: 'c1', listingType: 'general', dates: { registrationFiled: '2026-05-01', listing: '2026-07-01' }, ...o }) as unknown as IpoRecord;
const disc = { a: [{ rceptNo: '9', date: '2026-06-20', title: '증권발행실적보고서', filer: '가' }, { rceptNo: '8', date: '2026-06-10', title: '[발행조건확정]증권신고서(지분증권)', filer: '가' }, { rceptNo: '7', date: '2026-05-20', title: '[기재정정]투자설명서', filer: '가' }, { rceptNo: '3', date: '2025-01-01', title: '증권신고서(지분증권)', filer: '가' }] };

describe('offeringOf', () => {
  const d = (corpCode: string, registrationFiled: string) => ({ corpCode, registrationFiled });
  const r = rec({ dates: { preReviewFiled: '2025-10-30', registrationFiled: '2026-06-11', listing: '2026-06-30' } });
  it('pairs by the span from review to listing when KIND and DART give different filing days', () => {
    expect(offeringOf(r, [d('c1', '2022-01-01'), d('c2', '2026-04-09'), d('c1', '2026-04-09')])).toEqual(d('c1', '2026-04-09'));
    expect(offeringOf(r, [d('c1', '2026-08-01')])).toBeUndefined(); expect(offeringOf(r, [d('c1', '2026-04-09'), d('c1', '2026-06-11')])).toEqual(d('c1', '2026-06-11'));
  });
});
describe('updateFloat', () => {
  it('lists this offering\'s filings newest first', () => { expect(filingsFor(rec(), disc.a, ['5', '8'])).toEqual({ filings: ['8', '7', '5'], report: '9' }); });
  it('walks back to the newest filing that has the table and adds the institutional lock-ups', async () => {
    const asked: string[] = [], docs: Record<string, string> = { '8': '<P>표 없음</P>', '7': f('holders-baropharm.xml'), '9': readFileSync('tests/fixtures/dart/issuance-lisens-20260324000387.xml', 'utf-8') };
    const out = await updateFloat([rec()], {}, disc, () => ['5'], async n => { asked.push(n); return docs[n]; }, 5, '2026-07-02');
    expect(asked).toEqual(['8', '7', '9']); const e = out.a; if ('none' in e) throw new Error('none');
    expect(e.no).toBe('7'); expect(e.total).toBe(11965617); expect(e.inst!.lock!['3m']).toBe(319192);
    const again = await updateFloat([rec()], out, disc, () => ['5'], async () => { throw new Error('다시 읽음'); }, 5, '2026-07-02'); expect(again).toEqual(out);
  });
  it('reads again when a newer filing appears, and remembers companies without the table', async () => {
    const out = await updateFloat([rec()], {}, { a: disc.a.slice(2) }, () => [], async () => '<P>없음</P>', 5, '2026-07-02'); expect(out.a).toEqual({ none: true, seen: '7' });
    const next = await updateFloat([rec()], out, disc, () => [], async n => (n === '8' ? f('schedule-cis.xml') : undefined), 5, '2026-07-02'); expect((next.a as { no: string }).no).toBe('8');
  });
  it('starts from the first filing even when the record has a later day', () => { expect(filingsFor(rec({ dates: { registrationFiled: '2026-06-01', listing: '2026-07-01' } }), disc.a, ['5'], '2026-05-01').filings).toEqual(['8', '7', '5']); });
  it('leaves SPACs and mergers alone', async () => { expect(await updateFloat([rec({ listingType: 'spac' })], {}, disc, () => ['5'], async () => 'x', 5, '2026-07-02')).toEqual({}); });
});
