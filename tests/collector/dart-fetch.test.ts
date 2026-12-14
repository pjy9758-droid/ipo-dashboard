import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fetchDartData } from '../../collector/sources/dart';

const estk = readFileSync('tests/fixtures/dart/estkRs-sample.json', 'utf-8');
const list = JSON.stringify({ status: '000', total_page: 1, list: [
  { corp_code: '00000001', corp_name: '가나다', rcept_no: '20250101000001', report_nm: '증권신고서(지분증권)', rcept_dt: '20250101', corp_cls: 'E' },
  { corp_code: '00000001', corp_name: '가나다', rcept_no: '20250201000002', report_nm: '증권발행실적보고서', rcept_dt: '20250201', corp_cls: 'E' },
] });

afterEach(() => vi.unstubAllGlobals());

describe('fetchDartData', () => {
  it('a document that is not a zip does not stop the whole collection', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('list.json')) return new Response(list);
      if (url.includes('estkRs.json')) return new Response(estk);
      return new Response('<result><status>014</status><message>파일이 존재하지 않습니다.</message></result>');
    });
    const out = await fetchDartData('2025-01-01', '2025-03-01', 'k');
    expect(out.offerings).toHaveLength(1);
    expect(out.offerings[0].priceBandHigh).toBeUndefined();
    expect(out.offerings[0].docMissing).toBe(true);
    expect(out.results).toEqual([]);
  });

  it('an offering whose document was missing is fetched again next time', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      if (url.includes('list.json')) return new Response(list);
      if (url.includes('estkRs.json')) return new Response(estk);
      return new Response('not a zip');
    });
    const first = await fetchDartData('2025-01-01', '2025-03-01', 'k');
    urls.length = 0;
    await fetchDartData('2025-01-01', '2025-03-01', 'k', { dart: first.offerings, results: first.results });
    expect(urls.some(u => u.includes('document.xml'))).toBe(true);
  });
});
