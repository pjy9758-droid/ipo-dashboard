// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { CompanyDetail } from '@/components/CompanyDetail';
import { rec } from '../helpers/record';

afterEach(cleanup);

const full = rec({
  id: '00566418-20260701', name: '엠디에스코리아', market: 'KOSDAQ', corpCode: '00566418', reviewOutcome: 'approved',
  dates: { preReviewFiled: '2026-07-01', reviewResult: '2026-09-10', registrationFiled: '2026-11-17',
    demandForecastStart: '2026-12-03', demandForecastEnd: '2026-12-09', subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15', listing: '2026-12-23',
    payment: '2026-12-17', refund: '2026-12-17', allotmentNotice: '2026-12-17' },
  offer: { priceBandLow: 9500, priceBandHigh: 11500, finalPrice: 11500, shares: 2250000, amountKrw: 25_875_000_000, underwriters: ['미래에셋증권'],
    faceValue: 500, secondaryShares: 250000, syndicate: [{ name: '미래에셋증권', role: '대표', shares: 2250000 }],
    allotment: { institution: { pct: [75, 75], shares: [1687500, 1687500] }, retail: { pct: [25, 30], shares: [562500, 675000] } },
    depositRate: { institution: 0, retail: 50 } },
  profile: { ceo: '홍희숙', companyType: '중소일반', address: '경기도 화성시', homepage: 'www.mds.co.kr', phone: '031-000-0000',
    largestHolder: '홍희숙', largestHolderPct: 41 },
  statements: [{ year: 2025, revenue: 97972, operatingIncome: 7574, netIncome: 6512, equity: 53818, capital: 1095, liabilities: 33650, currentAssets: 27605, currentLiabilities: 18138 },
    { year: 2024, revenue: 94120, operatingIncome: 7888, netIncome: 6559, equity: 48106, capital: 1095 }],
  results: { institutionalCompetition: 879.92, lockupRatio: 0.0107, retailCompetition: 523.63 },
  financials: { industry: '반도체 제조업', revenue: 55983, pretaxIncome: 8100, netIncome: 7236, equity: 30500 },
  prices: { firstDayClose: 23000, month1: 17250, latest: 5750, latestDate: '2027-02-10' },
  links: { dart: 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261117000221', kind: 'https://kind.krx.co.kr/x' },
});

describe('CompanyDetail', () => {
  it('says where the post-listing prices come from', () => {
    render(<CompanyDetail record={rec({})} today="2026-12-15" />);
    expect(screen.getByText(/KIND 공모가 대비 주가 기준/)).toBeTruthy();
  });
  it('shows first-day return against the final price', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.getByTestId('first-day-return').textContent).toBe('+100.0%');
  });
  it('shows the current price with its date and change vs the offer price', () => {
    render(<CompanyDetail record={full} today="2027-02-11" />);
    expect(screen.getByTestId('price-latest').textContent).toContain('5,750원');
    expect(screen.getByTestId('price-latest').textContent).toContain('-50.0%');
    expect(screen.getByText(/27.2.10 기준/)).toBeTruthy();
    expect(screen.getByTestId('price-month1').textContent).toContain('+50.0%');
  });
  it('거래소 값이 없는 회사의 재무 요약은 신고서 값과 출처로 채운다', () => {
    render(<CompanyDetail record={rec({ dates: { preReviewFiled: '2017-04-01', listing: '2017-09-27' }, financials: undefined, statements: [{ year: 2016, revenue: 38882, operatingIncome: 12285, netIncome: 12849, equity: 18393 }] } as never)} today="2026-12-15" />);
    expect(screen.getByRole('heading', { name: '재무 요약 (2016년) 증권신고서의 최근 사업연도' })).toBeTruthy(); expect(screen.getByTestId('financials').textContent).toMatch(/매출액389억영업이익123억/);
  });
  it('상장 뒤 정정된 실적은 재무 요약 아래에 출처와 함께 한 줄로 적고, 없으면 적지 않는다 (제일엠앤에스)', () => {
    const r = rec({ dates: { listing: '2024-04-30' }, statements: [{ year: 2023, revenue: 143173, operatingIncome: 1763, netIncome: -4363, equity: 49682 }] } as never);
    const { rerender } = render(<CompanyDetail record={r} today="2026-12-14" restated={{ year: 2023, revenue: 58357, operatingIncome: -7661, report: 2024, filed: '2026-10-29', rceptNo: '20261029000321' }} />);
    const n = screen.getByTestId('restated'); expect(n.textContent).toBe('상장 뒤 2023년 매출액 584억, 영업이익 -77억으로 정정됨 (2024년 사업보고서, 26.10.29 제출)'); expect(n.querySelector('a')!.getAttribute('href')).toBe('https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261029000321');
    expect(screen.getByTestId('financials').textContent).toContain('1,432억');
    rerender(<CompanyDetail record={r} today="2026-12-14" />); expect(screen.queryByTestId('restated')).toBeNull();
  });
  it('재무 요약 heading names the (estimated) fiscal year', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.getByRole('heading', { name: /재무 요약 \(\d{4}년\)/ })).toBeTruthy();
  });
  it('is laid out in our own order: key figures, then the IPO steps, then the company', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    const heads = screen.getAllByRole('heading', { level: 2 }).map(h => h.firstChild?.textContent?.trim());
    expect(heads.slice(0, 7)).toEqual(['상장 후 성과', '회사 정보', '재무 요약', '공모가 산정', '수요예측·청약', '인수단', '유통가능물량과 보호예수']);
    const kf = screen.getByTestId('keyfacts');
    expect(within(kf).getAllByRole('term').map(t => t.textContent)).toEqual(['확정공모가', '공모금액', '공모 시총', '기관경쟁률', '일반경쟁률', '첫날 수익률']);
    for (const old of ['기업 개요', '공모 정보', '청약 일정', '주간사', '총 공모 주식 수', '진행 상황', '본점 소재지', '기관투자자 등'])
      expect(screen.queryByText(old)).toBeNull();
  });
  it('shows the latest financials from the pre-review filing', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    const f = screen.getByTestId('financials');
    expect(f.textContent).toContain('560억');
    expect(f.textContent).toContain('72억');
    expect(f.textContent).toContain('305억');
    expect(screen.getByTestId('profile').textContent).toContain('반도체 제조업');
  });
  it('기업 개요 shows the KIND profile', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    const p = screen.getByTestId('profile');
    for (const t of ['홍희숙', '중소일반', '경기도 화성시', 'www.mds.co.kr', '031-000-0000', '홍희숙 41%']) expect(p.textContent).toContain(t);
  });
  it('공모 정보 splits new and existing shares and lists the syndicate', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    const o = screen.getByTestId('offer');
    expect(o.textContent).toContain('신주모집 2,000,000주 (88.89%)');
    expect(o.textContent).toContain('구주매출 250,000주 (11.11%)');
    expect(o.textContent).toContain('500원');
    expect(within(screen.getByTestId('syndicate')).getByText('대표')).toBeTruthy();
  });
  it('청약 일정 shows dates, group allotment and deposit rates', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    const sc = screen.getByTestId('schedule');
    expect(sc.textContent).toContain('26.12.17');
    expect(sc.textContent).toContain('1,687,500주 (75%)');
    expect(sc.textContent).toContain('562,500~675,000주 (25~30%)');
    expect(sc.textContent).toContain('기관 0%, 일반 50%');
  });
  it('최근 기사 lists the company articles with outlet and date, opening in a new tab', () => {
    const news = [{ title: '엠디에스코리아 수요예측 흥행', source: '연합뉴스', url: 'https://news.google.com/rss/articles/1', published: '2026-12-12T01:00:00.000Z' }];
    render(<CompanyDetail record={full} today="2026-12-24" news={news} />);
    const box = screen.getByTestId('company-news');
    const a = within(box).getByRole('link', { name: /수요예측 흥행/ });
    expect(a.getAttribute('href')).toBe('https://news.google.com/rss/articles/1');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(box.textContent).toContain('연합뉴스');
    expect(box.textContent).toContain('12.12');
  });
  it('no articles → no 최근 기사 section', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.queryByTestId('company-news')).toBeNull();
  });
  it('no 본질가치 분석 section (removed at user request)', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.queryByTestId('valuation')).toBeNull();
    expect(screen.queryByText(/본질가치/)).toBeNull();
  });
  it('shows competition, lock-up and band position', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.getByText('879.9:1')).toBeTruthy();
    expect(screen.getByText('1.07%')).toBeTruthy();
    expect(screen.getByText('523.6:1')).toBeTruthy();
    expect(screen.getAllByText('밴드 상단')[0]).toBeTruthy();
  });
  it('missing values before listing say when they come', () => {
    render(<CompanyDetail record={rec({ name: '빈회사', dates: { preReviewFiled: '2026-11-01' } })} today="2026-12-24" />);
    expect(screen.getByTestId('first-day-return').textContent).toBe('상장 후 공개');
    expect(screen.getByTestId('competition').textContent).toBe('수요예측 후 공개');
    cleanup(); render(<CompanyDetail record={rec({ name: '빈회사', dates: { listing: '2026-11-01' } })} today="2026-12-24" />); expect(screen.getByTestId('competition').textContent).toBe('—');   // 상장한 회사는 줄표
  });
  it('links to DART and KIND originals', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.getAllByRole('link', { name: /DART/ }).map(a => a.getAttribute('href'))).toContain(full.links.dart);   // 메뉴에도 'DART 공시'가 있음
    expect(screen.getByRole('link', { name: /KIND/ }).getAttribute('href')).toBe(full.links.kind);
  });
});

describe('adjusted offer price', () => {
  it('shows KIND (수정) 공모가 and computes the return from it', () => {
    render(<CompanyDetail record={rec({ dates: { listing: '2018-08-01' }, offer: { finalPrice: 12_000, underwriters: [] }, prices: { adjOfferPrice: 30_782, firstDayClose: 29_757 } })} today="2026-12-16" />);
    expect(screen.getByTestId('adj-offer').textContent).toContain('30,782원');
    expect(screen.getByTestId('first-day-return').textContent).toBe('-3.3%');
  });
});

describe('DART 공시', () => {
  it('lists recent DART filings linked to the DART viewer, or nothing when none', () => {
    const ds = [{ rceptNo: '20261210000001', date: '2026-12-10', title: '[발행조건확정]증권신고서(지분증권)' }];
    render(<CompanyDetail record={rec({})} today="2026-12-15" disclosures={ds} />);
    const sec = screen.getByTestId('disclosures');
    const a = within(sec).getByRole('link', { name: /발행조건확정/ });
    expect(a.getAttribute('href')).toBe('https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261210000001');
    expect(sec.textContent).toContain('12.10');
    cleanup();
    render(<CompanyDetail record={rec({})} today="2026-12-15" />);
    expect(screen.queryByTestId('disclosures')).toBeNull();
  });
});

describe('일정 연기 안내', () => {
  it('shows the earlier and new schedule and band', () => {
    const p = rec({ id: 'pgt', name: '연기사', reviewOutcome: 'approved',
      dates: { registrationFiled: '2026-11-20', demandForecastStart: '2027-01-15', subscriptionStart: '2027-01-26', subscriptionEnd: '2027-01-27' },
      offer: { priceBandLow: 15000, priceBandHigh: 18000 },
      postponed: { demandForecastStart: '2026-12-08', subscriptionStart: '2026-12-17', priceBandLow: 18000, priceBandHigh: 20000 } });
    render(<CompanyDetail record={p} today="2026-12-17" />);
    const n = screen.getByTestId('postponed-note').textContent!;
    expect(n).toContain('일정 연기');
    expect(n).toContain('수요예측 12.8 → 1.15');
    expect(n).toContain('청약 12.17 → 1.26');
    expect(n).toContain('희망공모가 18,000~20,000원 → 15,000~18,000원');
  });
});


describe('같은 기간 지수', () => {
  it('shows the same-market index return since listing and the gap', () => {
    const r = rec({ id: 'z', market: 'KOSDAQ', dates: { listing: '2025-05-02' }, offer: { finalPrice: 10_000 }, prices: { latest: 12_000, latestDate: '2026-12-16' } });
    const idx = { latest: '2026-12-16', KOSPI: {}, KOSDAQ: { '2025-05-02': 800, '2026-12-16': 720 } };
    render(<CompanyDetail record={r} today="2026-12-17" index={idx} />);
    expect(screen.getByTestId('index-return').textContent).toBe('코스닥 -10.0% (지수 대비 +30.0%p)');
  });
});

describe('2년·3년 후 주가', () => {
  it('shows the KRX close and return 2 and 3 years after listing, with the date', () => {
    const r = rec({ id: 'a', dates: { listing: '2023-03-10' }, offer: { finalPrice: 10_000 } });
    render(<CompanyDetail record={r} today="2026-12-15"
      long={{ now: { a: 1 }, byId: { a: { year2: { date: '2025-03-10', close: 15_000, shares: 1 }, year3: { missing: true } } } }} />);
    expect(screen.getByTestId('price-year2').textContent).toBe('15,000원 +50.0% (25.3.10)');
    expect(screen.getByTestId('price-year3').textContent).toBe('—');
  });
  it('분할이 그날 전인지 뒤인지 몰라 수익률을 못 셈하면, 조정 전 가격이라고 밝힌다', () => {
    const r = rec({ id: 'a', dates: { listing: '2023-03-10' }, offer: { finalPrice: 8_000 }, prices: { adjOfferPrice: 2_383, firstDayClose: 2_728 } } as never);
    render(<CompanyDetail record={r} today="2026-12-15" long={{ now: { a: 300 }, byId: { a: { year2: { date: '2025-03-10', close: 8_100, shares: 900 } } } }} />);
    expect(screen.getByTestId('price-year2').textContent).toBe('8,100원 (25.3.10, 분할·병합 반영 전)');
  });
  it('leaves the rows out before the company is 2 years listed', () => {
    render(<CompanyDetail record={rec({ id: 'b', dates: { listing: '2026-03-10' }, offer: { finalPrice: 10_000 } })} today="2026-12-15" />);
    expect(screen.queryByTestId('price-year2')).toBeNull();
  });
});

import type { AiBrief } from '@/lib/ai-brief';
describe('AI 한눈 요약', () => {
  const brief: AiBrief = { rcept: '20261216000296', at: '2026-12-19', model: 'claude-opus-5-5',
    summary: '이차전지 전해질을 만든다.', summaryOk: true, valuation: 'PER 16.34배, 할인율 27.49%~12.99%.', valuationOk: true,
    risks: [{ title: '증설자금', detail: '640억원 별도 조달', ok: true }, { title: '근거 없음', detail: '?', ok: false }],
    themes: ['2차전지'], amendment: { changed: true, note: '밴드 인하, 일정 연기',
      items: [{ field: '희망공모가', before: '18,000원 ~ 20,000원', after: '15,000원 ~ 18,000원' }] } };
  it('shows the summary, checked risks and amendment changes, labelled as AI with the filing link', () => {
    render(<CompanyDetail record={rec({})} today="2026-12-19" brief={brief} />);
    const box = screen.getByTestId('ai-brief');
    expect(box.textContent).toContain('이차전지 전해질을 만든다.');
    expect(box.textContent).not.toContain('PER 16.34배');   // 공모가 산정은 아래 비교회사·공모가 산정 칸과 겹쳐서 뺌
    expect(box.textContent).toContain('640억원 별도 조달');
    expect(box.textContent).not.toContain('근거 없음');
    expect(within(box).getByTestId('amend').textContent).toContain('18,000원 ~ 20,000원');
    expect(within(box).getByTestId('amend').textContent).toContain('15,000원 ~ 18,000원');
    expect(box.textContent).toContain('투자 권유 아님');
    expect(within(box).getByRole('link', { name: /신고서/ }).getAttribute('href')).toContain('rcpNo=20261216000296');
  });
  it('hides a summary whose quote was not found in the filing', () => {
    render(<CompanyDetail record={rec({})} today="2026-12-19" brief={{ ...brief, summaryOk: false, valuationOk: false }} />);
    expect(screen.getByTestId('ai-brief').textContent).not.toContain('이차전지 전해질을 만든다.');
  });
  it('has no AI box without a brief', () => {
    render(<CompanyDetail record={rec({})} today="2026-12-19" />);
    expect(screen.queryByTestId('ai-brief')).toBeNull();
  });
});

describe('상장 당일 장중 가격', () => {
  it('marks the first-day return and price as intraday with the time', () => {
    const r = { ...full, prices: { firstDayClose: 21750, liveAt: '14:20' } };
    render(<CompanyDetail record={r} today="2026-12-21" />);
    expect(screen.getByTestId('first-day-return').textContent).toBe('+89.1%');
    expect(screen.getByTestId('live-at').textContent).toBe('장중 14:20 기준');
    expect(screen.getByText('현재가')).toBeTruthy();
  });
  it('no intraday mark once it is the close', () => {
    render(<CompanyDetail record={full} today="2026-12-24" />);
    expect(screen.queryByTestId('live-at')).toBeNull();
    expect(screen.getByText('첫날 종가')).toBeTruthy();
  });
});

describe('수요예측 막대', () => {
  const bids = { above: 11, top: 1878, within: 2, bottom: 21, below: 7 };
  it('shows how the institutions bid, with counts and shares, right under the key figures', () => {
    render(<CompanyDetail record={{ ...full, results: { ...full.results, bids } }} today="2026-12-24" />);
    const box = screen.getByTestId('bid-mix');
    expect(screen.getByTestId('keyfacts').nextElementSibling).toBe(box);
    expect([...box.querySelectorAll('[data-seg]')].map(e => e.getAttribute('data-seg'))).toEqual(['상단 초과', '상단', '밴드 내', '하단', '하단 미만']);
    expect([...box.querySelectorAll('dl > div')].map(e => e.textContent)).toEqual(['상단 초과1%11건', '상단98%1,878건', '밴드 내<1%2건', '하단1%21건', '하단 미만<1%7건']);
    expect(box.textContent).toContain('기관 1,919곳');
  });
  it('is left out without bids, for a fixed price, and for a SPAC', () => {
    const none = (x: Partial<typeof full>) => { render(<CompanyDetail record={{ ...full, results: { ...full.results, bids }, ...x }} today="2026-12-24" />); expect(screen.queryByTestId('bid-mix')).toBeNull(); cleanup(); };
    none({ results: full.results }); none({ listingType: 'spac' }); none({ offer: { ...full.offer, priceBandHigh: undefined } });
  });
});

describe('기술평가 등급', () => {
  it('shows the grade beside the track and the agencies in 회사 정보', () => {
    const r = rec({ id: 'g', name: '등급회사', track: 'tech' });
    const { unmount } = render(<CompanyDetail record={r} today="2026-12-22" grade={{ g: ['A', 'BBB'], a: ['나이스디앤비', '한국발명진흥회'], o: true }} />);
    expect(screen.getByRole('banner').textContent).toContain('기술평가 A, BBB'); expect(screen.getByTestId('tech-grade').textContent).toBe('나이스디앤비 A한국발명진흥회 BBB'); unmount();
    render(<CompanyDetail record={r} today="2026-12-22" />); expect(screen.queryByTestId('tech-grade')).toBeNull();
  });
});

describe('상장 트랙 근거', () => {
  it('shows the track with the sentence it rests on, linked to the filing', () => {
    const r = rec({ id: 't', name: '트랙회사', track: 'growth', links: { dart: 'https://dart.fss.or.kr/x' } });
    const { unmount } = render(<CompanyDetail record={r} today="2026-12-22" trackWhy={{ by: '증권신고서', q: '당사는 성장성추천 적용 기업입니다.' }} />);
    expect(screen.getByTestId('track-row').textContent).toBe('성장성 추천');
    const why = screen.getByTestId('track-why'); const fold = why.querySelector('details')!; expect(fold.open).toBe(false); expect(fold.querySelector('summary')!.textContent).toBe('근거');
    expect(why.textContent).toBe('근거당사는 성장성추천 적용 기업입니다. 공시 원문'); expect(why.querySelector('a')!.getAttribute('href')).toBe('https://dart.fss.or.kr/x'); unmount();
    render(<CompanyDetail record={r} today="2026-12-22" />); expect(screen.queryByTestId('track-why')).toBeNull(); expect(screen.getByTestId('track-row').textContent).toBe('성장성 추천');
  });
});

describe('스팩합병 상세', () => {
  const merger = { co: '휴럼', spac: '엔에이치기업인수목적16호', keep: 'spac' as const, corpCode: '1', rcept: '20210526000297', coPrice: 12300, spacPrice: 2000, ratio: 6.15, value: 54665812500, newShares: 27332536, board: '2021-01-27', meeting: '2021-06-10', merged: '2021-07-13', listing: '2021-07-27', auditor: '한미회계법인', filed: '2021-05-24' };
  const r = { ...rec({ id: 'h', name: '휴럼', listingType: 'spac_merger', reviewOutcome: 'approved', dates: { preReviewFiled: '2021-01-29', reviewResult: '2021-05-06', registrationFiled: '2021-05-24', listing: '2021-07-27' } }), merger };
  it('빨간 단계는 지금 하고 있는 일: 주주총회가 지나면 합병기일, 합병이 끝나면 상장', () => {
    const now = { ...r, dates: { preReviewFiled: '2026-07-27', reviewResult: '2026-09-28', registrationFiled: '2026-09-29' }, merger: { ...merger, meeting: '2026-11-26', merged: '2026-12-29', listing: undefined } };
    const at = (today: string) => { const { unmount } = render(<CompanyDetail record={now} today={today} />); const c = [...screen.getByTestId('timeline').querySelectorAll('[class*="cur"] span')].map(x => x.textContent).join(), p = document.querySelector('[class*="pill"]')!.textContent; unmount(); return [c, p]; };
    expect(at('2026-11-20')).toEqual(['증권신고서 제출', '신고서 제출']);
    expect(at('2026-11-26')).toEqual(['주주총회', '주주총회']);
    expect(at('2026-12-28')).toEqual(['합병기일', '합병 예정']);
    expect(at('2026-12-29')).toEqual(['합병기일', '합병 예정']);
    expect(at('2026-12-30')).toEqual(['상장', '합병 완료, 상장 대기']);
  });
  it('shows the merger terms and schedule in place of the offering boxes that a SPAC merger does not have', () => {
    render(<CompanyDetail record={r} today="2026-12-23" />);
    const t = screen.getByTestId('merger').textContent!;
    for (const x of ['엔에이치기업인수목적16호', '존속합병', '12,300원', '2,000원', '6.15주', '27,332,536주', '한미회계법인']) expect(t).toContain(x);
    const steps = screen.getByTestId('timeline').textContent!; for (const x of ['주주총회', '21.6.10', '합병기일', '21.7.13', '21.7.27']) expect(steps).toContain(x);
    for (const x of ['수요예측', '청약', '확정공모가', '기관경쟁률', '첫날 수익률', '공모가 산정']) expect(document.querySelector('main')!.textContent).not.toContain(x);
    const k = screen.getByTestId('keyfacts').textContent!; expect(k).toContain('547억'); expect(k).toContain('엔에이치스팩16호');
    expect(k).not.toContain('12,300원');   // 옛 주식 1주 값이라 현재가 옆에 두면 폭락한 것처럼 보인다
    expect(document.querySelector('main')!.textContent).not.toContain('—');   // 모르는 칸은 줄표 대신 뺀다
  });
  it('company overview and the latest annual report fill the other two boxes', () => {
    render(<CompanyDetail record={{ ...r, merger: { ...merger, info: { ceo: '김대표', address: '충북 청주시', homepage: 'www.hurum.co.kr', phone: '043-1', industry: '식품' }, fin: { year: 2025, revenue: 100000, operatingIncome: -500, netIncome: 1200 } } }} today="2026-12-23" />);
    for (const x of ['김대표', '충북 청주시', '식품']) expect(screen.getByTestId('profile').textContent).toContain(x);
    const f = screen.getByTestId('financials'); expect(f.textContent).toContain('1,000억'); expect(f.textContent).toContain('영업이익'); expect(f.parentElement!.textContent).toContain('2025년');
  });
  it('without a merger filing only what is known is shown, not a row of dashes', () => {
    render(<CompanyDetail record={{ ...r, merger: undefined, reviewOutcome: 'withdrawn', preReview: { sponsors: ['키움증권(주)'], type: '스팩 소멸합병' } }} today="2026-12-23" />);
    expect(screen.queryByTestId('keyfacts')).toBeNull(); expect(screen.getByTestId('merger').textContent).toContain('소멸합병'); expect(screen.getByTestId('merger').textContent).not.toContain('—');
  });
});

describe('회사 연혁: 주요 사건', () => {
  const ev = Array.from({ length: 9 }, (_, i) => [`20${10 + i}.03`, `사건${i + 1}`] as [string, string]);
  it('shows the latest six first, and the rest on request', () => {
    render(<CompanyDetail record={rec({ id: 'h1', name: '연혁사', listingType: 'general' })} today="2026-12-23" history={ev} />);
    const box = screen.getByTestId('history'), items = () => [...box.querySelectorAll('li')].map(x => x.textContent);
    expect(items()).toEqual(['2018.03사건9', '2017.03사건8', '2016.03사건7', '2015.03사건6', '2014.03사건5', '2013.03사건4']);
    fireEvent.click(within(box).getByRole('button', { name: '9건 모두 보기' }));
    expect(items()).toHaveLength(9); expect(within(box).getByRole('button', { name: '접기' })).toBeTruthy();
  });
  it('six or fewer need no button, and no history means no box', () => {
    const { rerender } = render(<CompanyDetail record={rec({ id: 'h1', name: '연혁사', listingType: 'general' })} today="2026-12-23" history={ev.slice(0, 4)} />);
    expect(within(screen.getByTestId('history')).queryByRole('button')).toBeNull();
    rerender(<CompanyDetail record={rec({ id: 'h1', name: '연혁사', listingType: 'general' })} today="2026-12-23" history={[]} />);
    expect(screen.queryByTestId('history')).toBeNull();
  });
});

describe('DART 공시 구분', () => {
  it('puts the kind before each title', () => {
    render(<CompanyDetail record={rec({})} today="2026-12-15" disclosures={[{ rceptNo: '20261127000001', date: '2026-11-27', title: '임원ㆍ주요주주특정증권등소유상황보고서' }, { rceptNo: '20261215000001', date: '2026-12-15', title: '주주명부폐쇄기간또는기준일설정', rm: '코' }]} />);
    expect([...screen.getByTestId('disclosures').querySelectorAll('li')].map(li => [...li.children].map(x => x.textContent))).toEqual([
      ['지분공시', '임원ㆍ주요주주특정증권등소유상황보고서', '26.11.27'], ['거래소공시', '주주명부폐쇄기간또는기준일설정', '26.12.15']]);
  });
});

describe('일정의 배정·납입', () => {
  const at = (d: object, today = '2026-12-23') => { render(<CompanyDetail record={rec({ id: 'pay', name: '납입사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-05-19', reviewResult: '2026-08-20', registrationFiled: '2026-08-21', demandForecastStart: '2026-09-23', demandForecastEnd: '2026-10-01', subscriptionStart: '2026-10-07', subscriptionEnd: '2026-10-08', listing: '2026-10-20', ...d } })} today={today} />); return [...screen.getByTestId('timeline').children].map(x => x.textContent); };
  it('sits between 청약 and 상장, naming what happens that day', () => {
    expect(at({ payment: '2026-10-13', refund: '2026-10-13', allotmentNotice: '2026-10-13' }).slice(-3)).toEqual(['청약26.10.7 – 10.8', '배정·납입·환불26.10.13', '상장26.10.20']); cleanup();
    expect(at({ payment: '2026-10-13', allotmentNotice: '2026-10-13' }).at(-2)).toBe('배정·납입26.10.13'); cleanup();
    expect(at({ payment: '2026-10-13', allotmentNotice: '2026-10-12' }).at(-2)).toBe('납입26.10.13');
  });
  it('is left out when the date is not known', () => { const t = at({}); expect(t).toHaveLength(6); expect(t.join('')).not.toContain('납입'); });
});

describe('시가총액', () => {
  const co = (x: object = {}) => rec({ id: 'cap', name: '시총사', dates: { listing: '2026-11-11' }, offer: { underwriters: [], finalPrice: 16400 }, prices: { latest: 6270, latestDate: '2026-12-23' }, profile: { listingShares: 12_000_000 }, ...x } as never);
  const long = { latest: '2026-12-23', now: { cap: 12_007_297 }, byId: {} };
  it('shows the value at the offer price large and the current one under it', () => {
    render(<CompanyDetail record={co()} today="2026-12-24" long={long} />);
    expect(screen.getByTestId('cap').textContent).toBe('공모 시총약 1,968억원현재 753억원');
  });
  it('says so when it is not known, and says when the price will be set', () => {
    render(<CompanyDetail record={co({ profile: undefined })} today="2026-12-24" />); expect(screen.getByTestId('cap').textContent).toBe('공모 시총미확인'); cleanup();
    render(<CompanyDetail record={co({ dates: {}, offer: { underwriters: [] }, prices: {} })} today="2026-12-24" />); expect(screen.getByTestId('cap').textContent).toBe('공모 시총수요예측 후 확정');
  });
});

describe('기업 상세 순서', () => {
  const heads = (r: ReturnType<typeof rec>, today = '2026-12-24') => {
    const { container } = render(<CompanyDetail record={r} today={today} issues={{ no: '20261201000001', list: [{ t: '중복상장', a: '배당 정책 공시', d: true }] } as never}
      peers={{ at: '2026-12-01', peers: ['가나'], similar: [] } as never} news={[{ url: 'https://a.b/c', title: '기사', source: '연합뉴스', published: '2026-12-01T00:00:00Z' }] as never}
      disclosures={[{ rceptNo: '1', title: '증권신고서(지분증권)', date: '2026-12-01' }] as never} history={[['2020.01', '설립']] as never} />);
    return [...container.querySelectorAll('main h2')].map(h => h.childNodes[0].textContent!.trim());
  };
  const base = { id: 'o', name: '순서', listingType: 'general', links: { dart: 'https://dart.fss.or.kr/x' } } as const;
  it('before listing: price, comparison, float, facts, issues right above the history, then news, filings, originals', () => {
    expect(heads(rec({ ...base, dates: { registrationFiled: '2026-12-01' } }))).toEqual(['공모가 산정', '수요예측·청약', '인수단', '비교회사', '유통가능물량과 보호예수', '상장 후 성과', '회사 정보', '재무 요약', '상장 과정의 이슈와 조치', '회사 연혁', '최근 기사', 'DART 공시', '원문']);
  });
  it('after listing: performance, company and financials come first', () => {
    expect(heads(rec({ ...base, dates: { listing: '2026-12-22' } })).slice(0, 10)).toEqual(['상장 후 성과', '회사 정보', '재무 요약', '공모가 산정', '수요예측·청약', '인수단', '비교회사', '유통가능물량과 보호예수', '상장 과정의 이슈와 조치', '회사 연혁']);
  });
});

describe('상장 전에는 상장 후 성과가 한 줄', () => {
  const perf = () => screen.getByText('상장 후 성과', { exact: false, selector: 'h2' }).closest('section')!;
  it('one row that says when it comes, instead of the same words on every row', () => {
    render(<CompanyDetail record={rec({ listingType: 'general', dates: { registrationFiled: '2026-12-01', listing: '2027-01-22' } })} today="2026-12-26" />);
    expect(within(perf()).getAllByRole('term').map(x => x.textContent)).toEqual(['공모가 대비 주가']); expect(within(perf()).getByRole('definition').textContent).toBe('상장 후 공개 (27.1.22)');
  });
  it('all rows once listed, and as before for companies that stopped', () => {
    render(<CompanyDetail record={rec({ listingType: 'general', dates: { listing: '2026-12-22' } })} today="2026-12-26" />); expect(within(perf()).getAllByRole('term').length).toBeGreaterThan(4); cleanup();
    render(<CompanyDetail record={rec({ listingType: 'general', dates: {}, reviewOutcome: 'withdrawn' })} today="2026-12-26" />); expect(within(perf()).getAllByRole('term').length).toBeGreaterThan(4);
  });
});

describe('합병을 마친 스팩합병 회사', () => {
  it('신고서 단계가 아니라 상장을 기다린다고 적고, 날짜 미정인 상장 칸이 지금 자리다', () => {
    render(<CompanyDetail record={rec({ id: 'mw', name: '합병마친사', listingType: 'spac_merger', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-06-30', reviewResult: '2026-09-28', registrationFiled: '2026-09-29' }, merger: { spac: '가나스팩1호', meeting: '2026-11-17', merged: '2026-12-18' } } as never)} today="2026-12-28" />);
    expect(screen.getByText('합병 완료, 상장 대기')).toBeTruthy(); const last = [...screen.getByTestId('timeline').children].at(-1)!; expect(last.textContent).toBe('상장날짜 미정'); expect(last.className).toMatch(/cur/);
  });
});

describe('확정공모가 아래 밴드 위치', () => {
  const show = (offer: object) => { render(<CompanyDetail record={rec({ id: 'bd', name: '밴드사', dates: { registrationFiled: '2026-10-07', listing: '2026-12-24' }, offer: { underwriters: [], ...offer } } as never)} today="2026-12-28" />); return document.querySelector('[data-testid=band-pos]')?.textContent; };
  it('확정공모가가 희망공모가 밴드의 어디인지 적고, 밴드를 모르면 적지 않는다', () => {
    expect(show({ priceBandLow: 8000, priceBandHigh: 10000, finalPrice: 8000 })).toBe('밴드 하단'); cleanup();
    expect(show({ priceBandLow: 8000, priceBandHigh: 10000, finalPrice: 11000 })).toBe('밴드 상단 초과'); cleanup();
    expect(show({ finalPrice: 8000 })).toBeUndefined();
  });
});

it('신주·구주는 최종 투자설명서에서 읽은 주식수가 먼저다 (공모 구조 화면과 같은 자료)', () => {
  const r = rec({ ...full, offer: { ...full.offer, secondaryShares: undefined } }); const val = () => [...document.querySelectorAll('dt')].find(d => d.textContent === '신주·구주')!.nextElementSibling!.textContent;
  render(<CompanyDetail record={r} today="2026-12-24" />); expect(val()).toBe('—'); cleanup();
  render(<CompanyDetail record={r} today="2026-12-24" sold={{ f: 2_250_000, o: 0, no: '1' }} />); expect(val()).toContain('신주모집 2,250,000주 (100.00%)'); expect(val()).not.toContain('구주매출');
});

describe('공모 철회 이유', () => {
  const w = [{ date: '2026-12-04', no: '20261204000043', text: '당사는 수요예측을 실시하였으나, 회사의 가치를 적절히 평가받기 어려운 측면 등을 고려하여 철회신고서를 제출합니다.' }];
  it('언제, 왜 철회했는지와 철회신고서 링크를 보여 준다', () => {
    render(<CompanyDetail record={rec({ id: 'wd', name: '철회사', offerWithdrawn: true, withdrawals: w, dates: { registrationFiled: '2026-10-21' } } as never)} today="2026-12-30" />);
    const n = screen.getByTestId('withdraw-note'); expect(n.textContent).toBe('공모 철회 26.12.4 수요예측 뒤, 기업가치를 적절히 평가받기 어려움철회신고서'); expect(n.querySelector('a')!.href).toContain('rcpNo=20261204000043');
  });
  it('다시 공모해 상장한 회사는 첫 공모를 접었던 것으로 적는다', () => {
    render(<CompanyDetail record={rec({ id: 'wl', name: '상장사', withdrawals: w, dates: { registrationFiled: '2026-12-10', listing: '2026-12-29' } } as never)} today="2026-12-30" />);
    expect(screen.getByTestId('withdraw-note').textContent).toContain('첫 공모 철회 26.12.4');
  });
});
