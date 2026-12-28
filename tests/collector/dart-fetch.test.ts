import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { cachedCorpCodes, fetchDartData, fetchDartList } from '../../collector/sources/dart';
import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

  it('reads schedule, syndicate, allotment and summary financials; full document comes from the latest prospectus', async () => {
    const lst = JSON.stringify({ status: '000', total_page: 1, list: [
      { corp_code: '00566418', corp_name: '엠디에스코리아', rcept_no: '20261117000221', report_nm: '증권신고서(지분증권)', rcept_dt: '20261117', corp_cls: 'E' },
      { corp_code: '00566418', corp_name: '엠디에스코리아', rcept_no: '20261211000512', report_nm: '[발행조건확정]증권신고서(지분증권)', rcept_dt: '20261211', corp_cls: 'E' },
      { corp_code: '00566418', corp_name: '엠디에스코리아', rcept_no: '20261211000519', report_nm: '[기재정정]투자설명서', rcept_dt: '20261211', corp_cls: 'E' },
    ] });
    const prospectus = readFileSync('tests/fixtures/dart/prospectus-mds-20261211000519.xml', 'utf-8');
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('list.json')) return new Response(lst);
      if (url.includes('estkRs.json')) return new Response(estk);
      const m = /rcept_no=(\d+)/.exec(url);
      if (m) asked.push(m[1]);
      if (m?.[1] === '20261211000519') return new Response(zipSync({ '20261211000519.xml': strToU8(prospectus) }));
      if (m?.[1] === '20261211000512') return new Response(zipSync({ '20261211000512.xml': strToU8(prospectus.replace(/요약재무|자산총계/g, 'x')) }));
      return new Response('not a zip');
    });
    const out = await fetchDartData('2026-11-01', '2026-12-15', 'k');
    const o = out.offerings[0];
    expect(asked).toEqual(['20261211000512', '20261211000519', '20261117000221']);   // 밴드 문서에 희망가 범위가 없어 투자설명서를, 요약표가 없어 처음 신고서도 읽음. 같은 문서는 한 번만
    expect(o).toMatchObject({ faceValue: 500, paymentDate: '2026-12-17', refundDate: '2026-12-17', secondaryShares: 250000,
      syndicate: [{ name: '미래에셋증권', role: '대표', shares: 2250000, amount: 21375000000, fee: 770568750 }], depositRate: { institution: 0, retail: 50 },
      allotment: { institution: { pct: [75, 75] } } });
    expect(o.statements?.[0]).toMatchObject({ year: 2026, interim: true });
    expect(o.statements?.[1]).toMatchObject({ year: 2025, revenue: 97972 });
  });

  it('an offering cached before the detail fields existed is read again once', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { urls.push(url);
      if (url.includes('list.json')) return new Response(list);
      if (url.includes('estkRs.json')) return new Response(estk);
      return new Response('not a zip'); });
    const old = { corpCode: '00000001', name: '가나다', rceptNo: '20250101000001', registrationFiled: '2025-01-01', underwriters: [], bandRceptNo: '20250101000001' };
    await fetchDartData('2025-01-01', '2025-03-01', 'k', { dart: [old], results: [] });
    expect(urls.some(u => u.includes('estkRs.json'))).toBe(true);
  });
});

describe('밸류에이션 빈칸 보충', () => {
  const twoDocs = JSON.stringify({ status: '000', total_page: 1, list: [
    { corp_code: '00000001', corp_name: '가나다', rcept_no: '20250930000546', report_nm: '증권신고서(지분증권)', rcept_dt: '20250930', corp_cls: 'E' },
    { corp_code: '00000001', corp_name: '가나다', rcept_no: '20251117000056', report_nm: '[발행조건확정]증권신고서(지분증권)', rcept_dt: '20251117', corp_cls: 'E' },
  ] });
  const zip = (no: string, body: string) => new Response(zipSync({ [`${no}.xml`]: strToU8(`<DOCUMENT><P>${body}</P></DOCUMENT>`) }));
  const first = readFileSync('tests/fixtures/dart/valuation-aromatica.txt', 'utf-8');
  const stub = (urls: string[]) => vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url);
    if (url.includes('list.json')) return new Response(twoDocs);
    if (url.includes('estkRs.json')) return new Response(estk);
    if (url.includes('rcept_no=20250930000546')) return zip('20250930000546', first);
    if (url.includes('rcept_no=20251117000056')) return zip('20251117000056', '주당 공모희망가액 6,000원 ~ 8,000원 (요약표 없음)');
    return new Response('not a zip');
  });

  it('when the final-terms filing has no valuation table, reads it from the first filing', async () => {
    stub([]);
    const out = await fetchDartData('2025-09-01', '2025-12-01', 'k');
    expect(out.offerings[0].valuation).toMatchObject({ model: 'PER', multiple: 25.98, perShare: 9994 });
  });
  it('an offering already collected with gaps is filled once, then left alone', async () => {
    const urls: string[] = [];
    stub(urls);
    const base = await fetchDartData('2025-09-01', '2025-12-01', 'k');
    const gap = { ...base.offerings[0], valuation: { model: 'PER', perShare: 9994 } }; delete (gap as { valFix?: number }).valFix;
    urls.length = 0;
    const again = await fetchDartData('2025-09-01', '2025-12-01', 'k', { dart: [gap], results: base.results });
    expect(again.offerings[0].valuation).toMatchObject({ multiple: 25.98 });
    expect(urls.some(u => u.includes('document.xml'))).toBe(true);
    urls.length = 0;
    await fetchDartData('2025-09-01', '2025-12-01', 'k', { dart: again.offerings, results: again.results });
    expect(urls.some(u => u.includes('document.xml'))).toBe(false);
  });
});

describe('수요예측 결과 빈칸 보충', () => {
  const list = JSON.stringify({ status: '000', total_page: 1, list: [
    { corp_code: '00000001', corp_name: '가나다', rcept_no: '20250930000546', report_nm: '증권신고서(지분증권)', rcept_dt: '20250930', corp_cls: 'E' },
    { corp_code: '00000001', corp_name: '가나다', rcept_no: '20251117000056', report_nm: '[발행조건확정]증권신고서(지분증권)', rcept_dt: '20251117', corp_cls: 'E' },
  ] });
  it('a result collected without the rate is read again once, keeping what was already there', async () => {
    const urls: string[] = [];
    const body = '<P>(가) 수요예측 참여 내역</P><TABLE><TR><TD>구분</TD><TD>합계</TD></TR><TR><TD>경쟁률(주2)</TD><TD>743.49</TD></TR></TABLE>';
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      if (url.includes('list.json')) return new Response(list);
      if (url.includes('estkRs.json')) return new Response(estk);
      if (url.includes('rcept_no=20251117000056')) return new Response(zipSync({ '20251117000056.xml': strToU8(`<DOCUMENT>${body}</DOCUMENT>`) }));
      return new Response('not a zip');
    });
    const base = await fetchDartData('2025-09-01', '2025-12-01', 'k');
    const old = base.results.map(r => { const o = { ...r, bids: { above: 1, top: 2, within: 0, bottom: 0, below: 0 }, finalPrice: 8000 }; delete o.resFix; delete o.institutionalCompetition; return o; });
    urls.length = 0;
    const again = await fetchDartData('2025-09-01', '2025-12-01', 'k', { dart: base.offerings, results: old });
    expect(again.results[0]).toMatchObject({ institutionalCompetition: 743.49, finalPrice: 8000, bids: { top: 2 } });
    urls.length = 0;
    await fetchDartData('2025-09-01', '2025-12-01', 'k', { dart: again.offerings, results: again.results });
    expect(urls.some(u => u.includes('document.xml'))).toBe(false);
  });
});

describe('회사번호 파일', () => {
  it('is downloaded once a run: the later steps read the copy saved by the first', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'corp-')), file = join(dir, 'corp.json'); let n = 0;
    const get = async () => { n++; return { '005930': '00126380' }; };
    expect(await cachedCorpCodes(file, get)).toEqual({ '005930': '00126380' }); expect(await cachedCorpCodes(file, get)).toEqual({ '005930': '00126380' }); expect(n).toBe(1);
    utimesSync(file, new Date(Date.now() - 13 * 3600e3), new Date(Date.now() - 13 * 3600e3)); await cachedCorpCodes(file, get); expect(n).toBe(2);   // 반나절 지난 것은 새로 받는다
    writeFileSync(file, '깨진 파일'); await cachedCorpCodes(file, get); expect(n).toBe(3);
  });
});

describe('공시 목록은 주식 신고만', () => {
  it('asks for equity filings and depositary receipts only, not every bond and derivative filing', async () => {
    const asked: string[] = []; const was = globalThis.fetch;
    globalThis.fetch = (async (u: string) => { asked.push(String(u)); return new Response(JSON.stringify({ status: '013', list: [] })); }) as never;
    try { await fetchDartList('2026-12-01', '2026-12-24', 'k'); } finally { globalThis.fetch = was; }
    expect(asked.map(u => /pblntf[a-z_]*=\w+/.exec(u)![0])).toEqual(['pblntf_detail_ty=C001', 'pblntf_detail_ty=C005']);
  });
});
