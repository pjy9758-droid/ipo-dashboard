import { describe, it, expect } from 'vitest';
import { inflateRawSync } from 'node:zlib';
import { buildXlsx, xlsxParts } from '@/lib/xlsx';
import { dealSheets, estimateSheets, holdingSheets } from '@/lib/work-sheets';
import { estimateRows } from '@/lib/estimates';
import { rec } from '../helpers/record';

/** zip 안의 파일을 꺼낸다 (목차를 따라) */
function unzip(b: Uint8Array): Record<string, string> {
  const v = Buffer.from(b), out: Record<string, string> = {}, end = v.length - 22; let at = v.readUInt32LE(end + 16);
  for (let i = 0; i < v.readUInt16LE(end + 10); i++) {
    const size = v.readUInt32LE(at + 20), nl = v.readUInt16LE(at + 28), off = v.readUInt32LE(at + 42), name = v.subarray(at + 46, at + 46 + nl).toString();
    const data = v.subarray(off + 30 + nl, off + 30 + nl + size); out[name] = (v.readUInt16LE(at + 10) ? inflateRawSync(data) : data).toString(); at += 46 + nl;
  }
  return out;
}

describe('엑셀 파일', () => {
  const sheet = { name: '딜/목록', cols: [['회사'], ['상장일', 'date'], ['금액', 'num'], ['수익률', 'pct']] as never, rows: [['가<나>&"다"', '2026-12-23', 1234.5, 0.123], ['=1+1', undefined, null, NaN]] };
  it('묶은 것을 풀면 넣은 그대로 나온다', async () => { expect(unzip(await buildXlsx([sheet]))).toEqual(xlsxParts([sheet])); });
  it('값은 끝자리까지 담고, 보이는 것은 소수점 첫째 자리까지 (사용자 요청, 2026-12-28)', () => {
    const p = xlsxParts([{ name: '가', cols: [['값', 'num'], ['비율', 'pct']] as never, rows: [[123.8805454545, 0.262766162377], ['미확인', '미확인'], [12345678901.5, 1]] }]), x = p['xl/worksheets/sheet1.xml'];
    expect(x).toContain('<v>123.8805454545</v>'); expect(x).toContain('<v>0.262766162377</v>'); expect(p['xl/styles.xml']).toContain('formatCode="#,##0.0"'); expect(p['xl/styles.xml']).toContain('formatCode="0.0%"');
    const w = [...x.matchAll(/ width="([\d.]+)"/g)].map(m => Number(m[1])); expect(w[0]).toBeGreaterThanOrEqual('12,345,678,901.5'.length + 1); expect(w[1]).toBe(12);
    expect(x).toContain('<c r="A3" s="6" t="inlineStr">'); expect(p['xl/styles.xml']).toContain('cellXfs count="7"');   // 숫자 칸에 든 글자는 오른쪽으로 맞춘다
  });
  it('유사 딜의 배수와 할인율은 반올림한 글자가 아니라 숫자로 담는다', () => {
    const r = rec({ id: 'a', name: '가', dates: { listing: '2026-01-02' }, offer: { finalPrice: 19000, valuation: { model: 'PER', multiple: 17.97, perShare: 31286 } as never } });
    const [s] = dealSheets({ rows: [r], themes: {}, grades: {}, why: new Map(), models: [], brokers: [], byGrade: [] }), at = (t: string) => s.rows[0][s.cols.findIndex(c => c[0] === t)];
    expect(at('밸류에이션')).toBe('PER'); expect(at('적용 배수')).toBe(17.97); expect(at('할인율')).toBeCloseTo(1 - 19000 / 31286, 12);
  });
  it('숫자와 날짜는 글자가 아니라 값으로, 모르는 값은 빈칸으로 넣는다', () => {
    const x = xlsxParts([sheet])['xl/worksheets/sheet1.xml'];
    expect(x).toContain('<c r="B2" s="5"><v>46379</v></c>'); expect(x).toContain('<c r="C2" s="3"><v>1234.5</v></c>'); expect(x).toContain('<c r="D2" s="4"><v>0.123</v></c>');
    expect(x).toContain('가&lt;나&gt;&amp;&quot;다&quot;'); expect(x).not.toMatch(/r="[BCD]3"/); expect(x).not.toContain('<f>');   // =로 시작해도 식이 아니라 글자
    expect(xlsxParts([sheet])['xl/workbook.xml']).toContain('name="딜 목록"');
  });
});

describe('실무 화면 시트', () => {
  it('추정 실적: 접힌 다른 연도까지 담고, 억원으로 적는다', () => {
    const rs = [rec({ id: 'a', name: '가', dates: { listing: '2025-02-12' }, offer: { underwriters: ['KB증권'] } })];
    const data = { a: { rcept: 'r', at: '2026-12-21', statement: '별도' as const, used: [2025], ok: true, est: { '2025': { rev: 10000, op: 1, net: 800 }, '2026': { rev: 20000, op: 1, net: 900 } }, actual: { '2025': { rev: 5000, op: 1, net: 400, fs: '별도' as const } } } };
    const [s] = estimateSheets({ rows: estimateRows(rs, data, r => r.offer.underwriters), trackOf: () => '', brokers: [] });
    expect(s.rows.map(r => [r[0], r[4], r[6], r[7], r[8]])).toEqual([['가', '2025', 100, 50, 0.5], ['가', '2026', 200, null, null]]);
  });
  it('보유 물량: 취득금액이 없으면 취득가로 셈하고, 행사가 미달은 손실로 적지 않는다', () => {
    const [s] = holdingSheets([{ recordId: 'a', company: '가', broker: 'KB', kind: 'warrant', shares: 1000, pricePerShare: 20000, source: 'u' }], { a: { latest: 10000, latestDate: '2026-12-23' } });
    expect(s.rows[0].slice(4, 11)).toEqual([1000, 20000, 10000, '2026-12-23', undefined, 0.2, null]); expect(s.rows[0][13]).toBe('행사가 미달');
  });
  it('모든 시트에서 줄의 칸 수와 제목 수가 같다', () => {
    const [s] = holdingSheets([{ recordId: 'a', company: '가', broker: 'KB', kind: 'obligation', shares: 1, source: 'u' }], {}); expect(s.rows[0]).toHaveLength(s.cols.length);
  });
});
