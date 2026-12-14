import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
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

  it('when the final-terms file is gone, reads band and results from the prospectus filed with it', async () => {
    const old = JSON.stringify({ status: '000', total_page: 1, list: [
      { corp_code: '00000001', corp_name: '가나다', rcept_no: '20160105000511', report_nm: '증권신고서(지분증권)', rcept_dt: '20160105', corp_cls: 'K' },
      { corp_code: '00000001', corp_name: '가나다', rcept_no: '20160129000145', report_nm: '[발행조건확정]증권신고서(지분증권)', rcept_dt: '20160129', corp_cls: 'K' },
      { corp_code: '00000001', corp_name: '가나다', rcept_no: '20160129000151', report_nm: '[기재정정]투자설명서', rcept_dt: '20160129', corp_cls: 'K' },
    ] });
    const prospectus = '<DOCUMENT><P>주당 공모희망가액 17,000원 ~ 22,000원</P>'
      + readFileSync('tests/fixtures/dart/prospectus-2016-20160129000151.xml', 'utf-8').replace(/^<\?xml[^>]*>/, '') + '</DOCUMENT>';
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('list.json')) return new Response(old);
      if (url.includes('estkRs.json')) return new Response(estk);
      if (url.includes('rcept_no=20160129000151'))
        return new Response(zipSync({ '20160129000151.xml': strToU8(prospectus) }));
      return new Response('<result><status>014</status><message>파일이 존재하지 않습니다.</message></result>');
    });
    const out = await fetchDartData('2016-01-01', '2016-03-01', 'k', undefined, [{ name: '가나다', registrationFiled: '2016-01-05' }]);
    expect(out.offerings[0]).toMatchObject({ priceBandLow: 17000, priceBandHigh: 22000 });
    expect(out.offerings[0].docMissing).toBeUndefined();
    expect(out.results[0]).toMatchObject({ rceptNo: '20160129000145', institutionalCompetition: 531.1 });
  });
});
