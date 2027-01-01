import { describe, it, expect } from 'vitest';
import { runCollect, type RawData, type CollectDeps } from '../../collector/run';
import type { KindPreReview } from '../../collector/sources/types';

const pr = (name: string, filed: string): KindPreReview =>
  ({ name, market: 'KOSDAQ', preReviewFiled: filed, typeHint: '신규상장', underwriters: [] });
const emptyRaw = (): RawData => ({ preReviews: [], offerings: [], prices: [], dart: [], results: [] });

function deps(over: Partial<CollectDeps> = {}, prev: RawData | null = null) {
  const written: Parameters<CollectDeps['write']>[0][] = [];
  const calls: string[] = [];
  const d: CollectDeps = {
    fetch: {
      kindPreReviews: async (f, t) => { calls.push(`pre ${f} ${t}`); return [pr('신규', '2026-12-01')]; },
      kindOfferings: async () => [], kindPrices: async () => [],
      dart: async () => ({ offerings: [], results: [] }),
    },
    readPrev: () => prev,
    write: files => { written.push(files); },
    now: () => new Date('2026-12-14T22:30:00Z'),   // KST 2026-12-15 07:30
    from: '2025-12-15',
    ...over,
  };
  return { d, written, calls };
}

describe('runCollect', () => {
  it('gives DART candidates their DART corp code from the stock code, so renamed companies still match', async () => {
    let got: { name: string; registrationFiled: string; corpCode?: string }[] = [];
    const { d } = deps();
    d.fetch.kindOfferings = async () => [{ name: '가나다', registrationFiled: '2026-10-01', listing: '2026-11-10', underwriters: [] } as never];
    d.fetch.kindPrices = async () => [{ name: '가나다', listing: '2026-11-10', stockCode: '111110' }, { name: '라마바', listing: '2026-11-30', stockCode: '222220' }] as never;
    d.fetch.dartCorpCodes = async () => ({ '111110': '00000001', '222220': '00000002' });
    d.fetch.dart = async (_f, _t, _p, kind) => { got = kind; return { offerings: [], results: [] }; };
    await runCollect(d);
    expect(got).toContainEqual({ name: '가나다', registrationFiled: '2026-10-01', corpCode: '00000001' });
    expect(got).toContainEqual({ name: '라마바', registrationFiled: '2026-10-16', corpCode: '00000002' });
  });
  it('a corp-code list failure does not stop the run', async () => {
    const { d } = deps();
    d.fetch.dartCorpCodes = async () => { throw new Error('500'); };
    expect(await runCollect(d)).toBe(0);
  });
  it('also lets DART match listed companies missing from the KIND offering list, around 45 days before listing', async () => {
    let got: { name: string; registrationFiled: string }[] = [];
    const { d } = deps();
    d.fetch.kindOfferings = async () => [{ name: '가나다', registrationFiled: '2026-10-01', listing: '2026-11-10', underwriters: [] } as never];
    d.fetch.kindPrices = async () => [{ name: '가나다', listing: '2026-11-10' }, { name: '라마바', listing: '2026-11-30' }] as never;
    d.fetch.dart = async (_f, _t, _p, kind) => { got = kind; return { offerings: [], results: [] }; };
    await runCollect(d);
    expect(got).not.toContainEqual({ name: '가나다', registrationFiled: '2026-09-26' });
    expect(got).toContainEqual({ name: '라마바', registrationFiled: '2026-10-16' });
  });
  it('gives DART the KIND offerings so it can pick out IPO filings', async () => {
    let got: { name: string; registrationFiled: string }[] | undefined;
    const ko = { name: '가나다', registrationFiled: '2026-11-01', underwriters: [] };
    const { d } = deps();
    d.fetch.kindOfferings = async () => [ko as never];
    d.fetch.dart = async (_f, _t, _p, kind) => { got = kind; return { offerings: [], results: [] }; };
    await runCollect(d);
    expect(got?.map(x => x.name)).toContain('가나다');
  });

  it('writes records and meta when every source succeeds', async () => {
    const { d, written } = deps();
    expect(await runCollect(d)).toBe(0);
    expect(written).toHaveLength(1);
    expect(written[0].ipo).toHaveLength(1);
    expect(written[0].meta.updatedAt).toBe('2026-12-14T22:30:00.000Z');
    expect(written[0].meta.sources.kind).toEqual({ ok: true, count: 1 });
    expect(written[0].meta.sources.dart).toEqual({ ok: true, count: 0 });
  });

  it('writes the broker holdings it is given the merged records for', async () => {
    const { d, written } = deps();
    let seen = -1;
    d.fetch.holdings = async (records, _raw, today) => { seen = records.length; expect(today).toBe('2026-12-15');
      return [{ recordId: 'r', company: 'c', broker: '유진', kind: 'warrant', shares: 1, source: '' }]; };
    await runCollect(d);
    expect(seen).toBe(1);
    expect(written[0].holdings).toHaveLength(1);
  });

  it('hands the filings already read for holdings to the next run, so they are not downloaded again', async () => {
    const kept = { '20260101000001': { final: {}, v: 4 } } as never; let got: unknown;
    const { d, written } = deps({}, { ...emptyRaw(), holdingsDocs: kept });
    d.fetch.holdings = async (_r, raw) => { got = raw.holdingsDocs; return []; };
    await runCollect(d); expect(got).toEqual(kept); expect(written[0].raw.holdingsDocs).toEqual(kept);
  });
  it('a failing holdings step leaves its file as it was and the rest is still written', async () => {
    const { d, written } = deps();
    d.fetch.holdings = async () => { throw new Error('DART down'); };
    expect(await runCollect(d)).toBe(0);
    expect(written[0].ipo).toHaveLength(1);
    expect(written[0].holdings).toBeUndefined();
  });

  it('a failing source → nothing written, exit code 1', async () => {
    const { d, written } = deps({ fetch: { ...deps().d.fetch, kindOfferings: async () => { throw new Error('KIND layout changed: x'); } } });
    expect(await runCollect(d)).toBe(1);
    expect(written).toHaveLength(0);
  });

  it('keeps demand results of an offering whose first filing is just outside the window (LG씨엔에스 case)', async () => {
    const off = { corpCode: 'C1', name: '경계사', rceptNo: 'R0', registrationFiled: '2025-12-05', underwriters: [], bandRceptNo: 'R1' };
    const res = { corpCode: 'C1', name: '경계사', rceptNo: 'R1', filed: '2026-01-17', institutionalCompetition: 117.3 };
    const prev = { ...emptyRaw(), dart: [off], results: [res] };
    const { d, written } = deps({}, prev);   // from 2025-12-15: 신고서는 창 밖, 결과 문서는 창 안
    await runCollect(d);
    expect(written[0].raw.results).toContainEqual(res);
  });

  it('keeps previous rows outside the window and replaces rows inside it', async () => {
    const prev = { ...emptyRaw(), preReviews: [pr('옛회사', '2020-03-01'), pr('창안옛값', '2026-11-01')] };
    const { d, written } = deps({}, prev);
    await runCollect(d);
    expect(written[0].raw.preReviews.map(p => p.name).sort()).toEqual(['신규', '옛회사']);
  });

  it('collects KIND in windows of at most one year (price page allows 3 years)', async () => {
    const { d, calls } = deps({ from: '2016-01-01' });
    await runCollect(d);
    expect(calls[0]).toBe('pre 2016-01-01 2016-12-31');
    expect(calls.at(-1)).toBe('pre 2026-01-01 2026-12-15');
  });

  it('validation failure (all records gone) → nothing written', async () => {
    const prev = { ...emptyRaw(), preReviews: Array.from({ length: 10 }, (_, i) => pr(`회사${i}`, '2026-06-01')) };
    const { d, written } = deps({ fetch: { ...deps().d.fetch, kindPreReviews: async () => [] } }, prev);
    expect(await runCollect(d)).toBe(1);
    expect(written).toHaveLength(0);
  });
  it('fetches pre-review financials once per company and keeps them in raw', async () => {
    const url = (n: string) => `https://kind.krx.co.kr/x?bizProcNo=${n}`;
    const prev = { ...emptyRaw(), financials: { [url('old')]: { revenue: 1 } } };
    const { d, written } = deps({}, prev);
    const asked: string[] = [];
    d.fetch.kindPreReviews = async () => [{ ...pr('새회사', '2026-12-01'), kindUrl: url('new') }, { ...pr('옛회사', '2026-11-01'), kindUrl: url('old') }];
    d.fetch.kindDetail = async u => { asked.push(u); return { revenue: 5, netIncome: -2, ceo: '홍길동' }; };
    expect(await runCollect(d)).toBe(0);
    expect(asked).toEqual([url('new')]);
    expect(written[0].raw.financials).toEqual({ [url('old')]: { revenue: 1 }, [url('new')]: { revenue: 5, netIncome: -2, ceo: '홍길동' } });
    const r = written[0].ipo.find(x => x.name === '새회사')!;
    expect(r.financials).toEqual({ revenue: 5, netIncome: -2 });
    expect(r.profile).toEqual({ ceo: '홍길동' });
  });
  it('a failing detail page skips that company only', async () => {
    const { d, written } = deps();
    d.fetch.kindPreReviews = async () => [{ ...pr('가', '2026-12-01'), kindUrl: 'u1' }, { ...pr('나', '2026-12-02'), kindUrl: 'u2' }];
    d.fetch.kindDetail = async u => { if (u === 'u1') throw new Error('503'); return { revenue: 7 }; };
    expect(await runCollect(d)).toBe(0);
    expect(written[0].raw.financials).toEqual({ u2: { revenue: 7 } });
  });
  it('collects news; a news failure does not stop the run', async () => {
    const ok = deps();
    ok.d.fetch.news = async () => [{ title: '공모주 청약', url: 'https://n/1', published: '2026-12-14T00:00:00.000Z' }];
    expect(await runCollect(ok.d)).toBe(0);
    expect(ok.written[0].news).toHaveLength(1);
    const bad = deps();
    bad.d.fetch.news = async () => { throw new Error('429'); };
    expect(await runCollect(bad.d)).toBe(0);
    expect(bad.written[0].news).toBeUndefined();
  });
  it('collects regulator news separately; its failure does not stop the run', async () => {
    const ok = deps();
    ok.d.fetch.policyNews = async () => [{ title: '금융위, IPO 제도 개선', url: 'https://n/2', published: '2026-12-14T00:00:00.000Z' }];
    expect(await runCollect(ok.d)).toBe(0);
    expect(ok.written[0].policyNews).toHaveLength(1);
    const bad = deps();
    bad.d.fetch.policyNews = async () => { throw new Error('429'); };
    expect(await runCollect(bad.d)).toBe(0);
    expect(bad.written[0].policyNews).toBeUndefined();
  });
  it('collects regulator press releases; its failure does not stop the run', async () => {
    const ok = deps();
    ok.d.fetch.press = async () => [{ org: '금융위', title: '코너스톤투자자 제도 도입', url: 'https://www.fsc.go.kr/no010101/1', date: '2026-12-01', files: [] }];
    expect(await runCollect(ok.d)).toBe(0);
    expect(ok.written[0].press).toHaveLength(1);
    const bad = deps();
    bad.d.fetch.press = async () => { throw new Error('reset'); };
    expect(await runCollect(bad.d)).toBe(0);
    expect(bad.written[0].press).toBeUndefined();
  });
  it('collects recent articles per active company, keyed by record id; one failure skips only that company', async () => {
    const ok = deps();
    const asked: string[] = [];
    ok.d.fetch.companyNews = async name => { asked.push(name); return [{ title: `${name} 상장 추진`, url: 'https://n/3', published: '2026-12-14T00:00:00.000Z' }]; };
    expect(await runCollect(ok.d)).toBe(0);
    expect(asked).toEqual(['신규']);
    const byId = ok.written[0].companyNews!;
    expect(Object.values(byId)).toEqual([[expect.objectContaining({ title: '신규 상장 추진' })]]);
    const bad = deps();
    bad.d.fetch.companyNews = async () => { throw new Error('429'); };
    expect(await runCollect(bad.d)).toBe(0);
    expect(bad.written[0].companyNews).toBeUndefined();   // 모두 실패하면 이전 파일을 그대로 둔다
  });
  it('collects recent DART filings per active company with a DART code, newest first', async () => {
    const withCode = (d: CollectDeps) => {
      d.fetch.kindOfferings = async () => [{ name: '신규', registrationFiled: '2026-12-05', underwriters: [] } as never];
      d.fetch.dart = async () => ({ offerings: [{ corpCode: 'C9', name: '신규', rceptNo: 'R9', registrationFiled: '2026-12-05', underwriters: [], bandRceptNo: 'R9' }], results: [] });
    };
    const ok = deps(); withCode(ok.d);
    const asked: string[] = [];
    ok.d.fetch.disclosures = async corp => { asked.push(corp);
      return [{ rceptNo: '20261201000001', date: '2026-12-01', title: '증권신고서(지분증권)' }, { rceptNo: '20261210000001', date: '2026-12-10', title: '[발행조건확정]증권신고서(지분증권)' }]; };
    expect(await runCollect(ok.d)).toBe(0);
    expect(asked).toEqual(['C9']);
    const by = ok.written[0].disclosures!;
    expect(Object.values(by)[0].map(x => x.date)).toEqual(['2026-12-10', '2026-12-01']);
    const bad = deps(); withCode(bad.d);
    bad.d.fetch.disclosures = async () => { throw new Error('020'); };
    expect(await runCollect(bad.d)).toBe(0);
    expect(bad.written[0].disclosures).toBeUndefined();   // 모두 실패하면 이전 파일을 그대로 둔다
  });
});

describe('상장 당일 장중 가격이 이전 수집에 남아 있을 때', () => {
  it('drops a saved price for today\'s listing before the close, so +0.0% does not carry over', async () => {
    const prev = emptyRaw();
    prev.prices = [{ name: '오늘사', listing: '2026-12-15', firstDayClose: 6000 } as never];
    const { d, written } = deps({}, prev);       // KST 2026-12-15 07:30
    await runCollect(d);
    const raw = written.at(-1)!.raw as RawData;
    expect(raw.prices.find(p => p.name === '오늘사')?.firstDayClose).toBeUndefined();
  });
});

describe('심사 명단으로 신고서 찾기', () => {
  it('hands DART the approved companies of the last year and a half, leaving out mergers and withdrawals', async () => {
    const { d } = deps(); let got: unknown;
    const pr = (name: string, x: object = {}) => ({ name, market: 'KOSDAQ', preReviewFiled: '2026-08-01', reviewResult: '2026-10-01', outcome: 'approved', underwriters: [], ...x });
    d.now = () => new Date('2026-12-25T03:00:00Z');
    d.fetch.kindPreReviews = async (f: string, t: string) => [pr('승인사'), pr('철회사', { outcome: 'withdrawn' }), pr('심사사', { outcome: undefined }), pr('합병사', { typeHint: '스팩 소멸합병' }), pr('옛회사', { preReviewFiled: '2025-01-01' })].filter(x => x.preReviewFiled >= f && x.preReviewFiled <= t) as never;
    d.fetch.dart = async (...a: unknown[]) => { got = a[4]; return { offerings: [], results: [] }; };
    await runCollect(d); expect(got).toEqual([{ name: '승인사', filed: '2026-08-01' }]);
  });
});

describe('오래된 상장사의 현재가', () => {
  const old = { name: '옛상장', listing: '2017-05-12', firstDayClose: 9000, month1: 8000, latest: 7000, latestDate: '2026-12-21' };
  const gone = { ...old, name: '상장폐지' };
  const prev = () => ({ ...emptyRaw(), prices: [old, gone] as never[] });
  it('수집 기간보다 오래된 상장사도 현재가를 새로 받고, 이번에 안 온 회사의 값은 남긴다', async () => {
    const { d, written } = deps({ pricesFrom: '2016-01-01' }, prev());
    const asked: string[] = [];
    d.fetch.kindPrices = async f => { asked.push(f.slice(0, 4)); return f.startsWith('2017') ? [{ ...old, latest: 7500, latestDate: '2026-12-15' }] as never : []; };
    await runCollect(d);
    expect(asked).toEqual(['2025', '2026', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025']);   // 최근 구간 먼저
    expect(written[0].raw.prices).toEqual([{ ...old, latest: 7500, latestDate: '2026-12-15' }, gone]);
  });
  it('오래된 상장사의 주가를 못 받아도 수집은 끝까지 간다', async () => {
    const { d, written } = deps({ pricesFrom: '2016-01-01' }, prev());
    d.fetch.kindPrices = async f => { if (f < '2025') throw new Error('KIND 응답 없음'); return []; };
    expect(await runCollect(d)).toBe(0);
    expect(written[0].raw.prices).toEqual([old, gone]);
  });
});
