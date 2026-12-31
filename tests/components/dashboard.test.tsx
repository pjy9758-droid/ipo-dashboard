// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { act, render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { Dashboard } from '@/components/Dashboard';
import type { BidMix, Meta } from '@/lib/types';
import { rec } from '../helpers/record';

// 브라우저의 실제 날짜가 지나도 결과가 같도록 시계를 TODAY(KST 정오)에 고정
/** 화면 너비: 기본은 휴대폰(탭 5개), wide(true)면 PC(탭 8개) */
const wide = (on: boolean) => { window.matchMedia = ((q: string) => ({ matches: on, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia; };
beforeEach(() => { wide(false); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-15T03:00:00Z')); });
afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); vi.useRealTimers(); });

const okMeta: Meta = { updatedAt: '2026-12-14T22:00:00.000Z', sources: { kind: { ok: true, count: 3 }, dart: { ok: true, count: 1 } } };
const records = [
  rec({ id: 'a', name: '일반바이오', dates: { preReviewFiled: '2026-06-01', registrationFiled: '2026-11-20', demandForecastStart: '2026-12-10' }, financials: { revenue: 6323, netIncome: -3536 } }),
  rec({ id: 'b', name: '엔에이치스팩1호', listingType: 'spac', dates: { preReviewFiled: '2026-07-01', registrationFiled: '2026-11-20', demandForecastStart: '2026-12-11' } }),
  rec({ id: 'c', name: '심사중테크', dates: { preReviewFiled: '2026-11-01' } }),
];
const TODAY = '2026-12-15';
/** 아래 회사 목록의 줄 (맨 위 문장 아래에도 같은 이름이 나온다) */
const listRow = (name: string) => screen.getAllByText(name).map(e => e.closest('a')!).find(a => a.querySelector('[data-testid="fin"]'))!;

/** 유형 목록을 열고 스팩을 끈다 */
const spacOff = () => { fireEvent.click(screen.getByRole('button', { name: /^유형/ })); fireEvent.click(screen.getByRole('button', { name: '스팩' })); };

describe('Dashboard', () => {
  it('every type is on at first; picking 일반 leaves out SPACs in the pipeline and the list', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const flow = screen.getByTestId('pipeline');
    expect(within(flow).getByTestId('stage-demand_forecast').textContent).toContain('2');
    expect(screen.getAllByText('엔에이치스팩1호').length).toBeGreaterThan(0);
    spacOff();
    expect(within(flow).getByTestId('stage-demand_forecast').textContent).toContain('1');
    expect(screen.queryByText('엔에이치스팩1호')).toBeNull();
  });

  it('list shows the latest revenue and net income', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const fin = listRow('일반바이오').querySelector('[data-testid="fin"]')!;
    expect(fin.textContent).toContain('63억');
    expect(fin.textContent).toContain('-35억');
  });
  it('list falls back to DART summary financials when KIND has none', () => {
    const d = rec({ id: 'dart재무', name: 'DART재무회사', dates: { preReviewFiled: '2026-08-01', registrationFiled: '2026-11-20', demandForecastStart: '2026-12-20' },
      statements: [{ year: 2025, revenue: 12_300, netIncome: 1_500 }] });
    render(<Dashboard records={[...records, d]} meta={okMeta} today={TODAY} />);
    const fin = screen.getByText('DART재무회사').closest('a')!.querySelector('[data-testid="fin"]')!;
    expect(fin.textContent).toContain('123억');
    expect(fin.textContent).toContain('15억');
  });
  it('list shows offering size and return since listing (current and first day)', () => {
    const more = [...records, rec({ id: 'f', name: '상장완료', dates: { preReviewFiled: '2026-03-01', registrationFiled: '2026-08-01', listing: '2026-11-02' },
      offer: { finalPrice: 10000, amountKrw: 28_000_000_000, shares: 2_800_000 }, prices: { firstDayClose: 23000, latest: 15000 } })];
    render(<Dashboard records={more} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    const row = within(screen.getByTestId('company-list')).getByText('상장완료').closest('a')!;
    expect(row.querySelector('[data-testid="amount"]')!.textContent).toContain('280억');
    const ret = row.querySelector('[data-testid="return"]')!;
    expect(ret.textContent).toContain('+50.0%');
    expect(ret.textContent).toContain('첫날 +130.0%');
  });
  it('공모 진행 tab shows the price band where other tabs show the return', () => {
    const live = rec({ id: '진행', name: '진행중회사', dates: { preReviewFiled: '2026-08-01', registrationFiled: '2026-11-20', demandForecastStart: '2026-12-20', demandForecastEnd: '2026-12-21' },
      offer: { priceBandLow: 9500, priceBandHigh: 11500 } });
    render(<Dashboard records={[...records, live]} meta={okMeta} today={TODAY} />);
    const head = document.querySelector('[class*=listhead]')!;
    expect(head.textContent).toContain('희망공모가');
    expect(head.textContent).not.toContain('공모가 대비');
    const row = screen.getByText('진행중회사').closest('a')!;
    const band = row.querySelector('[data-testid="band"]')!;   // 두 줄: 하단 / ~상단 (원이 혼자 다음 줄로 밀리지 않게)
    expect(band.querySelector('b')!.textContent).toBe('9,500원');
    expect(band.querySelector('span')!.textContent).toBe('~11,500원');
    expect(row.querySelector('[data-testid="return"]')).toBeNull();
    expect(row.textContent).not.toContain('밴드 9,500');   // 공모가 칸 아래에 같은 밴드를 다시 쓰지 않는다
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    expect(document.querySelector('[class*=listhead]')!.textContent).toContain('공모가 대비');
  });
  it('home list shows retail competition next to institutional', () => {
    const r = rec({ id: 'x', name: '청약사', dates: { preReviewFiled: '2026-03-01', listing: '2026-12-01' }, offer: { finalPrice: 10000 },
      results: { institutionalCompetition: 800, retailCompetition: 1234.5 } });
    render(<Dashboard records={[r]} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    expect(screen.getByText('일반경쟁률')).toBeTruthy();
    expect(screen.getByTestId('retail').textContent).toContain('1,234.5:1');
  });
  it('예비심사 tab shows filing date and days since filing, without a 공모가 column', () => {
    const r = rec({ id: 'pr', name: '심사중', dates: { preReviewFiled: '2026-10-16' } });
    render(<Dashboard records={[r]} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /예비심사/ }));
    expect(screen.getByText('청구일')).toBeTruthy();
    const row = screen.getByText('심사중').closest('a')!;
    expect(row.querySelector('[data-testid="filed"]')!.textContent).toMatch(/10\.16.*청구 후 60일/);
    expect(row.textContent).not.toContain('신고서 전');
  });
  it('예비심사 중 and 승인·미승인·철회 are separate tabs; results are those of the period', () => {
    const rs = [rec({ id: 'p', name: '대기사', dates: { preReviewFiled: '2026-10-01' } }),
      rec({ id: 'a', name: '승인사', dates: { preReviewFiled: '2026-06-01', reviewResult: '2026-11-20' }, reviewOutcome: 'approved' }),
      rec({ id: 'w', name: '철회사', dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-11-01' }, reviewOutcome: 'withdrawn' }),
      rec({ id: 'old', name: '옛철회', dates: { preReviewFiled: '2019-05-01', reviewResult: '2019-11-01' }, reviewOutcome: 'rejected' })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^예비심사 중/ }));
    expect(screen.getByText('대기사')).toBeTruthy();
    expect(screen.queryByText('철회사')).toBeNull();
    expect(screen.queryByText('승인사')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /^심사 결과/ }));
    expect(screen.getByText('승인사')).toBeTruthy();
    expect(screen.getByText('철회사')).toBeTruthy();
    expect(screen.queryByText('대기사')).toBeNull();
    expect(screen.queryByText('옛철회')).toBeNull();
    expect(listRow('철회사').querySelector('[data-testid="filed"]')).toBeTruthy();
  });
  it('승인·미승인·철회 goes by the result date: results of the last three months, whenever filed', () => {
    const rs = [rec({ id: 'x1', name: '해넘이승인', dates: { preReviewFiled: '2025-11-20', reviewResult: '2026-10-10' }, reviewOutcome: 'approved' }),
      rec({ id: 'x2', name: '작년승인', dates: { preReviewFiled: '2026-03-01', reviewResult: '2026-09-01' }, reviewOutcome: 'approved' })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^심사 결과/ }));
    expect(screen.getByText('해넘이승인')).toBeTruthy();
    expect(screen.queryByText('작년승인')).toBeNull();
  });
  it('상장 tab lists everything listed in the period, whenever it filed', () => {
    const rs = [rec({ id: 'l1', name: '해넘이상장', dates: { preReviewFiled: '2025-08-01', registrationFiled: '2025-12-01', listing: '2026-01-20' } }),
      rec({ id: 'l2', name: '올해상장', dates: { preReviewFiled: '2026-03-01', listing: '2026-07-01' } }),
      rec({ id: 'l3', name: '작년상장', dates: { preReviewFiled: '2025-01-01', listing: '2025-06-01' } })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    expect(screen.queryByRole('tab', { name: /최근 상장/ })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    const list = screen.getByTestId('company-list');
    expect(within(list).getByText('해넘이상장')).toBeTruthy();
    expect(within(list).getByText('올해상장')).toBeTruthy();
    expect(within(list).queryByText('작년상장')).toBeNull();
  });
  it('review tabs show 업종 and 주요 제품, without 최대주주 or 공모가', () => {
    const r = rec({ id: 'pv', name: '심사사', dates: { preReviewFiled: '2026-12-01' },
      financials: { industry: '소프트웨어 개발 및 공급업', revenue: 27015 },
      profile: { largestHolder: '전화성', largestHolderPct: 42, listingShares: 35195385, offerShares: 8800000, mainProducts: '대화형 AI' } });
    render(<Dashboard records={[r]} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^예비심사 중/ }));
    const head = screen.getByTestId('list-head').textContent!;
    expect(head).toContain('업종'); expect(head).toContain('주요 제품'); expect(head).not.toContain('공모 예정'); expect(head).not.toContain('최대주주'); expect(head).not.toContain('공모가');
    expect(head).not.toContain('기관경쟁률');
    const row = listRow('심사사');
    expect(row.querySelector('[data-testid="industry"]')!.textContent).toContain('소프트웨어 개발 및 공급업');
    expect(row.querySelector('[data-testid="products"]')!.textContent).toBe('대화형 AI'); expect(row.querySelector('[data-testid="offer-plan"]')).toBeNull();
    expect(row.textContent).not.toContain('전화성');
  });
  it('the results tab is called 심사 결과', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} />);
    expect(screen.getByRole('tab', { name: /^심사 결과/ }).getAttribute('title')).toBe('최근 3개월 안에 나온 승인·미승인·철회');
  });
  it('tab order is 예비심사 중, 심사 결과, 공모 대기, 공모 진행, 상장 and with no listing yet 공모 진행 opens first', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} />);
    const tabs = screen.getAllByRole('tab').filter(t => t.getAttribute('data-only') !== 'pc');
    expect(tabs.map(t => t.textContent!.replace(/\s*\d+$/, '').trim())).toEqual(['예비심사 중', '심사 결과', '공모 대기', '공모 진행', '상장']);
    expect(tabs[3].getAttribute('aria-selected')).toBe('true');
  });
  it('공모 대기 lists approved companies with no filing yet, within the 6-month validity, with expiry countdown', () => {
    const rs = [
      rec({ id: 'w1', name: '대기사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-11-12' } }),
      rec({ id: 'w2', name: '오래된승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2025-10-01', reviewResult: '2026-01-10' } }),
      rec({ id: 'w3', name: '신고한승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-10-01', registrationFiled: '2026-11-30', demandForecastStart: '2026-12-20' } }),
    ];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /공모 대기/ }));
    const list = screen.getByTestId('company-list');
    expect(within(list).getByText('대기사')).toBeTruthy();
    expect(within(list).queryByText('오래된승인')).toBeNull();
    expect(within(list).queryByText('신고한승인')).toBeNull();
    // 신고서 전이라 공모가·경쟁률은 없다: 예비심사 칸(업종·주요 제품) + 승인일·효력 만료·심사 기간
    expect(within(list).queryByTestId('band')).toBeNull();
    expect(within(list).getByTestId('industry')).toBeTruthy();
    const cell = within(list).getByTestId('approved-at');
    expect(cell.textContent).toContain('승인 26.11.12');
    expect(cell.textContent).toContain('만료 27.5.12, D-148');
    expect(within(list).getByTestId('review-days').textContent).toBe('청구 103일 만에');   // 8.1 청구 → 11.12 승인
    expect(screen.getByText('승인, 효력 만료')).toBeTruthy();
  });
  it('home list has a 트랙 column from the filing on', () => {
    const rs = [rec({ id: 't1', name: '특례사', track: 'tech', dates: { registrationFiled: '2026-11-20', demandForecastStart: '2026-12-20' } }),
      rec({ id: 't2', name: '스팩사', listingType: 'spac', dates: { registrationFiled: '2026-11-21', demandForecastStart: '2026-12-21' } }),
      rec({ id: 't3', name: '모름사', dates: { preReviewFiled: '2026-12-01' } })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    expect(screen.getByTestId('list-head').textContent).toContain('트랙');
    expect(listRow('특례사').querySelector('[data-testid="track"]')!.textContent).toBe('기술특례');
    expect(listRow('스팩사').querySelector('[data-testid="track"]')!.textContent).toBe('스팩');
    fireEvent.click(screen.getByRole('tab', { name: /^예비심사 중/ }));
    expect(listRow('모름사').querySelector('[data-testid="track"]')).toBeNull();
  });
  it('other tabs keep 공모가', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} />);
    expect(screen.getByTestId('list-head').textContent).toContain('공모가');
  });
  it('SPACs (fixed price, no band) get no bid bar', () => {
    const sp = rec({ id: 'sp', name: '어떤스팩', listingType: 'spac', dates: { registrationFiled: '2026-10-01', demandForecastStart: '2026-11-01', listing: '2026-12-20' },
      offer: { priceBandLow: 2000, finalPrice: 2000 }, results: { bids: { above: 0, top: 0, within: 1889, bottom: 0, below: 0 } } });
    render(<Dashboard records={[sp]} meta={okMeta} today={TODAY} />);
    const row = screen.getAllByTestId('company-row').find(r => r.textContent?.includes('어떤스팩'))!;
    expect(within(row).queryByTestId('bid-bar')).toBeNull();
  });
  it('공모 진행 and 상장 rows carry a short bid price distribution bar; review tabs do not', () => {
    const bids = { above: 24, top: 1854, within: 6, bottom: 52, below: 10 };
    const d = (id: string, listing: string, b?: BidMix) => rec({ id, name: id, dates: { preReviewFiled: '2026-06-01', registrationFiled: '2026-10-01', demandForecastStart: '2026-11-01', demandForecastEnd: '2026-11-02', listing },
      offer: { priceBandLow: 9500, priceBandHigh: 11500, finalPrice: 11500, underwriters: ['미래에셋증권'] },
      results: { institutionalCompetition: 879.92, ...(b ? { bids: b } : {}) } });
    render(<Dashboard records={[d('상장분포', '2026-11-20', bids), d('상장없음', '2026-11-21'), d('예정분포', '2026-12-23', bids)]} meta={okMeta} today={TODAY} />);
    const row = (n: string) => screen.getAllByTestId('company-row').find(r => r.textContent?.includes(n))!;
    fireEvent.click(screen.getByRole('tab', { name: /^공모 진행/ }));
    const bar = within(row('예정분포')).getByTestId('bid-bar');                   // 공모 진행 탭
    // 통계 화면과 같은 누적 막대 + 아래에 건수 설명
    expect([...bar.querySelectorAll('[data-seg]')].map(e => e.getAttribute('data-seg'))).toEqual(['상단 초과', '상단', '밴드 내', '하단', '하단 미만']);
    // 건수 대신 비율, 하단·하단 미만은 둘째 줄
    expect([...within(bar).getByTestId('stack-caption').querySelectorAll('[data-line]')].map(e => e.textContent))
      .toEqual(['상단 초과 1%, 상단 95%, 밴드 내 <1%', '하단 3%, 하단 미만 1%']);
    expect(bar.getAttribute('title')).toBe('기관 신청가격 (참여 건수), 상단 이상 97%');
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    expect(within(row('상장분포')).getByTestId('bid-bar')).toBeTruthy();
    expect(within(row('상장없음')).queryByTestId('bid-bar')).toBeNull();
    expect(screen.getByTestId('list-head').textContent).toContain('기관 신청가격');                       // 머리글
    fireEvent.click(screen.getByRole('tab', { name: /^예비심사 중/ }));
    expect(screen.queryByText('기관 신청가격')).toBeNull();
  });
  it('home list shows which fiscal year the figures are', () => {
    const r = rec({ id: 'fy', name: '실적사', dates: { preReviewFiled: '2026-10-16' }, financials: { revenue: 6323, netIncome: -100 } });
    render(<Dashboard records={[r]} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /예비심사/ }));
    expect(screen.getByText('실적사').closest('a')!.querySelector('[data-testid="fin"]')!.textContent).toContain('25년');
  });
  it('hero names the companies in 수요예측 and 청약 with links', () => {
    const rs = [rec({ id: 'd1', name: '수요사', dates: { registrationFiled: '2026-11-20', demandForecastStart: '2026-12-14', demandForecastEnd: '2026-12-16' } }),
      rec({ id: 's1', name: '청약사', dates: { registrationFiled: '2026-11-10', demandForecastStart: '2026-12-01', demandForecastEnd: '2026-12-05', subscriptionStart: '2026-12-15', subscriptionEnd: '2026-12-16' } })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    const now = screen.getByTestId('hero-now');
    expect(now.textContent).toContain('수요예측');
    expect(within(now).getByRole('link', { name: /수요사/ }).getAttribute('href')).toMatch(/\/company\/d1\/?$/);
    expect(within(now).getByRole('link', { name: /청약사/ }).getAttribute('href')).toMatch(/\/company\/s1\/?$/);
    expect(now.textContent).toContain('12.15~12.16');
  });
  it('list subline names the listing track', () => {
    const r = rec({ id: 't', name: '특례사', track: 'tech', dates: { preReviewFiled: '2026-10-01' } });
    render(<Dashboard records={[r]} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /예비심사/ }));
    expect(listRow('특례사').textContent).toContain('기술특례');
  });
  it('the in-progress tab is called 공모 진행 (신고서 제출부터 상장 전까지)', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.getByRole('tab', { name: /^공모 진행/ })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /지금 진행 중/ })).toBeNull();
  });
  it('예비심사 tab colors results: 승인 green, 미승인 red, 철회 gray, with the result date', () => {
    const rs = [rec({ id: 'ap', name: '승인사', dates: { preReviewFiled: '2026-06-01', reviewResult: '2026-11-20' }, reviewOutcome: 'approved' }),
      rec({ id: 'rj', name: '미승인사', dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-11-10' }, reviewOutcome: 'rejected' }),
      rec({ id: 'wd', name: '철회사', dates: { preReviewFiled: '2026-04-01', reviewResult: '2026-11-01' }, reviewOutcome: 'withdrawn' })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^심사 결과/ }));
    const pill = (n: string) => listRow(n).querySelector('[data-testid="stage"]')!;
    expect(pill('승인사').getAttribute('data-tone')).toBe('green');
    expect(pill('미승인사').getAttribute('data-tone')).toBe('red');
    expect(pill('철회사').getAttribute('data-tone')).toBe('gray');
    expect(['승인사', '미승인사', '철회사'].map(n => pill(n).textContent)).toEqual(['승인 11.20', '미승인 11.10', '철회 11.1']);   // 한 줄에 일과 날짜 (사용자 지적, 2026-12-29)
    expect(listRow('철회사').querySelector('[data-testid="filed"]')!.textContent).toContain('4.1');
  });
  it('home layout: week schedule on top, full-width list, news below; quarterly pricing moved to 통계', () => {
    render(<Dashboard records={[...records, rec({ id: 'wk', name: '그주청약', dates: { preReviewFiled: '2026-08-01', registrationFiled: '2026-11-01', subscriptionStart: TODAY, subscriptionEnd: TODAY } } as never)]} meta={okMeta} today={TODAY} news={[{ title: '공모주 뉴스', url: 'https://e.com/1', source: '연합뉴스', published: '2026-12-15T00:00:00Z' }]} />);
    expect(screen.queryByTestId('pricing')).toBeNull();
    const week = screen.getByTestId('week'), list = screen.getByTestId('company-list'), news = screen.getByTestId('news');
    expect(week.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list.compareDocumentPosition(news) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list.closest('aside')).toBeNull();
    expect(week.closest('aside')).toBeNull();
  });
  it('list shows co-lead managers too (공동주관)', () => {
    const more = [...records, rec({ id: 'g', name: '공동주관사', dates: { preReviewFiled: '2026-11-02' }, offer: { underwriters: ['미래에셋증권 주식회사', '삼성증권(주)'] } })];
    render(<Dashboard records={more} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /예비심사/ }));
    expect(screen.getByText('공동주관사').closest('a')!.textContent).toContain('미래, 삼성');
  });
  it('default period is this year, but companies still in progress from last year stay in the pipeline', () => {
    const more = [...records,
      rec({ id: 'd', name: '작년청구', dates: { preReviewFiled: '2025-10-01' } }),
      rec({ id: 'e', name: '작년상장', dates: { preReviewFiled: '2025-01-01', registrationFiled: '2025-03-01', listing: '2025-05-01' } })];
    render(<Dashboard records={more} meta={okMeta} today={TODAY} />);
    expect(within(screen.getByTestId('pipeline')).getByTestId('stage-review').textContent).toContain('2');
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    expect(within(screen.getByTestId('company-list')).queryByText('작년상장')).toBeNull();   // 관리 카드(최근 상장 10곳)는 기간과 상관없음
  });
  it('clicking a pipeline number lists the companies in that stage', () => {
    const more = [...records,
      rec({ id: 'f', name: '올해승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-03-01', reviewResult: '2026-09-01' } }),
      rec({ id: 'g', name: '작년승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2025-03-01', reviewResult: '2025-06-01' } })];
    render(<Dashboard records={more} meta={okMeta} today={TODAY} />);
    fireEvent.click(within(screen.getByTestId('pipeline')).getByTestId('stage-waiting'));
    const list = screen.getByTestId('company-list');
    expect(within(list).getByText('올해승인')).toBeTruthy();
    expect(within(list).queryByText('작년승인')).toBeNull();
    expect(within(list).queryByText('일반바이오')).toBeNull();
    expect(screen.getByRole('tab', { selected: true }).textContent).toContain('공모 대기 1');
  });
  it('the 이번 주 신규 청구 number in the summary line opens a list of just those filings', () => {
    render(<Dashboard records={[...records, rec({ id: 'wk', name: '이번주청구', dates: { preReviewFiled: TODAY } })]} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('button', { name: /^신규 청구 \d/ }));
    expect(screen.getByTestId('focus-chip').textContent).toContain('이번 주 신규 청구');
    expect(within(screen.getByTestId('company-list')).getAllByText('이번주청구').length).toBeGreaterThan(0);
    expect(within(screen.getByTestId('company-list')).queryByText('심사중테크')).toBeNull();   // 이번 주 청구가 아님
  });
  it('이번 주 일정 items link to the company page', () => {
    const more = [...records, rec({ id: 'w1', name: '이번주상장', dates: { preReviewFiled: '2026-05-01', listing: '2026-12-17' } })];
    render(<Dashboard records={more} meta={okMeta} today={TODAY} />);
    const link = within(screen.getByTestId('week')).getByRole('link', { name: /이번주상장/ });
    expect(link.getAttribute('href')).toMatch(/^\/company\/w1\/?$/);
  });
  it('이번 주 일정: today is marked, and each item has a short info line', () => {
    const more = [...records,
      rec({ id: 'w2', name: '오늘상장', market: 'KOSDAQ', dates: { preReviewFiled: '2026-05-01', listing: TODAY }, offer: { finalPrice: 12_000, underwriters: ['미래에셋증권'] }, results: { institutionalCompetition: 879.9, retailCompetition: 1234.5 } }),
      rec({ id: 'w3', name: '내일청약', market: 'KOSPI', dates: { preReviewFiled: '2026-05-01', subscriptionStart: '2026-12-16', subscriptionEnd: '2026-12-17' }, offer: { priceBandLow: 9_500, priceBandHigh: 11_500, underwriters: ['한국투자증권'] } })];
    render(<Dashboard records={more} meta={okMeta} today={TODAY} />);
    const week = screen.getByTestId('week');
    const today = week.querySelector('[data-today]')!;
    expect(today.textContent).toContain('15');
    expect(today.firstElementChild!.textContent).toBe('12.15화오늘');   // 휴대폰은 날짜 밑, PC는 요일 옆 (일정 줄이 밀리지 않게)
    // 가운뎃점으로 잇지 않고 칸마다 따로 (첫 줄 시장, 가격, 주관사 / 아랫줄 경쟁률)
    const item = (n: string) => within(week).getByRole('link', { name: new RegExp(n) }).parentElement!;
    const info = (n: string) => [...item(n).querySelector('[data-testid="ev-info"]')!.children].map(c => c.textContent).join('|');
    expect(info('오늘상장')).toBe('코스닥|12,000원|미래|일반경쟁률 1,234.5:1');   // 확정 공모가는 '공모가' 글자 없이 (한 줄에 들어가게)   // 상장은 일반경쟁률, 청약은 기관경쟁률
    expect(item('오늘상장').querySelector('[data-testid="ev-info"]')!.lastElementChild!.className).toMatch(/evComp/);
    expect(info('내일청약')).toBe('코스피|희망 9,500~11,500원|한투');
    // 종류는 이름 앞 색 꼬리표, 이름은 굵게
    const link = within(week).getByRole('link', { name: /오늘상장/ });
    expect(link.querySelector('[data-testid="ev-kind"]')!.textContent).toBe('상장');
    expect(link.querySelector('[data-testid="ev-kind"]')!.getAttribute('data-kind')).toBe('상장');
    expect(link.querySelector('b')!.textContent).toBe('오늘상장');
    expect(link.textContent).toBe('상장오늘상장');
    expect(week.textContent).not.toContain(' · ');
  });
  it('shows the latest IPO news linking out', () => {
    const news = [{ title: '내주 4개사 공모주 청약', source: '연합뉴스', url: 'https://news.example/1', published: '2026-12-14T01:00:00.000Z' }];
    render(<Dashboard records={records} meta={okMeta} today={TODAY} news={news} />);
    const a = within(screen.getByTestId('news')).getByRole('link', { name: /내주 4개사 공모주 청약/ });
    expect(a.getAttribute('href')).toBe('https://news.example/1');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(screen.getByTestId('news').textContent).toContain('연합뉴스');
  });
  it('filter state is read from the URL', () => {
    window.history.replaceState(null, '', '/?types=general,reit,transfer,spac_merger');
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.queryByText('엔에이치스팩1호')).toBeNull();
  });

  it('warns when a source failed', () => {
    render(<Dashboard records={records} meta={{ ...okMeta, sources: { ...okMeta.sources, kind: { ok: false, count: 0, error: 'x' } } }} today={TODAY} />);
    expect(screen.getByText(/일부 출처 수집 실패/)).toBeTruthy();
  });

  it('shows last update time in KST', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.getByText(/마지막 갱신 26.12.15 07:00/)).toBeTruthy();
  });

  it('rows link to the company page', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(listRow('일반바이오').getAttribute('href')).toMatch(/^\/company\/a\/?$/);
  });
});

describe('맨 위 진행 중 문구', () => {
  it('counts only companies whose forecast window includes today, not ones waiting for subscription', () => {
    const done = rec({ id: 'pgt', name: '끝난수요', listingType: 'general', market: 'KOSDAQ',
      dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-10-01', registrationFiled: '2026-11-10', demandForecastStart: '2026-12-08', demandForecastEnd: '2026-12-14', subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18' } });
    render(<Dashboard records={[done]} meta={okMeta} today="2026-12-16" />);
    const h1 = screen.getByRole('heading', { level: 1 }).textContent ?? '';
    expect(h1).not.toContain('1곳 수요예측');
    expect(h1).toContain('이번 주 1곳 청약');
    expect(screen.queryByText('12.8~12.14')).toBeNull();
  });
});

describe('맨 위 제목: 오늘·이번 주 할 일 + 이번 주 변화', () => {
  it('h1 counts today, the whole week and 공모 대기; the line below counts this week\'s filings and results', () => {
    const T = '2026-12-16';   // 수요일, 이번 주 월요일 12.14
    const rs = [
      rec({ id: 'a', name: '오늘상장', dates: { preReviewFiled: '2026-06-01', listing: T } }),
      rec({ id: 'b', name: '목청약', dates: { preReviewFiled: '2026-06-01', registrationFiled: '2026-11-20', subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18' } }),
      rec({ id: 'c', name: '금상장', dates: { preReviewFiled: '2026-06-01', listing: '2026-12-18' } }),
      rec({ id: 'd', name: '대기', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-12-01' } }),
      rec({ id: 'e', name: '새청구', dates: { preReviewFiled: '2026-12-15' } }),
      rec({ id: 'f', name: '새승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-09-01', reviewResult: '2026-12-14' } }),
      rec({ id: 'g', name: '지난주청구', dates: { preReviewFiled: '2026-12-11' } }),
    ];
    render(<Dashboard records={rs} meta={okMeta} today={T} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('오늘 1곳 상장, 이번 주 1곳 청약과 2곳 상장, 2곳은 공모를 기다리는 중');
    expect(screen.getByTestId('hero-week').textContent).toBe('이번 주 신규 청구 1 승인 1 미승인·철회 0');
  });
  it('clicking 이번 주 신규 청구 lists only this week\'s filings, each with its filing date', () => {
    const T = '2026-12-16';
    const rs = [
      rec({ id: 'e', name: '새청구', dates: { preReviewFiled: '2026-12-15' } }),
      rec({ id: 'g', name: '지난주청구', dates: { preReviewFiled: '2026-12-11' } }),
    ];
    render(<Dashboard records={rs} meta={okMeta} today={T} />);
    fireEvent.click(screen.getByRole('button', { name: /^신규 청구 \d/ }));
    const list = screen.getByTestId('company-list');
    expect(within(list).getByText('새청구')).toBeTruthy();
    expect(within(list).queryByText('지난주청구')).toBeNull();
    expect(screen.getByTestId('focus-chip').textContent).toContain('이번 주 신규 청구 1곳');
    expect(within(list).getByTestId('m-key').textContent).toContain('청구 26.12.15');
    expect(within(list).getByTestId('filed').textContent).toContain('12.15');
  });
  it('clicking 이번 주 승인 lists only this week\'s approvals', () => {
    const T = '2026-12-16';
    const rs = [
      rec({ id: 'f', name: '새승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-09-01', reviewResult: '2026-12-14' } }),
      rec({ id: 'h', name: '지난승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-11-02' } }),
    ];
    render(<Dashboard records={rs} meta={okMeta} today={T} />);
    fireEvent.click(screen.getByRole('button', { name: /^승인 1$/ }));
    const list = screen.getByTestId('company-list');
    expect(within(list).getByText('새승인')).toBeTruthy();
    expect(within(list).queryByText('지난승인')).toBeNull();
    expect(screen.getByTestId('focus-chip').textContent).toContain('이번 주 승인 1곳');
  });
  it('a company with a review result shows the review length under its filing date, not days to today', () => {
    const T = '2026-12-16';
    const rs = [rec({ id: 'f', name: '새승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-09-01', reviewResult: '2026-12-14' } })];
    render(<Dashboard records={rs} meta={okMeta} today={T} />);
    fireEvent.click(screen.getAllByRole('button', { name: /승인 1(곳|$)/ }).find(b => !b.dataset.testid)!);
    const cell = within(screen.getByTestId('company-list')).getByTestId('filed');
    expect(cell.textContent).toContain('9.1');
    expect(cell.textContent).toContain('결과까지 104일');
    expect(cell.textContent).not.toContain('청구 후');
  });
  it('quiet day: says so instead of an empty count', () => {
    render(<Dashboard records={[rec({ id: 'x', name: '조용', dates: { preReviewFiled: '2026-01-01' } })]} meta={okMeta} today="2026-12-16" />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('이번 주 공모 일정은 없고, 공모를 기다리는 곳도 없음');
  });
});

describe('예비심사 월별 그래프', () => {
  it('each month has a 청구 bar and a 승인 bar side by side, with counts', () => {
    const rs = [rec({ id: 'p1', name: '청구1', dates: { preReviewFiled: '2026-12-02' } }), rec({ id: 'p2', name: '청구2', dates: { preReviewFiled: '2026-12-05' } }),
      rec({ id: 'p3', name: '승인1', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-09-01', reviewResult: '2026-12-03' } })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    const dec = within(screen.getByTestId('trend')).getByTestId('m-2026-12');
    expect([...dec.querySelectorAll('[data-kind]')].map(b => `${b.getAttribute('data-kind')} ${b.getAttribute('data-n')}`)).toEqual(['filed 2', 'approved 1']);
    expect(within(screen.getByTestId('trend')).getByText('청구')).toBeTruthy();   // 범례
  });
});

describe('시장 숫자의 기간은 그 일이 일어난 날로 센다', () => {
  const L = (id: string, filed: string, listing: string, close: number, x = {}) => rec({ id, name: id, listingType: 'general', reviewOutcome: 'approved', dates: { preReviewFiled: filed, reviewResult: listing, listing }, offer: { finalPrice: 10000, priceBandLow: 8000, priceBandHigh: 10000, amountKrw: 1e10 }, prices: { firstDayClose: close }, results: { institutionalCompetition: 1000 }, ...x });
  const fact = (label: string) => screen.getAllByTestId('fact').find(f => f.textContent!.startsWith(label))!.textContent;
  it('a company filed last year but listed this year counts, and offer figures use general listings only', () => {
    render(<Dashboard records={[L('작년청구', '2025-09-01', '2026-02-01', 20000), L('올해청구', '2026-01-05', '2026-06-01', 10000), L('작년상장', '2025-01-01', '2025-06-01', 40000),
      L('스팩', '2026-01-05', '2026-06-02', 2000, { listingType: 'spac', offer: { finalPrice: 2000, amountKrw: 1e10 }, results: { institutionalCompetition: 10 } })]} meta={okMeta} today={TODAY} />);
    expect(fact('상장')).toBe('상장3곳'); expect(fact('예비심사 청구')).toBe('예비심사 청구2곳');
    expect(fact('공모금액 합계')).toContain('300억');
  });
});

describe('예비심사 월별 그래프: 3년 평균 점선', () => {
  const f = (id: string, filed: string, result?: string) => rec({ id, name: id, dates: { preReviewFiled: filed, ...(result ? { reviewResult: result } : {}) }, ...(result ? { reviewOutcome: 'approved' as const } : {}) });
  const rs = [f('a', '2023-12-01'), f('b', '2024-12-01'), f('c', '2025-12-01'), f('d', '2025-12-02'), f('e', '2025-12-03'), f('e2', '2025-12-04'), f('old', '2022-12-01'),
    f('g', '2025-10-01', '2026-01-10'), f('h', '2023-01-02', '2023-12-20')];
  it('averages the same month of the three years before, not older ones', () => {
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    const t = screen.getByTestId('trend');
    expect(within(t).getByTestId('m-2026-12').getAttribute('data-avg')).toBe('2.0 0.3');      // 청구 (1+1+4)/3, 승인 1/3
    expect(t.querySelectorAll('svg [data-avg-line]').length).toBe(2);
    expect(within(t).getByText('청구 3년 평균')).toBeTruthy(); expect(within(t).getByText('승인 3년 평균')).toBeTruthy();
  });
  it('counts an approval this year even when the company filed before the chosen period', () => {
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    expect(within(screen.getByTestId('trend')).getByTestId('m-2026-01').querySelector('[data-kind="approved"]')!.getAttribute('data-n')).toBe('1');
  });
});

describe('밸류에이션 칸', () => {
  it('공모 진행 and 상장 rows show the valuation method, peer multiple and discount', () => {
    const v = rec({ id: 'v1', name: '밸류회사', listingType: 'general', market: 'KOSDAQ',
      dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-10-01', registrationFiled: '2026-11-20', listing: '2026-12-22' },
      offer: { priceBandLow: 4700, priceBandHigh: 5700, finalPrice: 5700, underwriters: ['한국투자증권'],
        valuation: { model: 'EV/EBITDA', basis: '실적치 2026년 반기 LTM EBITDA', multiple: 17.89, perShare: 6950, discount: [17.99, 32.37] } } });
    render(<Dashboard records={[v]} meta={okMeta} today={TODAY} />);
    const cell = within(screen.getAllByTestId('company-row').find(r => r.textContent?.includes('밸류회사'))!).getByTestId('valuation');
    // 1줄 방법, 2줄 배수 · 실제 할인율 (1 - 확정공모가 5,700 ÷ 주당 평가가액 6,950 = 18.0%)
    expect(cell.textContent).toBe('EV/EBITDA17.9배\n할인 18.0%');   // 배수와 할인율은 줄을 나눠서
    expect(cell.getAttribute('title')).toBe('EV/EBITDA, 실적치 2026년 반기 LTM EBITDA, 배수 17.89배, 주당 평가가액 6,950원, 적용 할인율 18.0% (확정공모가 ÷ 주당 평가가액)');
  });
  it('before the final price the filing discount range shows', () => {
    const v = rec({ id: 'v2', name: '확정전', listingType: 'general', market: 'KOSDAQ',
      dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-10-01', registrationFiled: '2026-12-10', demandForecastStart: '2026-12-20' },
      offer: { priceBandLow: 4700, priceBandHigh: 5700, underwriters: ['한국투자증권'], valuation: { model: 'PER', multiple: 20, perShare: 8000, discount: [30, 40] } } });
    render(<Dashboard records={[v]} meta={okMeta} today={TODAY} />);
    expect(within(screen.getAllByTestId('company-row')[0]).getByTestId('valuation').textContent).toBe('PER20.0배\n할인 30.0~40.0%');
  });
});

describe('홈 관리 카드', () => {
  const T = '2026-12-16';
  const rs = [
    rec({ id: 'l1', name: '최근상장', listingType: 'general', dates: { preReviewFiled: '2026-06-01', listing: '2026-12-10' },
      offer: { finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, underwriters: [] }, results: { institutionalCompetition: 900 },
      prices: { firstDayClose: 15_000, latest: 12_000 } }),
    rec({ id: 'l0', name: '스팩상장', listingType: 'spac', dates: { preReviewFiled: '2026-06-01', listing: '2026-12-11' } }),
    rec({ id: 'w1', name: '곧만료', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-04-01', reviewResult: '2026-07-10' } }),   // 만료 1.10
    rec({ id: 'w2', name: '여유', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-12-01' } }),     // 만료 6.1
    rec({ id: 'p1', name: '오래대기', dates: { preReviewFiled: '2026-08-20' } }),   // 118일째
    rec({ id: 'p2', name: '최근청구', dates: { preReviewFiled: '2026-11-20' } }),
  ];
  it('최근 상장 성적은 없다: 위의 상장 목록과 같은 회사들이었다 (사용자 결정, 2026-12-29)', () => {
    render(<Dashboard records={rs} meta={okMeta} today={T} />);
    expect(screen.queryByTestId('watch-listed')).toBeNull(); expect(screen.getByTestId('watch').textContent).not.toContain('최근 상장 성적');
  });
  it('승인 효력 만료 임박은 해당 회사가 있을 때만 나온다', () => {
    render(<Dashboard records={rs.filter(r => r.id !== 'w1')} meta={okMeta} today={T} />);
    expect(screen.queryByTestId('watch-expiry')).toBeNull(); expect(screen.getByTestId('watch-slow')).toBeTruthy();
  });
  it('장기 대기는 5곳까지 보이고 나머지는 더 보기로 편다', () => {
    render(<Dashboard records={Array.from({ length: 8 }, (_, i) => rec({ id: `s${i}`, name: `대기${i}`, dates: { preReviewFiled: `2026-05-0${i + 1}` } }))} meta={okMeta} today={T} />);
    const card = screen.getByTestId('watch-slow'); expect(card.textContent).toContain('8곳'); expect(within(card).getAllByRole('listitem')).toHaveLength(5);
    fireEvent.click(within(card).getByRole('button', { name: '더 보기 (3곳 남음)' })); expect(within(card).getAllByRole('listitem')).toHaveLength(8);
    fireEvent.click(within(card).getByRole('button', { name: '접기' })); expect(within(card).getAllByRole('listitem')).toHaveLength(5);
  });
  it('승인 효력 만료 임박: approved without a filing, expiring within 60 days', () => {
    render(<Dashboard records={rs} meta={okMeta} today={T} />);
    const rows = within(screen.getByTestId('watch-expiry')).getAllByRole('listitem').map(li => li.textContent);
    expect(rows).toEqual(['곧만료승인 7.10만료 1.10, D-25']);
  });
  it('예비심사 장기 대기: pending 90 days or more, longest first', () => {
    render(<Dashboard records={rs} meta={okMeta} today={T} />);
    const rows = within(screen.getByTestId('watch-slow')).getAllByRole('listitem').map(li => li.textContent);
    expect(rows).toEqual(['오래대기청구 8.20118일째']);
    expect(within(screen.getByTestId('watch-slow')).getByRole('link', { name: /오래대기/ }).getAttribute('href')).toMatch(/\/company\/p1\/?$/);
  });
});

describe('재상장 유형', () => {
  it('is on at first like every type and can be turned off', () => {
    const rs = [rec({ id: 'k', name: '분할재상장', listingType: 'relisting', dates: { preReviewFiled: '2026-08-21' } }),
      rec({ id: 'n', name: '신규청구', dates: { preReviewFiled: '2026-09-01' } })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    const pre = () => within(screen.getByTestId('pipeline')).getByTestId('stage-review').textContent;
    expect(pre()).toContain('2');
    fireEvent.click(screen.getByRole('button', { name: /^유형/ }));
    const chip = screen.getByRole('button', { name: '재상장' });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(chip);
    expect(pre()).toContain('1');
  });
});

describe('일정 연기 표시', () => {
  const p = rec({ id: 'pgt', name: '연기사', reviewOutcome: 'approved',
    dates: { preReviewFiled: '2026-02-27', reviewResult: '2026-11-19', registrationFiled: '2026-11-20', demandForecastStart: '2027-01-15', demandForecastEnd: '2027-01-21', subscriptionStart: '2027-01-26', subscriptionEnd: '2027-01-27' },
    offer: { priceBandLow: 15000, priceBandHigh: 18000, underwriters: ['한국투자증권'] },
    postponed: { demandForecastStart: '2026-12-08', subscriptionStart: '2026-12-17', priceBandLow: 18000, priceBandHigh: 20000 } });
  it('the 공모 진행 row says 일정 연기', () => {
    render(<Dashboard records={[p]} meta={okMeta} today={TODAY} />);
    const row = within(screen.getByTestId('company-list')).getByText('연기사').closest('li')!;
    expect(within(row).getByTestId('postponed').textContent).toBe('일정 연기');
    expect(within(row).getByTestId('postponed').getAttribute('title')).toContain('청약 12.17 → 1.26');
  });
});


describe('월별 예비심사 차트 제목', () => {
  it('uses a plain title instead of a trend verdict', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} />);
    const h = within(screen.getByTestId('trend')).getByRole('heading', { level: 3 }).textContent;
    expect(h).toBe('월별 예비심사 청구·승인');
    expect(screen.getByTestId('trend').textContent).not.toMatch(/추세|예년 수준/);
  });
});

describe('테마 under 업종 on the home list', () => {
  it('shows the company themes on a second line under the industry, and nothing when there are none', () => {
    const a = rec({ id: 'ta', name: '테마사', dates: { preReviewFiled: '2026-12-01' }, financials: { industry: '소프트웨어 개발 및 공급업' } });
    const b = rec({ id: 'tb', name: '무테마사', dates: { preReviewFiled: '2026-12-02' }, financials: { industry: '기타 금융업' } });
    render(<Dashboard records={[a, b]} meta={okMeta} today={TODAY} themes={{ ta: ['AI', '로봇'] }} />);
    fireEvent.click(screen.getByRole('tab', { name: /^예비심사 중/ }));
    expect(listRow('테마사').querySelector('[data-testid="themes"]')!.textContent).toBe('AI, 로봇');
    expect(listRow('무테마사').querySelector('[data-testid="themes"]')).toBeNull();
  });
});

describe('IPO 뉴스 더보기', () => {
  const many = Array.from({ length: 23 }, (_, i) => ({ title: `기사 ${i + 1}`, url: `u${i}`, source: '한국경제', published: '2026-12-18T01:00:00.000Z', ...(i === 0 ? { tag: '정책' as const } : {}) }));
  it('shows 8 first, then 10 more per click, and the button goes away at the end', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} news={many} />);
    const box = screen.getByTestId('news');
    const count = () => box.querySelectorAll('li').length;
    expect(count()).toBe(8);
    fireEvent.click([...box.querySelectorAll('button:not([data-on="phone"])')][0]);
    expect(count()).toBe(18);
    fireEvent.click([...box.querySelectorAll('button:not([data-on="phone"])')][0]);
    expect(count()).toBe(22);   // 정책 기사 1건은 정책 뉴스 칸으로
    expect([...box.querySelectorAll('button:not([data-on="phone"])')][0] ?? null).toBeNull();
  });
  it('marks big-IPO stories with a small tag', () => {
    const big = many.map((x, i) => (i === 1 ? { ...x, tag: '대형' as const } : x));
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} news={big} />);
    expect(screen.getByTestId('news').querySelector('li [data-testid="news-tag"]')!.textContent).toBe('대형');
  });
});

describe('휴대폰 목록 한 칸', () => {
  it('each row carries a phone-only summary for its tab', () => {
    const r = rec({ id: 'mk', name: '모바일사', dates: { preReviewFiled: '2026-10-02' } });
    render(<Dashboard records={[r]} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^예비심사 중/ }));
    const key = listRow('모바일사').querySelector('[data-testid="m-key"]')!;
    expect(key.textContent).toContain('청구 26.10.2');
    expect(listRow('모바일사').querySelector('[data-testid="review-bar"]')!.textContent).toMatch(/^심사 \d+일째$/);
  });
  it('shows the third line when there is one', () => {
    const r = rec({ id: 'mk', name: '청약끝', dates: { registrationFiled: '2026-11-01', subscriptionStart: '2026-12-01', subscriptionEnd: '2026-12-02', listing: '2026-12-31' }, results: { institutionalCompetition: 65.5, retailCompetition: 123.9 } });
    render(<Dashboard records={[r]} meta={okMeta} today="2026-12-23" />); fireEvent.click(screen.getByRole('tab', { name: /^상장 예정/ }));
    expect([...listRow('청약끝').querySelector('[data-testid="m-key"]')!.children].map(x => x.textContent)).toEqual(['상장 26.12.31', '공모가 미정']);
    expect(listRow('청약끝').querySelector('[data-testid="retail-phone"]')!.textContent).toBe('일반경쟁률 123.9:1');
  });
  it('phone CSS hides the extra columns and shows the summary, without cutting the name', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    const phone = css.slice(css.indexOf('/* 휴대폰 목록'));
    expect(phone).toMatch(/\.mKey \{ display: (block|flex)/);
    expect(phone).toMatch(/\.list \.col, \.list \.pill, \.list \.rank/);
    expect(phone).toMatch(/\.nm b \{[^}]*white-space: normal/);
  });
});

describe('home headline on one line', () => {
  it('the headline is fitted to one line (shrinks instead of wrapping)', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const h = screen.getByRole('heading', { level: 1 });
    expect(h.getAttribute('data-fit')).toBe('line');
  });
});

describe('오늘은 자정(KST)에 바로 넘어감', () => {
  afterEach(() => { vi.useRealTimers(); cleanup(); });
  it('a page left open rolls the week highlight to the next day at KST midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date('2026-12-15T14:59:00Z'));          // KST 12.15 23:59
    render(<Dashboard records={[...records, rec({ id: 'wk', name: '그주청약', dates: { preReviewFiled: '2026-08-01', registrationFiled: '2026-11-01', subscriptionStart: '2026-12-17', subscriptionEnd: '2026-12-18' } } as never)]} meta={okMeta} today="2026-12-15" />);
    const day = () => screen.getByTestId('week').querySelector('[data-today]')?.textContent ?? '';
    expect(day()).toContain('15');
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000);             // KST 12.16 00:01
    expect(day()).toContain('16');
  });
});

describe('목록 머리글 정렬', () => {
  it('the 단계 header is centred like the stage badges under it', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const head = screen.getByTestId('list-head');
    expect(within(head).getByText('단계').getAttribute('data-align')).toBe('center');
  });
});

describe('목록은 올해 것만', () => {
  it('has no period picker; the tab row says which year it shows', () => {
    const { container } = render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.queryByRole('button', { name: /^기간/ })).toBeNull();
    const basis = () => container.querySelector('[data-testid="tab-basis"]')!.textContent, tab = (n: RegExp) => fireEvent.click(screen.getByRole('tab', { name: n }));   // 탭마다 세는 기준이 달라 그 탭의 것을 적는다
    tab(/^상장 \d/); expect(basis()).toBe('2026년에 상장한 곳'); tab(/^심사 결과/); expect(basis()).toBe('최근 3개월에 나온 결과'); tab(/^예비심사 중/); expect(basis()).toMatch(/^26\.\d+\.\d+ 현재$/);
  });
  it('ignores an old link that carried a period, so the 상장 tab always equals 올해 상장', () => {
    window.history.replaceState(null, '', '/?from=2025-01-01&to=2025-12-31');
    const l = (id: string, d: string) => rec({ id, name: id, dates: { listing: d } });
    render(<Dashboard records={[l('올해사', '2026-06-10'), l('작년사', '2025-06-10')]} meta={okMeta} today={TODAY} />);
    expect(screen.getByRole('tab', { name: /^상장 \d/ }).querySelector('small')!.textContent).toBe('1');
    expect(screen.getByTestId('stage-listed').querySelector('b')!.textContent).toBe('1곳');
  });
});

describe('단계 숫자', () => {
  it('shows counts only, no proportional bars (stages are different cohorts)', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} />);
    expect(within(screen.getByTestId('pipeline')).queryAllByTestId('flow-bar')).toHaveLength(0);
  });
});

describe('stage list from the summary numbers is newest first', () => {
  it('심사 승인 list sorts by the result date, latest on top', () => {
    const more = [...records,
      rec({ id: 'x1', name: '일월승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-07-01' } }),
      rec({ id: 'x2', name: '십이월승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-09-01', reviewResult: '2026-12-10' } }),
      rec({ id: 'x3', name: '칠월승인', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-09-29' } })];
    render(<Dashboard records={more} meta={okMeta} today={TODAY} />);
    fireEvent.click(within(screen.getByTestId('pipeline')).getByTestId('stage-waiting'));
    const names = within(screen.getByTestId('company-list')).getAllByTestId('company-row').map(li => li.querySelector('b')!.textContent);
    expect(names.slice(0, 3)).toEqual(['십이월승인', '칠월승인', '일월승인']);
  });
});


describe('상장 예정은 내일부터', () => {
  it('today’s listing is not in 상장 예정; the first date shown is the next one', () => {
    const l = (id: string, listing: string) => rec({ id, name: id, dates: { preReviewFiled: '2026-05-01', subscriptionStart: '2026-12-08', subscriptionEnd: '2026-12-09', listing } });
    render(<Dashboard records={[l('오늘사', '2026-12-15'), l('내일사', '2026-12-16')]} meta={okMeta} today="2026-12-15" />);
    const card = screen.getByTestId('stage-listing_scheduled');
    expect(card.textContent).toContain('1곳'); expect(card.textContent).toContain('12.16 첫 상장');
  });
});

describe('일정 변경 표시', () => {
  it('marks a company whose schedule moved in the last 7 days, in the list and the week', () => {
    const r = rec({ id: 'mv', name: '변경사', dates: { registrationFiled: '2026-11-20', subscriptionStart: '2026-12-16', subscriptionEnd: '2026-12-17', listing: '2026-12-24' } });
    const changes = { mv: [{ id: 'mv', name: '변경사', field: 'subscriptionStart' as const, from: '2026-12-14', to: '2026-12-16', at: '2026-12-14T10:00:00Z' }] };
    render(<Dashboard records={[...records, r]} meta={okMeta} today={TODAY} changes={changes} />);
    const row = within(screen.getByTestId('company-list')).getByText('변경사').closest('li')!;
    const tag = within(row).getByTestId('sched-changed');
    expect(tag.textContent).toBe('일정 변경');
    expect(tag.getAttribute('title')).toContain('청약 시작 12.14 → 12.16');
    expect(within(screen.getByTestId('week')).getAllByTestId('sched-changed').length).toBeGreaterThan(0);
  });
});

describe('상장 당일 장중 수익률 표시', () => {
  it('the return cell says 장중 with the time instead of 첫날', () => {
    const more = [...records, rec({ id: 'g', name: '오늘상장', dates: { preReviewFiled: '2026-03-01', registrationFiled: '2026-08-01', listing: '2026-11-02' },
      offer: { finalPrice: 10000 }, prices: { firstDayClose: 23000, liveAt: '14:20' } })];
    render(<Dashboard records={more} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    const ret = within(screen.getByTestId('company-list')).getByText('오늘상장').closest('a')!.querySelector('[data-testid="return"]')!;
    expect(ret.textContent).toContain('장중 14:20 +130.0%');
    expect(ret.textContent).not.toContain('첫날');
  });
});

describe('단계 줄의 상장 칸', () => {
  const more = () => [...records,
    rec({ id: 'L1', name: '올해상장A', dates: { preReviewFiled: '2026-03-01', listing: '2026-12-02' } }),
    rec({ id: 'L2', name: '올해상장B', dates: { preReviewFiled: '2026-01-01', listing: '2026-06-10' } }),
    rec({ id: 'L3', name: '작년상장', dates: { preReviewFiled: '2025-01-01', listing: '2025-08-10' } }),
    rec({ id: 'L4', name: '오늘상장', dates: { preReviewFiled: '2026-05-01', listing: TODAY } })];
  it('counts this year’s listings including today’s, the same number as 통계, with this month underneath', () => {
    render(<Dashboard records={more()} meta={okMeta} today={TODAY} />);
    const card = within(screen.getByTestId('pipeline')).getByTestId('stage-listed');
    expect(card.textContent).toContain('상장');
    expect(card.textContent).toContain('3곳');
    expect(card.textContent).toContain('12월 2곳');
  });
  it('clicking it lists only this year’s listings', () => {
    render(<Dashboard records={more()} meta={okMeta} today={TODAY} />);
    fireEvent.click(within(screen.getByTestId('pipeline')).getByTestId('stage-listed'));
    const list = screen.getByTestId('company-list');
    expect(within(list).getByText('올해상장A')).toBeTruthy();
    expect(within(list).getByText('올해상장B')).toBeTruthy();
    expect(within(list).queryByText('작년상장')).toBeNull();
    expect(within(list).getByText('오늘상장')).toBeTruthy();
  });
});

describe('월별 청구·승인 그래프 설명', () => {
  it('says only the period, no commentary', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    expect(screen.getByText('최근 12개월')).toBeTruthy();
    expect(screen.queryByText(/들쭉날쭉|선택한 필터 기준/)).toBeNull();
  });
});

describe('정책 뉴스와 IPO 뉴스 나누기', () => {
  const items = [
    { title: '금융위 공모주 제도 개편', url: 'p1', source: '연합뉴스', published: '2026-12-18T01:00:00.000Z', tag: '정책' as const },
    { title: '대형 IPO 상장', url: 'b1', source: '한국경제', published: '2026-12-17T01:00:00.000Z', tag: '대형' as const },
    { title: '보통 IPO 기사', url: 'n1', source: '머니투데이', published: '2026-12-16T01:00:00.000Z' },
  ];
  it('policy stories go to their own 정책 뉴스 box, the rest stay in IPO 뉴스', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} news={items} />);
    const pol = screen.getByTestId('policy-news'), ipo = screen.getByTestId('news');
    expect(within(pol).getByRole('heading').textContent).toBe('정책 뉴스');
    expect(within(pol).getByText('금융위 공모주 제도 개편')).toBeTruthy();
    expect(within(pol).queryByTestId('news-tag')).toBeNull();      // 이미 정책 칸이라 꼬리표 없음
    expect(within(ipo).queryByText('금융위 공모주 제도 개편')).toBeNull();
    expect(within(ipo).getByText('대형 IPO 상장')).toBeTruthy();
    expect(within(ipo).getByText('보통 IPO 기사')).toBeTruthy();
  });
  it('with no policy story the box stays and says so, with a link to 정책·규제', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} news={items.slice(1)} />);
    const pol = screen.getByTestId('policy-news');
    expect(pol.textContent).toContain('최근 정책·규제 기사가 없습니다');
    expect(within(pol).getByRole('link', { name: /정책·규제/ }).getAttribute('href')).toMatch(/\/policy\/?$/);
  });
});

describe('홈 순서: 회사 목록 다음에 온도계·계산기', () => {
  it('the company list comes before the 온도계·계산기 row', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const list = screen.getByTestId('company-list'), calc = screen.getByTestId('allot');
    expect(list.compareDocumentPosition(calc) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('뉴스 순서와 정책 기사 대신 보여주기', () => {
  const ipoItems = [{ title: '보통 IPO 기사', url: 'n1', source: '머니투데이', published: '2026-12-16T01:00:00.000Z' }];
  const feed = [
    { title: '거래소, 데스틴파워 코스닥 상장 승인', url: 'f1', source: '연합뉴스', published: '2026-12-18T01:00:00.000Z' },
    { title: '금감원, 회계부정 4건 공개', url: 'f2', source: '뉴시스', published: '2026-12-16T01:00:00.000Z' },
  ];
  it('IPO 뉴스 comes before 정책 뉴스', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} news={ipoItems} policyFeed={feed} />);
    const ipo = screen.getByTestId('news'), pol = screen.getByTestId('policy-news');
    expect(ipo.compareDocumentPosition(pol) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('with no policy story, shows the latest 금융당국·거래소 stories instead of an empty box', () => {
    render(<Dashboard records={[]} meta={okMeta} today={TODAY} news={ipoItems} policyFeed={feed} />);
    const pol = screen.getByTestId('policy-news');
    expect(within(pol).getAllByRole('link').map(a => a.getAttribute('href')).slice(0, 2)).toEqual(['f1', 'f2']);
    expect(pol.textContent).not.toContain('기사가 없습니다');
  });
});

describe('시장 숫자: 그래프 아래 가로 한 줄', () => {
  it('월별 그래프 다음, 장기 대기와 한 줄. 온도계나 분기 성적과 겹치는 숫자는 빼고 여섯 개만 (사용자 결정, 2026-12-29)', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const row = screen.getByTestId('watch'), facts = screen.getByTestId('facts');
    expect(screen.getByTestId('trend').nextElementSibling).toBe(row); expect(row.firstElementChild).toBe(facts);
    expect(screen.getAllByTestId('fact').map(f => f.querySelector('span')!.textContent)).toEqual(['예비심사 청구', '평균 심사 기간결과일 기준', '심사 승인율결과일 기준', '미승인·철회율결과일 기준', '공모금액 합계', '상장']);
    expect(facts.textContent).toContain('청구한 해로 세는 통계와');   // 청구한 해로 세는 통계와 숫자가 다른 까닭 (2026-12-29)
  });
});

describe('수요예측 전 공모 진행 회사', () => {
  const pre = rec({ id: 'pre', name: '수요예측전', market: 'KOSDAQ', listingType: 'general', dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-10-01', registrationFiled: '2026-12-10', demandForecastStart: '2027-01-15', subscriptionStart: '2027-01-26' }, reviewOutcome: 'approved',
    offer: { underwriters: ['한국투자증권'], priceBandLow: 15000, priceBandHigh: 18000, shares: 1_400_000 } });
  it('shows the expected offer amount from the price band and says the final price comes after the 수요예측', () => {
    render(<Dashboard records={[pre]} meta={okMeta} today={TODAY} />);
    const row = screen.getAllByTestId('company-row').find(x => x.textContent!.includes('수요예측전'))!;
    expect(within(row as HTMLElement).getByTestId('amount').textContent).toContain('210~252억');
    expect(within(row as HTMLElement).getByTestId('final-price').textContent).toContain('수요예측 후');
  });
});

describe('머리 문장의 숫자를 누르면 그 회사들', () => {
  it('clicking 1곳 상장 narrows the list to today’s listing; 공모를 기다리는 곳 opens the 공모 대기 tab', () => {
    const rs = [rec({ id: 'L0', name: '오늘상장사', market: 'KOSDAQ', listingType: 'general', dates: { listing: TODAY }, offer: { underwriters: [], finalPrice: 10000 } }),
      rec({ id: 'L1', name: '목요상장사', market: 'KOSDAQ', listingType: 'general', dates: { listing: '2026-12-24' }, offer: { underwriters: [], finalPrice: 10000 } }),
      ...records];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('button', { name: '1곳 상장' }));
    const names = screen.getAllByTestId('company-row').map(r => r.textContent!);
    expect(names.length).toBe(1);
    expect(names[0]).toContain('오늘상장사');
    // 목록 제목은 '오늘 상장 1곳' (숫자가 두 번 붙지 않게)
    expect(screen.getByText('오늘 상장 1곳')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/1곳 1곳/);
  });
});

describe('휴대폰 머리 문장: 쉼표마다 줄 바꿈', () => {
  it('puts a phone-only line break after each comma of the headline', () => {
    const rs = [rec({ id: 'L0', name: '오늘상장사', market: 'KOSDAQ', listingType: 'general', dates: { listing: TODAY }, offer: { underwriters: [], finalPrice: 10000 } }),
      rec({ id: 'L1', name: '목요상장사', market: 'KOSDAQ', listingType: 'general', dates: { listing: '2026-12-17' }, offer: { underwriters: [], finalPrice: 10000 } }), ...records];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    const h = document.querySelector('[data-fit="line"]')!;
    const commas = (h.textContent!.match(/,/g) ?? []).length;
    expect(commas).toBeGreaterThan(0);
    expect(h.querySelectorAll('br[data-phone-break]').length).toBe(commas);
  });
});

describe('휴대폰 홈 목록: 시장·주관사 옆 트랙', () => {
  it('shows the track next to the market and broker, only on phones (PC has its own column)', () => {
    const rs = [rec({ id: 'm1', name: '특례폰', track: 'tech', offer: { underwriters: ['가증권'] } as never, dates: { registrationFiled: '2026-11-20', demandForecastStart: '2026-12-20' } }),
      rec({ id: 'm2', name: '모름폰', dates: { registrationFiled: '2026-11-21', demandForecastStart: '2026-12-21' } })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    const t = listRow('특례폰').querySelector('[data-testid="track-inline"]');
    expect(t!.textContent).toBe('기술특례');
    expect(listRow('모름폰').querySelector('[data-testid="track-inline"]')).toBeNull();
    const css = readFileSync('src/components/dashboard.module.css', 'utf8');
    expect(css).toMatch(/\.trackInline\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/@media \(max-width: 960px\)[^@]*\.trackInline\s*\{[^}]*display:\s*inline/);
  });
});

describe('이번 주 일정: 시장 옆 트랙', () => {
  it('puts the track right after the market in the week schedule', () => {
    const rs = [rec({ id: 'w1', name: '주간특례', market: 'KOSDAQ', track: 'tech', dates: { registrationFiled: '2026-11-20', demandForecastStart: TODAY, demandForecastEnd: TODAY } }),
      rec({ id: 'w2', name: '주간일반', market: 'KOSDAQ', dates: { registrationFiled: '2026-11-20', demandForecastStart: TODAY, demandForecastEnd: TODAY } })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    const info = (n: string) => [...screen.getByTestId('week').querySelectorAll('li')].find(li => li.textContent!.includes(n))!.querySelector('[data-testid="ev-info"]')!;
    const parts = [...info('주간특례').querySelectorAll('span')].map(x => x.textContent);
    expect(parts.slice(0, 2)).toEqual(['코스닥', '기술특례']);
    expect([...info('주간일반').querySelectorAll('span')].map(x => x.textContent)).not.toContain('기술특례');
  });
});

describe('필터 드롭다운 (탭 줄 오른쪽)', () => {
  it('시장·유형 sit at the top, above the numbers they filter', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const top = screen.getByTestId('filter-top');
    expect(within(top).getAllByRole('button').map(b => b.textContent)).toEqual(['시장전체', '유형전체']);
    expect(top.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('the top numbers and the 상장 tab move together when a type is turned off', () => {
    const l = (id: string, listingType: 'general' | 'spac') => rec({ id, name: id, listingType, dates: { listing: '2026-06-10' } });
    render(<Dashboard records={[l('일반사', 'general'), l('스팩사', 'spac')]} meta={okMeta} today={TODAY} />);
    const nums = () => [screen.getByTestId('stage-listed').querySelector('b')!.textContent, screen.getByRole('tab', { name: /^상장 \d/ }).querySelector('small')!.textContent];
    expect(nums()).toEqual(['2곳', '2']);
    spacOff(); expect(nums()).toEqual(['1곳', '1']);
  });
  it('market and type menus are a vertical list with a check on the right, saying several can be chosen (C안)', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('button', { name: /^시장/ }));
    const g = screen.getByRole('group', { name: '시장' });
    expect(g.getAttribute('data-list')).toBe('');
    expect(g.textContent).toContain('여러 개 고를 수 있습니다');
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/\.ddMenu\[data-list\]\s*\{[^}]*flex-direction:\s*column/);
    expect(css).toMatch(/\.ddMenu\[data-list\] button\[aria-pressed="true"\]::after/);
  });
  it('opens a menu of choices, and a changed dropdown is marked', () => {
    render(<Dashboard records={records} meta={okMeta} today={TODAY} />);
    const mk = screen.getByRole('button', { name: /^시장/ });
    expect(mk.getAttribute('data-changed')).toBeNull();
    fireEvent.click(mk);
    expect(mk.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(within(screen.getByRole('group', { name: '시장' })).getByRole('button', { name: '코스닥' }));
    expect(mk.textContent).toBe('시장코스피, 코넥스');   // 누른 것만 꺼진다
    expect(mk.getAttribute('data-changed')).toBe('');
    const ty = screen.getByRole('button', { name: /^유형/ }); fireEvent.mouseDown(ty); fireEvent.click(ty);
    expect(screen.getByRole('group', { name: '유형' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: '시장' })).toBeNull();   // 하나만 열린다
  });
});

describe('상장 당일 가격이 아직 없을 때', () => {
  it('says the return comes after the close instead of a dash', () => {
    const r = rec({ id: 'td', name: '오늘상장사', listingType: 'general', reviewOutcome: 'approved',
      dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-08-01', registrationFiled: '2026-10-01', subscriptionStart: '2026-11-25', subscriptionEnd: '2026-11-26', listing: TODAY },
      offer: { finalPrice: 6000, underwriters: ['한국투자증권'] } });
    render(<Dashboard records={[...records, r]} meta={okMeta} today={TODAY} />);
    fireEvent.click(screen.getByRole('tab', { name: /^상장 \d/ }));
    expect(screen.getAllByTestId('return').some(c => c.textContent!.includes('장 마감 후 반영'))).toBe(true);
  });
});

describe('홈 아래쪽 순서', () => {
  it('the market thermometer comes before the quarterly final-price and first-day figures', () => {
    const L = (id: string) => rec({ id, name: id, listingType: 'general', dates: { listing: '2026-11-02' }, offer: { finalPrice: 10000, priceBandLow: 8000, priceBandHigh: 10000 }, prices: { firstDayClose: 12000 }, results: { institutionalCompetition: 900, lockupRatio: 0.1 } });
    render(<Dashboard records={['a', 'b', 'c', 'd', 'e', 'f'].map(L)} meta={okMeta} today={TODAY} />);
    expect(screen.getByTestId('allot').compareDocumentPosition(screen.getByTestId('home-pricing')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('기준 줄은 PC에서 따라온다', () => {
  it('the 시장·유형 row sticks under the menu on wide screens and the list header sticks below it', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/min-width: 961px[^}]*\{\s*\.heroTop \{[^}]*position: sticky;[^}]*top: var\(--stick\)/);
    expect(css).toMatch(/\.listhead \{ top: calc\(var\(--stick\) \+ 52px\)/);
  });
});

describe('승인 효력을 연장한 회사', () => {
  it('stays in 심사 승인 and 공모 대기, labelled 효력 연장', () => {
    const r = rec({ id: 'ext', name: '연장사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-01-05', reviewResult: '2026-05-20' }, preReview: { sponsors: [], result: '심사 승인' } });
    render(<Dashboard records={[r]} meta={okMeta} today={TODAY} />);
    expect(screen.getByTestId('stage-waiting').querySelector('b')!.textContent).toBe('1곳');
    fireEvent.click(screen.getByRole('tab', { name: /^공모 대기/ }));
    expect(screen.getByTestId('approved-at').textContent).toBe('승인 26.5.20효력 연장');
  });
});

describe('위 숫자 줄과 아래 탭은 같은 항목 (PC 8개, 휴대폰 5개)', () => {
  const PC = ['예비심사 중', '심사 결과', '공모 대기', '신고서 제출', '수요예측', '청약', '상장 예정', '상장'];
  const rs = [
    rec({ id: 'p', name: '청구사', dates: { preReviewFiled: '2026-11-01' } }),
    rec({ id: 'w', name: '대기사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-10-01' } }),
    rec({ id: 'x', name: '미승인사', reviewOutcome: 'rejected', dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-10-02' } }),
    rec({ id: 'f', name: '신고서사', dates: { preReviewFiled: '2026-05-01', registrationFiled: '2026-12-01' } }),
    rec({ id: 's', name: '예정사', dates: { preReviewFiled: '2026-05-01', registrationFiled: '2026-11-01', subscriptionStart: '2026-12-08', subscriptionEnd: '2026-12-09', listing: '2026-12-18' } }),
    rec({ id: 'l', name: '상장사', dates: { preReviewFiled: '2026-01-01', listing: '2026-06-10' } })];
  const top = () => within(screen.getByTestId('pipeline')).getAllByRole('button');
  const tabs = (hide: string) => screen.getAllByRole('tab').filter(t => t.getAttribute('data-only') !== hide);
  it('PC: the same 8 names and numbers above and below; clicking above selects the tab below', () => {
    wide(true); render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    expect(top().map(b => b.querySelector('span')!.textContent)).toEqual(PC);
    expect(tabs('phone').map(t => t.firstChild!.textContent!.trim())).toEqual(PC);
    expect(tabs('phone').map(t => t.querySelector('small')!.textContent)).toEqual(top().map(b => b.querySelector('b')!.firstChild!.textContent));
    fireEvent.click(top()[3]);
    expect(screen.getByRole('tab', { selected: true }).textContent).toContain('신고서 제출');
    expect(screen.getAllByTestId('company-row').map(r => r.textContent)).toHaveLength(1);
    expect(screen.queryByTestId('focus-chip')).toBeNull();
  });
  const open = () => screen.getByRole('tab', { selected: true }).textContent;
  it('opens on 상장 (this year) on PC and phones alike; phones keep 5 tabs', () => {
    wide(true); const a = render(<Dashboard records={rs} meta={okMeta} today={TODAY} />); expect(open()).toMatch(/^상장\s*\d/); a.unmount();
    wide(false); render(<Dashboard records={rs} meta={okMeta} today={TODAY} />); expect(open()).toMatch(/^상장\s*\d/);
    expect(tabs('pc').map(t => t.firstChild!.textContent!.trim())).toEqual(['예비심사 중', '심사 결과', '공모 대기', '공모 진행', '상장']);
  });
  it('early in the year, with no listing yet, it opens on the stage in progress', () => {
    const none = rs.filter(r => !(r.dates.listing && r.dates.listing <= TODAY));
    wide(true); const a = render(<Dashboard records={none} meta={okMeta} today={TODAY} />); expect(open()).toContain('상장 예정'); a.unmount();
    wide(false); render(<Dashboard records={none} meta={okMeta} today={TODAY} />); expect(open()).toContain('공모 진행');
  });
});

describe('홈 정책 뉴스: 비슷한 기사는 하나', () => {
  it('shows one article for the same rule in the same week', () => {
    const n = (published: string, title: string) => ({ title, url: title, source: 's', published, tag: '정책' as const });
    render(<Dashboard records={records} meta={okMeta} today={TODAY} news={[n('2026-12-10', "'공모주 단타' 줄일 코너스톤 13일 도입"), n('2026-12-09', '코너스톤 본격 도입…자본시장법 시행령 의결')]} />);
    expect(within(screen.getByTestId('policy-news')).getAllByRole('link').map(a => a.textContent).join()).not.toContain('단타');
    expect(screen.getByTestId('policy-news').textContent).toContain('시행령 의결');
  });
});

describe('공모가 대비: 가격 기준일과 지연', () => {
  it('says which close the returns use and how late they can be', () => {
    const rs = [rec({ id: 'p1', name: '가격사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-01-02', listing: '2026-12-01' }, offer: { finalPrice: 1000 }, prices: { firstDayClose: 1100, latest: 1200, latestDate: '2026-12-11' } }),
      rec({ id: 'p2', name: '옛가격', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-01-02', listing: '2026-11-01' }, offer: { finalPrice: 1000 }, prices: { firstDayClose: 1100, latest: 1200, latestDate: '2026-12-10' } })];
    render(<Dashboard records={rs} meta={okMeta} today={TODAY} />);
    expect(screen.getByTestId('list-head').textContent).toContain('공모가 대비26.12.11 종가최대 1거래일 지연');
    expect(screen.getByTestId('price-basis').textContent).toBe('공모가 대비는 26.12.11 종가 기준, 최대 1거래일 지연');   // 휴대폰에는 표 머리가 없다
  });
});

describe('심사 탭: 해가 다른 날짜', () => {
  it('writes the year, so a filing from last year is not taken for this year', () => {
    render(<Dashboard records={[rec({ id: 'a', name: '작년청구', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2025-11-13', reviewResult: '2026-10-30' } })]} meta={okMeta} today="2026-12-23" />);
    fireEvent.click(screen.getByRole('tab', { name: /^심사 결과/ })); const row = within(listRow('작년청구') as HTMLElement);
    expect(row.getByTestId('filed').textContent).toBe('25.11.13결과까지 351일'); expect(row.getByTestId('m-key').textContent).toBe('철회 26.10.30청구 25.11.13');
  });
});

describe('심사 탭: 승인 만료일과 공모금액', () => {
  const T = '2026-12-23';
  const one = (p: Parameters<typeof rec>[0]) => { render(<Dashboard records={[rec({ id: 'a', name: '한곳', ...p })]} meta={okMeta} today={T} />); fireEvent.click(screen.getByRole('tab', { name: /^심사 결과/ })); return within(listRow('한곳') as HTMLElement); };
  it('the day the approval runs out sits under the review length; other results have none', () => {
    const cell = one({ reviewOutcome: 'approved', preReview: { result: '심사 승인' }, dates: { preReviewFiled: '2026-05-21', reviewResult: '2026-12-17' } } as never).getByTestId('filed');
    expect([...cell.children].map(x => x.textContent)).toEqual(['26.5.21', '결과까지 210일', '만료 27.6.17, D-176']); cleanup();
    expect(one({ reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2026-05-21', reviewResult: '2026-12-17' } }).getByTestId('filed').children).toHaveLength(2);
  });
  it('phones lead with the result in 심사 결과 and in 공모 대기, in the same two-line frame', () => {
    const r = { reviewOutcome: 'approved', preReview: { result: '심사 승인' }, dates: { preReviewFiled: '2026-05-21', reviewResult: '2026-12-17' } } as never;
    const lines = () => [...within(listRow('한곳') as HTMLElement).getByTestId('m-key').children].map(e => e.textContent);
    one(r); expect(lines()).toEqual(['승인 26.12.17', '청구 26.5.21']);
    fireEvent.click(screen.getByRole('tab', { name: /^공모 대기/ }));
    expect(lines()).toEqual(['승인 26.12.17', '청구 26.5.21']);
  });
  it('phones show it too, at the end of the bar, for approvals only', () => {
    const q = one({ reviewOutcome: 'approved', preReview: { result: '심사 승인' }, dates: { preReviewFiled: '2026-05-21', reviewResult: '2026-12-17' } } as never);
    expect(q.getByTestId('approval-bar').textContent).toBe('승인 효력만료 27.6.17, D-176'); cleanup();
    expect(one({ reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2026-05-21', reviewResult: '2026-12-17' } }).queryByTestId('approval-bar')).toBeNull();
  });
  it('writes the amount and the part of the listing; until a price is out, the part and the equity, never a guessed amount', () => {
    const profile = { listingShares: 11_010_000, offerShares: 10_000_000 };
    const later = (p: object) => { render(<Dashboard records={[rec({ id: 'a', name: '한곳', dates: { preReviewFiled: '2026-05-21', registrationFiled: '2026-12-18' }, ...p } as never)]} meta={okMeta} today={T} />); fireEvent.click(screen.getByRole('tab', { name: /^신고서 제출/ })); const x = [...within(listRow('한곳') as HTMLElement).getByTestId('offer-plan').children].map(e => e.textContent); cleanup(); return x; };
    expect(later({ profile: { ...profile, offerShares: 2_200_000 }, offer: { priceBandLow: 20000, priceBandHigh: 24000, shares: 2_200_000 } })).toEqual(['공모금액 440~528억', '예상 시총 2,202~2,642억', '상장예정의 20.0%']);   // 희망공모가 × 상장예정주식수
    expect(later({ profile, financials: { equity: -63_308 } })).toEqual(['상장예정의 90.8%', '자기자본 -633억']);   // 금액이 없으면 비율과 자기자본
    expect(later({ profile })).toEqual(['상장예정의 90.8%', '자기자본 미확인']);
    expect(later({ listingType: 'spac', profile })).toEqual(['공모금액 약 200억', '예상 시총 약 220억', '상장예정의 90.8%']);
  });
});

describe('신고서 제출 탭의 칸', () => {
  const T = '2026-12-23';
  const show = (over: object) => {
    render(<Dashboard records={[rec({ id: 'f', name: '제출사', ...over } as never)]} meta={okMeta} today={T} />);
    fireEvent.click(screen.getByRole('tab', { name: /^신고서 제출/ }));
    return within(listRow('제출사') as HTMLElement);
  };
  const base = { preReviewFiled: '2026-07-09', reviewResult: '2026-10-15', registrationFiled: '2026-10-19' };
  it('leaves out results that cannot exist yet, and shows the plan and the two schedules, without the industry', () => {
    const row = show({ dates: { ...base, demandForecastStart: '2027-01-11', demandForecastEnd: '2027-01-15', subscriptionStart: '2027-01-21', subscriptionEnd: '2027-01-22' },
      offer: { underwriters: [], shares: 4_000_000, priceBandLow: 5000, priceBandHigh: 6000 }, financials: { industry: '기초 화학물질 제조업' } });
    const head = screen.getByTestId('list-head').textContent!;
    for (const t of ['기관경쟁률', '일반경쟁률', '기관 신청가격', '확정공모가']) expect(head).not.toContain(t);
    expect(head).toMatch(/매출·순이익공모 예정.*수요예측일청약일첫날유통물량단계$/);
    expect(row.queryByTestId('industry')).toBeNull();
    expect(row.getByTestId('offer-plan').textContent).toContain('공모금액 200~240억');
    expect(row.getByTestId('when-forecast').textContent!.trim()).toBe('27.1.11~15');
    expect(row.getByTestId('when-sub').textContent!.trim()).toBe('27.1.21~22');
    expect(row.queryByTestId('retail')).toBeNull(); expect(row.queryByTestId('final-price')).toBeNull();
  });
  it('writes 미정 when the dates are not set, and the merger day for a SPAC merger', () => {
    expect(show({ dates: base }).getByTestId('when-sub').textContent!.trim()).toBe('미정');
    cleanup();
    const m = show({ listingType: 'spac_merger', dates: base, merger: { merged: '2027-01-22' } });
    expect(m.getByTestId('offer-plan').textContent).toBe('공모 없음');
    expect(m.getByTestId('when-forecast').textContent!.trim()).toBe('없음');
    expect(m.getByTestId('when-sub').textContent).toBe('없음합병 27.1.22');
  });
});

describe('수요예측·상장 예정 탭의 날짜 칸', () => {
  const T = '2026-12-23';
  const open = (tab: RegExp, dates: object) => {
    render(<Dashboard records={[rec({ id: 'g', name: '진행사', dates: { preReviewFiled: '2026-07-09', registrationFiled: '2026-10-19', ...dates } } as never)]} meta={okMeta} today={T} />);
    fireEvent.click(screen.getByRole('tab', { name: tab }));
    return within(listRow('진행사') as HTMLElement);
  };
  it('수요예측: the two schedules take the place of the retail rate, which cannot exist yet', () => {
    const row = open(/^수요예측/, { demandForecastStart: '2026-12-21', demandForecastEnd: '2026-12-28', subscriptionStart: '2027-01-04', subscriptionEnd: '2027-01-05' });
    const head = screen.getByTestId('list-head').textContent!;
    expect(head).not.toContain('일반경쟁률'); expect(head).not.toContain('기관 신청가격'); expect(head).toContain('확정공모가희망공모가수요예측일'); expect(head).toContain('확정공모가');
    expect(row.getByTestId('when-forecast').textContent!.trim()).toBe('26.12.21~28');
    expect(head).toMatch(/확정공모가.*수요예측일청약일상장예정일첫날유통물량단계$/); expect(row.getByTestId('when-listing').textContent!.trim()).toBe('미정');
    const cells = [...listRow('진행사').querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter(t => /^when-|final-price/.test(t!));
    expect(cells).toEqual(['final-price', 'when-forecast', 'when-sub', 'when-listing']);
    expect(row.getByTestId('when-sub').textContent!.trim()).toBe('27.1.4~5');
    expect(row.queryByTestId('retail')).toBeNull();
  });
  it('상장 예정: the listing day and days left sit in the stage, and the market value takes the column', () => {
    render(<Dashboard records={[rec({ id: 'z', name: '예정사', dates: { preReviewFiled: '2026-07-09', registrationFiled: '2026-10-19', subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15', listing: '2026-12-24' },
      offer: { underwriters: [], finalPrice: 8000, amountKrw: 14_080_000_000 }, profile: { listingShares: 14_332_500, offerShares: 2_200_000 } } as never)]} meta={okMeta} today={T} />);
    fireEvent.click(screen.getByRole('tab', { name: /^상장 예정/ }));
    const row = within(listRow('예정사') as HTMLElement), head = screen.getByTestId('list-head').textContent!;
    expect(head).toMatch(/매출·순이익시가총액공모가 기준기관경쟁률.*희망공모가첫날유통물량단계$/); expect(head.match(/시가총액/g)).toHaveLength(1); expect(head).not.toContain('상장예정일'); expect(head).toContain('일반경쟁률');
    expect(row.queryByTestId('when-listing')).toBeNull();
    expect(row.getByTestId('amount').textContent).toMatch(/^약 1,111억공모금액 /); expect(row.getByTestId('cap-narrow').textContent).toBe('시총 약 1,111억');
    expect(row.getByTestId('stage').textContent).toContain('12.24, D-1');
  });
  it('청약: the subscription days and the listing day', () => {
    const row = open(/^청약/, { subscriptionStart: '2026-12-22', subscriptionEnd: '2026-12-23', listing: '2027-01-05' });
    const head = screen.getByTestId('list-head').textContent!;
    expect(head).toMatch(/청약일상장예정일첫날유통물량단계$/); expect(head).toContain('일반경쟁률');
    expect(row.getByTestId('when-sub').textContent).toMatch(/^26\.12\.22~23/);
    expect(row.getByTestId('when-listing').textContent).toBe('27.1.5D-13');
  });
  it('the listing day is 미정 until it is set', () => {
    expect(open(/^청약/, { subscriptionStart: '2026-12-22', subscriptionEnd: '2026-12-23' }).getByTestId('when-listing').textContent!.trim()).toBe('미정');
  });
});

describe('단계별 희망공모가와 환불일', () => {
  const open = (tab: RegExp, dates: object, offer: object = {}) => {
    render(<Dashboard records={[rec({ id: 'h', name: '단계사', dates: { preReviewFiled: '2026-07-09', registrationFiled: '2026-10-19', ...dates }, offer: { underwriters: [], priceBandLow: 5000, priceBandHigh: 6000, ...offer } } as never)]} meta={okMeta} today="2026-12-23" />);
    fireEvent.click(screen.getByRole('tab', { name: tab }));
    return within(listRow('단계사') as HTMLElement);
  };
  it('신고서 제출: the price band shows at every PC width', () => {
    const band = open(/^신고서 제출/, {}).getByTestId('band');
    expect(band.textContent).toBe('5,000원~6,000원'); expect(band.className).not.toMatch(/wide/);
    const head = [...screen.getByTestId('list-head').children].find(e => e.textContent === '희망공모가')!; expect(head.className).not.toMatch(/wide/);
  });
  it('수요예측: the band has its own column at every PC width, in place of the bid prices', () => {
    const row = open(/^수요예측/, { demandForecastStart: '2026-12-21', demandForecastEnd: '2026-12-28' });
    expect(row.getByTestId('final-price').textContent).toBe('미정');
    expect(row.getByTestId('band').textContent).toBe('5,000원~6,000원'); expect(row.getByTestId('band').className).not.toMatch(/wide/);
    expect(row.queryByTestId('bid-bar')).toBeNull();
  });
  it('청약: the refund day under the subscription days; the payment day, named so, when the filing gives no refund day', () => {
    const d = { subscriptionStart: '2026-12-22', subscriptionEnd: '2026-12-23', payment: '2026-12-28' };
    expect(open(/^청약/, { ...d, refund: '2026-12-28' }).getByTestId('when-sub').textContent).toBe('26.12.22~23환불 26.12.28');
    cleanup();
    expect(open(/^청약/, d).getByTestId('when-sub').textContent).toBe('26.12.22~23납입 26.12.28'); cleanup();
    expect(open(/^청약/, { ...d, payment: undefined }).getByTestId('when-sub').textContent).toBe('26.12.22~23환불 미정');
  });
});

describe('첫날 유통물량', () => {
  const rs = [
    rec({ id: 'fa', name: '유통사', dates: { listing: '2026-11-11' }, offer: { finalPrice: 1000 }, prices: { latest: 1100 } }),
    rec({ id: 'fb', name: '모름사', dates: { listing: '2026-11-12' }, offer: { finalPrice: 1000 }, prices: { latest: 1100 } }),
    rec({ id: 'fc', name: '스팩사', listingType: 'spac', dates: { listing: '2026-11-13' }, offer: { finalPrice: 2000 }, prices: { latest: 2100 } }),
    rec({ id: 'fd', name: '예정사', dates: { preReviewFiled: '2026-07-01', registrationFiled: '2026-10-19', subscriptionStart: '2026-12-01', subscriptionEnd: '2026-12-02', listing: '2026-12-30' }, offer: { finalPrice: 1000 } })];
  const show = () => render(<Dashboard records={rs} meta={okMeta} today="2026-12-14" floats={{ fa: { n: 3_624_356, pct: 0.3029, steps: [['2026-12-11', 0.5745], ['2027-01-11', 0.6]] }, fd: { n: 900_000, pct: 0.25, before: true } }} />);
  const cell = (n: string) => within(screen.getAllByTestId('company-row').find(r => r.textContent!.includes(n))!).getByTestId('float').textContent;
  const phone = (n: string) => within(screen.getAllByTestId('company-row').find(r => r.textContent!.includes(n))!).queryByTestId('m-float')?.textContent;
  it('is a column on 상장 with share and stock count; unread says 미확인, SPACs have none', () => {
    show(); fireEvent.click(screen.getByRole('tab', { name: /^상장\s*\d/ }));
    expect(screen.getByTestId('list-head').textContent).toContain('첫날유통물량');
    expect(cell('유통사')).toBe('30.3%현재 57.5%'); expect(cell('모름사')).toMatch(/^미확인/); expect(cell('스팩사')).toMatch(/^—/);
    expect(phone('유통사')).toBe('첫날 유통 30.3%'); expect(phone('모름사')).toBe('첫날 유통 미확인'); expect(phone('스팩사')).toBeUndefined();
  });
  it('is on every tab from 신고서 제출 on', () => {
    const D = { preReviewFiled: '2026-07-01', registrationFiled: '2026-11-19' };
    const xs = [['신고사', {}, /^신고서 제출/], ['예측사', { demandForecastStart: '2026-12-10', demandForecastEnd: '2026-12-16' }, /^수요예측/], ['청약사', { demandForecastStart: '2026-12-01', demandForecastEnd: '2026-12-05', subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15' }, /^청약/]] as const;
    render(<Dashboard records={xs.map(([name, d], i) => rec({ id: `e${i}`, name, track: 'tech', dates: { ...D, ...d } } as never))} meta={okMeta} today="2026-12-14" floats={{ e0: { n: 900_000, pct: 0.25, before: true }, e1: { n: 900_000, pct: 0.25, before: true }, e2: { n: 900_000, pct: 0.25, before: true } }} />);
    for (const [n, , tab] of xs) { fireEvent.click(screen.getByRole('tab', { name: tab })); expect(screen.getByTestId('list-head').textContent).toContain('첫날유통물량'); expect(screen.getByTestId('list-head').textContent).toContain('트랙'); expect(cell(n)).toBe('25.0%확약 반영 전'); expect(phone(n)).toBeUndefined(); }
  });
  it('is on 상장 예정 too, saying when institutional lock-ups are not in yet, and not before a filing', () => {
    show(); fireEvent.click(screen.getByRole('tab', { name: /^상장 예정/ }));
    expect(cell('예정사')).toBe('25.0%확약 반영 전'); expect(phone('예정사')).toBeUndefined();   // 휴대폰은 그 자리에 공모가와 시총
    fireEvent.click(screen.getByRole('tab', { name: /^예비심사 중/ })); expect(screen.getByTestId('list-head').textContent).not.toContain('유통물량');
  });
});

describe('공모금액 칸에는 주식 수를 적지 않는다', () => {
  it('shows only the amount for a listed company', () => {
    render(<Dashboard records={[rec({ id: 'am1', name: '금액사', offer: { underwriters: [], shares: 1_760_000, finalPrice: 8000, amountKrw: 14_080_000_000 } as never, dates: { listing: '2026-12-01' } })]} meta={okMeta} today="2026-12-14" />);
    fireEvent.click(screen.getByRole('tab', { name: /^상장\s*\d/ }));
    expect(screen.getByTestId('amount').textContent).toBe('시총 미확인공모금액 141억');
  });
});

describe('상장 탭의 공모 시총', () => {
  const go = (x: object) => { render(<Dashboard records={[rec({ id: 'mc1', name: '시총사', offer: { underwriters: [], finalPrice: 16400, amountKrw: 29_192_000_000 }, dates: { listing: '2026-12-01' }, ...x } as never)]} meta={okMeta} today="2026-12-14" />); fireEvent.click(screen.getByRole('tab', { name: /^상장\s*\d/ })); };
  it('leads its column with the amount under it, and is under the offer price on screens too narrow for the amount column', () => {
    go({ profile: { listingShares: 12_000_000 } });
    expect(screen.getByTestId('amount').textContent).toBe('1,968억공모금액 292억'); expect(screen.getByTestId('list-head').textContent).toContain('시가총액공모가 기준'); expect(screen.getByTestId('cap-narrow').textContent).toBe('시총 1,968억');
  });
  it('a SPAC merger has no offer price, so no such line', () => { go({ listingType: 'spac_merger', offer: { underwriters: [] } }); expect(screen.getByTestId('amount').textContent).not.toContain('시총'); expect(screen.queryByTestId('cap-narrow')).toBeNull(); });
});

describe('휴대폰 목록의 시총', () => {
  const lines = (x: object, tab: RegExp) => { render(<Dashboard records={[rec({ id: 'pc1', name: '폰회사', profile: { listingShares: 12_000_000 }, offer: { underwriters: [], finalPrice: 16400 }, ...x } as never)]} meta={okMeta} today="2026-12-14" />); fireEvent.click(screen.getByRole('tab', { name: tab })); return [...screen.getByTestId('m-key').children].map(e => e.textContent); };
  it('is on 상장 and 상장 예정', () => {
    expect(lines({ dates: { listing: '2026-12-01' } }, /^상장\s*\d/)).toContain('공모가 16,400원, 시총 1,968억'); cleanup();   // 한 줄로 (사용자 요청)
    expect(lines({ dates: { preReviewFiled: '2026-05-01', reviewResult: '2026-08-01', registrationFiled: '2026-10-01', subscriptionStart: '2026-12-07', subscriptionEnd: '2026-12-08', listing: '2026-12-20' }, reviewOutcome: 'approved' }, /^상장 예정/)).toEqual(['상장 26.12.20', '공모가 16,400원', '시총 약 1,968억']);
  });
  it('is on the phone tab that gathers 신고서 제출 to 상장 예정, for companies waiting to list', () => {
    expect(lines({ dates: { registrationFiled: '2026-10-01', subscriptionStart: '2026-12-07', subscriptionEnd: '2026-12-08', listing: '2026-12-20' } }, /^공모 진행/)).toContain('시총 약 1,968억');
  });
  it('says so when the shares are not known, and leaves the line out without an offer price', () => {
    expect(lines({ profile: undefined, dates: { listing: '2026-12-01' } }, /^상장\s*\d/)).toContain('공모가 16,400원, 시총 미확인'); cleanup();
    expect(lines({ listingType: 'spac_merger', offer: { underwriters: [] }, dates: { listing: '2026-12-01' } }, /^상장\s*\d/).join()).not.toContain('시총');
  });
});

describe('제목 아래 다음 주 일정', () => {
  const go = (rs: object[], today = '2026-12-14') => { cleanup(); render(<Dashboard records={rs.map((x, i) => rec({ id: `nx${i}`, ...x } as never))} meta={okMeta} today={today} />); return screen.getByTestId('hero-next'); };
  const f = (name: string, dates: object, x: object = {}) => ({ name, dates: { registrationFiled: '2026-10-01', ...dates }, ...x });
  const rs = [f('예측사', { demandForecastStart: '2026-12-21', demandForecastEnd: '2026-12-24' }), f('청약사', { subscriptionStart: '2026-12-22' }), f('상장일', { listing: '2026-12-21' }), f('상장이', { listing: '2026-12-25' }),
    f('이번주', { listing: '2026-12-18' }), f('다다음주', { listing: '2026-12-28' }), f('철회사', { listing: '2026-12-22' }, { offerWithdrawn: true })];
  it('counts next week by kind, in the same form as the line above it', () => {
    const el = go(rs); expect(el.textContent).toBe('다음 주 수요예측 1 청약 1 상장 예정 2'); expect(el.previousElementSibling).toBe(screen.getByTestId('hero-week'));
    expect(go([]).textContent).toBe('다음 주 수요예측 0 청약 0 상장 예정 0');
  });
  it('a count opens the list of those companies; a zero is not a button', () => {
    const el = go(rs); fireEvent.click(within(el).getByRole('button', { name: /상장 예정 2$/ }));
    expect(screen.getByTestId('focus-chip').textContent).toContain('다음 주 상장 예정 2곳'); const list = screen.getByTestId('company-list'); expect(within(list).getByText('상장일')).toBeTruthy(); expect(within(list).queryByText('이번주')).toBeNull();
    expect(within(go([])).queryAllByRole('button')).toHaveLength(0);
  });
});

describe('청약·상장 예정 탭도 상장 탭처럼 시총이 먼저', () => {
  const go = (offer: object, tab: RegExp, dates: object) => { cleanup(); render(<Dashboard records={[rec({ id: 'cf', name: '먼저사', reviewOutcome: 'approved', profile: { listingShares: 12_000_000 }, offer: { underwriters: [], ...offer }, dates: { registrationFiled: '2026-10-01', demandForecastStart: '2026-12-01', demandForecastEnd: '2026-12-05', ...dates } } as never)]} meta={okMeta} today="2026-12-14" />); fireEvent.click(screen.getByRole('tab', { name: tab })); return screen.getByTestId('amount').textContent; };
  const sub = { subscriptionStart: '2026-12-14', subscriptionEnd: '2026-12-15' }, due = { subscriptionStart: '2026-12-09', subscriptionEnd: '2026-12-10', listing: '2026-12-18' };
  const set = { finalPrice: 10000, amountKrw: 20_000_000_000 };
  it('writes the market cap over the offer amount in both', () => {
    for (const [t, d] of [[/^청약/, sub], [/^상장 예정/, due]] as const) { expect(go(set, t, d)).toBe('약 1,200억공모금액 200억'); expect(screen.getByTestId('list-head').textContent).toContain('시가총액공모가 기준'); expect(screen.getByTestId('cap-narrow').textContent).toBe('시총 약 1,200억'); }
  });
  it('before the price is set the market cap is 미정 and the amount is the planned one', () => { expect(go({ shares: 2_000_000, priceBandLow: 9000, priceBandHigh: 11000 }, /^청약/, sub)).toBe('미정공모금액 180~220억'); });
});

describe('제목 칸과 값 칸의 순서', () => {
  const D = { registrationFiled: '2026-10-01' }, day = '2026-12-14';
  it.each([
    ['수요예측', { demandForecastStart: day, demandForecastEnd: '2026-12-16', subscriptionStart: '2026-12-21', subscriptionEnd: '2026-12-22', listing: '2026-12-30' }],
    ['청약', { subscriptionStart: day, subscriptionEnd: '2026-12-15', listing: '2026-12-30' }],
    ['상장 예정', { subscriptionStart: '2026-12-09', subscriptionEnd: '2026-12-10', listing: '2026-12-30' }],
    ['신고서 제출', { demandForecastStart: '2026-12-21', demandForecastEnd: '2026-12-22' }],
    ['상장', { listing: '2026-12-10' }],
  ])('%s: every value sits under its own heading', (tab, dates) => {
    render(<Dashboard records={[rec({ id: 'od', name: '순서사', dates: { ...D, ...dates } } as never)]} meta={okMeta} today={day} floats={{ od: { pct: 0.25, n: 100 } as never }} />);
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${tab}\\s*\\d`) }));
    const heads = [...screen.getByTestId('list-head').children].map(e => e.textContent!), cells = [...(listRow('순서사').querySelector('a') ?? listRow('순서사')).children].filter(e => !['m-key', 'step-bar'].includes(e.getAttribute('data-testid')!));
    expect(cells).toHaveLength(heads.length);
    for (const [h, id] of [['상장예정일', 'when-listing'], ['첫날유통물량', 'float'], ['청약일', 'when-sub'], ['수요예측일', 'when-forecast'], ['확정공모가', 'final-price']] as const) { const i = heads.indexOf(h); if (i >= 0) expect(cells[i].getAttribute('data-testid'), h).toBe(id); }
  });
});

describe('심사 탭의 주요 제품과 자기자본', () => {
  const T = '2026-12-14', filed = { preReviewFiled: '2026-12-01' };
  const row = (x: object, tab = /^예비심사 중/) => { cleanup(); render(<Dashboard records={[rec({ id: 'pd', name: '제품사', dates: filed, ...x } as never)]} meta={okMeta} today={T} />); fireEvent.click(screen.getByRole('tab', { name: tab })); return within(listRow('제품사') as HTMLElement); };
  it('writes the products as filed, or 미확인, and the equity under the net income', () => {
    const r = row({ profile: { mainProducts: '밀리미터파 레이더 센서' }, financials: { revenue: 14432, netIncome: -3951, equity: 15108 } });
    expect(r.getByTestId('products').textContent).toBe('밀리미터파 레이더 센서'); expect(r.getByTestId('fin').textContent).toContain('순이익 -40억자기자본 151억');
    expect(row({}).getByTestId('products').textContent).toBe('미확인');
  });
  it('a SPAC reads like every other row there: its business, not an amount', () => {
    const r = row({ listingType: 'spac', profile: { mainProducts: '기업인수합병', listingShares: 11_010_000, offerShares: 10_000_000 } });
    expect(r.getByTestId('products').textContent).toBe('기업 인수합병'); expect(r.queryByTestId('offer-plan')).toBeNull(); expect(r.getByTestId('fin').textContent).not.toContain('자기자본');
  });
  it('from the filing on the plan is there as before', () => { const r = row({ dates: { ...filed, registrationFiled: '2026-12-10' }, financials: { equity: 15108 } }, /^신고서 제출/); expect(r.queryByTestId('products')).toBeNull(); expect(r.getByTestId('offer-plan')).toBeTruthy(); expect(r.getByTestId('fin').textContent).not.toContain('자기자본'); });
});

describe('휴대폰 공모 진행: 공모가와 시총', () => {
  const lines = (x: object, dates: object, tab = /^공모 진행/) => { cleanup(); render(<Dashboard records={[rec({ id: 'mp', name: '진행사', reviewOutcome: 'approved', profile: { listingShares: 12_000_000 }, dates: { registrationFiled: '2026-10-01', ...dates }, ...x } as never)]} meta={okMeta} today="2026-12-14" floats={{ mp: { pct: 0.25, n: 100 } as never }} />); fireEvent.click(screen.getByRole('tab', { name: tab })); return [...screen.getByTestId('m-key').children].map(e => e.textContent); };
  const ahead = { demandForecastStart: '2027-01-11', demandForecastEnd: '2027-01-15', subscriptionStart: '2027-01-21', subscriptionEnd: '2027-01-22' };
  it('before the price is set: the band and the expected market cap, in place of the first-day float', () => {
    expect(lines({ offer: { underwriters: [], priceBandLow: 5000, priceBandHigh: 6000 } }, ahead)).toEqual(['희망공모가 5,000~6,000원', '예상 시총 600~720억']);
    expect(lines({ offer: { underwriters: [] } }, ahead).at(-1)).toBe('공모가 미정'); expect(screen.queryByTestId('m-float')).toBeNull();
  });
  it('once set: the price with its place in the band, then the market cap, written once', () => {
    const x = lines({ offer: { underwriters: [], finalPrice: 10000, priceBandLow: 9000, priceBandHigh: 11000 } }, { subscriptionStart: '2026-12-09', subscriptionEnd: '2026-12-10', listing: '2026-12-18' });
    expect(x.filter(t => /시총|공모가/.test(t!))).toEqual(['공모가 10,000원 (밴드 내)', '시총 약 1,200억']);
  });
  it('leaves out the institutional competition (user request)', () => {
    const go = (finalPrice: number) => lines({ offer: { underwriters: [], finalPrice, priceBandLow: 9700, priceBandHigh: 12200 }, results: { institutionalCompetition: 65.5, retailCompetition: 123.9 } }, { subscriptionStart: '2026-12-09', subscriptionEnd: '2026-12-10', listing: '2026-12-18' });
    expect(go(8000)).toEqual(['상장 26.12.18', '공모가 8,000원 (하단 미만)', '시총 약 960억']);
  });
  it('a SPAC merger has no offer price; the listed tab keeps its float line', () => {
    expect(lines({ listingType: 'spac_merger', offer: { underwriters: [] } }, {}).join()).not.toMatch(/공모가|시총/);
    expect(lines({ offer: { underwriters: [], finalPrice: 10000 } }, { listing: '2026-12-10' }, /^상장\s*\d/).at(-1)).toBe('첫날 유통 25.0%');
  });
});

describe('휴대폰 목록의 기관 신청가격 막대', () => {
  const bids = { above: 3, top: 31, within: 0, bottom: 53, below: 344 }, band = { priceBandLow: 9000, priceBandHigh: 11000 };
  const show = (offer: object, dates: object, tab: RegExp, x: object = {}) => { cleanup(); render(<Dashboard records={[rec({ id: 'bg', name: '막대사', reviewOutcome: 'approved', profile: { listingShares: 12_000_000 }, dates: { registrationFiled: '2026-10-01', ...dates }, offer: { underwriters: [], ...offer }, results: { bids }, prices: { latest: 16000 }, ...x } as never)]} meta={okMeta} today="2026-12-14" floats={{ bg: { pct: 0.268, n: 100 } as never }} />); fireEvent.click(screen.getByRole('tab', { name: tab })); return within(screen.getByTestId('company-row')); };
  const sub = { subscriptionStart: '2026-12-09', subscriptionEnd: '2026-12-10', listing: '2026-12-18' };
  it('is the last thing in the row on 공모 진행 and 상장, named, with the fullest price range', () => {
    for (const [d, tab] of [[sub, /^공모 진행/], [{ listing: '2026-12-10' }, /^상장\s*\d/]] as const) {
      const q = show({ ...band, finalPrice: 8000 }, d, tab), b = q.getByTestId('bid-phone');
      expect(b.textContent).toBe('기관 신청가격하단 미만 80%'); expect(b.parentElement!.lastElementChild).toBe(b);
      expect([...b.querySelectorAll('[data-seg]')].map(e => e.getAttribute('data-seg'))).toEqual(['상단 초과', '상단', '하단', '하단 미만']);
      expect(q.queryByTestId('band-gauge')).toBeNull();   // 블록은 막대와 겹쳐 보여 뺌 (사용자 요청)
    }
  });
  it('상장: the date is under the name, and the numbers are named', () => {
    const q = show({ ...band, finalPrice: 8000 }, { listing: '2026-12-10' }, /^상장\s*\d/);
    expect(q.getByTestId('listed-phone').textContent).toBe('상장 26.12.10');
    expect([...q.getByTestId('m-key').children].map(e => e.textContent)).toEqual(['공모가 대비 +100.0%', '공모가 8,000원 (하단 미만)', '시총 960억, 첫날 유통 26.8%']);
  });
  it('is left out without bids, for SPACs, and on the review tabs', () => {
    expect(show({ ...band, finalPrice: 8000 }, { listing: '2026-12-10' }, /^상장\s*\d/, { results: {} }).queryByTestId('bid-phone')).toBeNull();
    expect(show({ finalPrice: 2000 }, { listing: '2026-12-10' }, /^상장\s*\d/, { listingType: 'spac' }).queryByTestId('bid-phone')).toBeNull();
    expect(show({ ...band, finalPrice: 9000 }, { preReviewFiled: '2026-08-01', reviewResult: '2026-12-01', registrationFiled: undefined }, /^심사 결과/).queryByTestId('bid-phone')).toBeNull();
  });
  it('only shows on phones; wider screens have their own column', () => {
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/\.bidPhone, \.stepBar, \.nm \.listedPhone \{ display: none; \}/); expect(css).toMatch(/\.list \.bidPhone \{ display: grid; grid-column: 1 \/ -1/);  expect(css).toMatch(/\.list \.row \{ grid-auto-flow: row; \}/);   // 세로로 채우면 막대가 왼쪽 칸에 끼어든다
  });
});

describe('휴대폰 심사 결과와 공모 대기', () => {
  const lines = (tab: RegExp, x: object = {}) => { cleanup(); render(<Dashboard records={[rec({ id: 'sm', name: '승인사', reviewOutcome: 'approved', preReview: { result: '심사 승인' }, dates: { preReviewFiled: '2026-05-21', reviewResult: '2026-11-17' }, financials: { revenue: 14432 }, ...x } as never)]} meta={okMeta} today="2026-12-14" />); fireEvent.click(screen.getByRole('tab', { name: tab })); const k = screen.getByTestId('m-key'); return [k.dataset.tone, ...[...k.children].map(e => e.textContent)]; };
  it('read the same: approval first and large, then the filing day; the expiry is at the end of the bar', () => {
    expect(lines(/^심사 결과/)).toEqual(['green', '승인 26.11.17', '청구 26.5.21']);
    expect(lines(/^공모 대기/)).toEqual(lines(/^심사 결과/));
  });
});

describe('휴대폰 심사와 공모 진행 막대', () => {
  const show = (tab: RegExp, dates: object, x: object = {}, usual?: Record<string, number>) => { cleanup(); render(<Dashboard records={[rec({ id: 'pb', name: '막대사', listingType: 'general', market: 'KOSDAQ', dates, ...x } as never)]} meta={okMeta} today="2026-12-14" usualReview={usual} />); fireEvent.click(screen.getByRole('tab', { name: tab })); return within(screen.getByTestId('company-row')); };
  const width = (e: HTMLElement) => e.querySelector('i')?.style.width;
  it('예비심사 중: days so far against the usual length, marked when it runs over', () => {
    const u = { 'general KOSDAQ': 100 };
    let b = show(/^예비심사 중/, { preReviewFiled: '2026-11-14' }, {}, u).getByTestId('review-bar'); expect(b.textContent).toBe('심사 31일째보통 100일'); expect(width(b)).toBe('31%'); expect(b.querySelector('i')!.dataset.tone).toBe('gray');
    b = show(/^예비심사 중/, { preReviewFiled: '2026-07-13' }, {}, u).getByTestId('review-bar'); expect(b.textContent).toBe('심사 155일째보통 100일'); expect(width(b)).toBe('100%'); expect(b.querySelector('i')!.dataset.tone).toBe('over');
    expect(screen.getByTestId('usual-note').textContent).toContain('최근 1년');
    b = show(/^예비심사 중/, { preReviewFiled: '2026-11-14' }).getByTestId('review-bar'); expect(b.textContent).toBe('심사 31일째'); expect(b.querySelector('i')).toBeNull(); expect(screen.queryByTestId('usual-note')).toBeNull();
  });
  it('승인 효력: how much of it has run', () => {
    const b = show(/^공모 대기/, { preReviewFiled: '2026-05-01', reviewResult: '2026-09-14' }, { reviewOutcome: 'approved', preReview: { result: '심사 승인' } }).getByTestId('approval-bar');
    expect(b.textContent).toBe('승인 효력만료 27.3.14, D-89'); expect(width(b)).toBe('51%');
  });
  it('공모 진행: the steps with dates until the subscription ends, then the bid bar takes over', () => {
    const d = { registrationFiled: '2026-10-19', demandForecastStart: '2027-01-11', demandForecastEnd: '2027-01-15', subscriptionStart: '2027-01-21', subscriptionEnd: '2027-01-22', listing: '2027-02-03' };
    expect([...show(/^공모 진행/, d).getByTestId('step-bar').children].map(e => [e.textContent, (e as HTMLElement).dataset.state])).toEqual([['수요예측27.1.11~15', 'next'], ['청약27.1.21~22', 'ahead'], ['상장27.2.3', 'ahead']]);
    expect(show(/^공모 진행/, { ...d, subscriptionStart: '2026-12-07', subscriptionEnd: '2026-12-08' }).queryByTestId('step-bar')).toBeNull();
  });
  it('a SPAC has no sales line', () => { expect(show(/^예비심사 중/, { preReviewFiled: '2026-11-14' }, { listingType: 'spac' }).getByTestId('m-key').textContent).toBe('청구 26.11.14'); });
});

describe('회사 줄의 마우스 바탕색', () => {
  it('only where there is a mouse, so a tap leaves no grey row on phones', () => {
    expect(readFileSync('src/components/dashboard.module.css', 'utf-8')).toMatch(/@media \(hover: hover\) and \(min-width: 961px\) \{ \.row/);
  });
});

describe('휴대폰: 시장과 주관사는 한 덩어리, 자리가 모자라면 트랙만 아랫줄로', () => {
  it('keeps the market tag and up to two brokers together, apart from the track', () => {
    render(<Dashboard records={[rec({ id: 'a', name: '두곳', track: 'bizmodel', offer: { underwriters: ['신한투자증권', '대신증권'] }, dates: { registrationFiled: '2026-12-01', preReviewFiled: '2026-05-01', subscriptionStart: '2027-01-18' } } as never)]} meta={okMeta} today="2026-12-25" />);
    fireEvent.click(screen.getByRole('tab', { name: /^공모 진행/ }));
    const w = within(listRow('두곳') as HTMLElement).getByTestId('who'); expect(w.textContent).toBe('코스닥 신한, 대신'); expect(w.hasAttribute('data-many')).toBe(false);
    expect(w.nextElementSibling!.getAttribute('data-testid')).toBe('track-inline');
    const css = readFileSync('src/components/dashboard.module.css', 'utf-8');
    expect(css).toMatch(/\.list \.nm > \.whoLine \{ display: flex; flex-wrap: wrap;/); expect(css).toMatch(/\.who:not\(\[data-many\]\) \{ white-space: nowrap; \}/);
  });
});

describe('맨 위 두 줄의 숫자', () => {
  it('누를 수 있는 숫자에는 커서 꼬리표(목록 보기)가 붙고, 0곳은 빈 목록이라 누르지 못한다', () => {
    render(<Dashboard records={[rec({ id: 'c1', name: '청구곳', dates: { preReviewFiled: '2026-12-29' } } as never), rec({ id: 'n1', name: '다음곳', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-08-01', registrationFiled: '2026-11-01', demandForecastStart: '2027-01-05' } } as never)]} meta={okMeta} today="2026-12-30" />);
    for (const [id, names] of [['hero-week', ['신규 청구 1']], ['hero-next', ['수요예측 1']]] as const) {
      const bs = within(screen.getByTestId(id)).getAllByRole('button'); expect(bs.map(b => b.textContent)).toEqual(names); for (const b of bs) expect(b.getAttribute('data-cursor')).toBe('목록 보기');
    }
    expect(screen.getByTestId('hero-week').textContent).toBe('이번 주 신규 청구 1 승인 0 미승인·철회 0');
  });
});

describe('일요일의 메인', () => {
  const row = (id: string, dates: object) => rec({ id, name: id, reviewOutcome: 'approved', dates: { registrationFiled: '2026-11-01', ...dates } } as never);
  const go = (rs: ReturnType<typeof row>[]) => { render(<Dashboard records={rs} meta={okMeta} today="2026-12-27" />); return screen.queryByTestId('week')!; };
  it('일정 칸은 다가오는 월~금을 이번 주로 부르고, 끝난 주의 심사 소식은 지난주로 부른다', () => {
    const el = go([row('가나', { listing: '2026-12-29' })]); expect(el.textContent).toContain('이번 주'); expect(screen.getByTestId('hero-week').textContent).toBe('지난주 상장 0 청구 0 승인 0 미승인·철회 0'); expect(within(el).getByText('가나')).toBeTruthy(); expect(el.textContent).toContain('12.28월');
    fireEvent.click(screen.getByRole('button', { name: '1곳 상장' })); expect(screen.getByTestId('focus-chip').textContent).toContain('이번 주 상장');
  });
  it('지난주 상장 개수를 맨 앞에 두고, 누르면 그 회사들만 보인다 (사용자 결정, 2026-12-27)', () => {
    go([row('마바', { listing: '2026-12-21' }), row('사아', { listing: '2026-12-24' }), row('자차', { listing: '2026-12-18' })]);
    fireEvent.click(screen.getByRole('button', { name: '상장 2' })); expect(screen.getByTestId('focus-chip').textContent).toContain('지난주 상장');
    const list = screen.getByTestId('company-list').textContent!; expect(list).toContain('마바'); expect(list).toContain('사아'); expect(list).not.toContain('자차');
  });
  it('이번 주가 비면 다음 주가 먼저 열리고, 두 주가 다 비면 상자가 없다 (사용자 결정, 2026-12-29)', () => {
    for (const day of ['2026-12-27', '2026-12-28']) {
      cleanup(); render(<Dashboard records={[row('다라', { demandForecastStart: '2027-01-04' })]} meta={okMeta} today={day} />);
      const el = screen.getByTestId('week'); expect(within(el).getByRole('heading').textContent).toBe('다음 주 공모주 일정'); expect(within(el).getByText('다라')).toBeTruthy(); expect(el.textContent).toContain('1.4월');
      expect(document.querySelector('h1')!.textContent).toContain('이번 주 공모 일정은 없고'); expect(screen.getByTestId('hero-next').textContent).toBe('다음 주 수요예측 1 청약 0 상장 예정 0');
      fireEvent.click(within(el).getByRole('button', { name: '이번 주 보기' })); expect(el.textContent).toContain('이번 주 공모 일정 없음'); expect(el.textContent).not.toContain('다라');
    }
    cleanup(); render(<Dashboard records={[row('라마', { demandForecastStart: '2027-02-04' })]} meta={okMeta} today="2026-12-28" />); expect(screen.queryByTestId('week')).toBeNull();
  });
  it('누르면 새 내용이 위아래로 한 번에 펴진다: 접혔다 펴지면 정신없다. 돌아올 때는 반대쪽에서 편다 (사용자 결정, 2026-12-30)', () => {
    const P = HTMLElement.prototype as unknown as { animate?: unknown }, old = P.animate, w = window.innerWidth; let runs: { keys: { transform?: string }[]; ms: number; a: { onfinish: null | (() => void); cancel: () => void } }[] = [];
    P.animate = function (this: HTMLElement, keys: { transform?: string }[], o: { duration: number }) { const a = { onfinish: null, cancel() {} }; if (this.dataset.card === 'front') runs.push({ keys, ms: o.duration, a }); return a; };
    try {
      for (const [width, want] of [[1280, 450], [390, 700]]) {
        cleanup(); runs = []; window.innerWidth = width; render(<Dashboard records={[row('이번', { listing: '2026-12-30' }), row('다음', { listing: '2027-01-05' })]} meta={okMeta} today="2026-12-28" />);
        const el = screen.getByTestId('week'), turn = () => runs.filter(r => r.keys[0].transform); expect(el.querySelectorAll('[data-card]')).toHaveLength(1); expect(runs).toEqual([]);
        const go = (n: string) => fireEvent.click(within(el).getByRole('button', { name: n }));
        go('다음 주 보기'); expect(turn()).toHaveLength(1); expect(turn()[0].ms).toBe(want); expect(turn()[0].keys[0].transform).toContain(`perspective(${width > 960 ? width * 3 : 12000}px)`);   // 휴대폰 카드는 길고 화면에 꽉 차, 원근이 세면 옆으로 넘친다
        expect(within(el).getByText('다음')).toBeTruthy(); expect(turn()[0].keys[0].transform).toContain('rotateX(-90deg)'); expect(turn()[0].keys.at(-1)!.transform).toContain('rotateX(0deg)'); expect((turn()[0].keys as { overflow?: string }[]).every(k => k.overflow === 'hidden')).toBe(true);
        go('이번 주 보기'); expect(turn()).toHaveLength(1); expect(within(el).getByText('다음')).toBeTruthy();   // 펴지는 중에 또 눌러도 한 번만
        act(() => turn()[0].a.onfinish!()); expect(turn()).toHaveLength(1); go('이번 주 보기'); expect(turn()).toHaveLength(2); expect(turn()[1].keys[0].transform).toContain('rotateX(90deg)');
      }
    } finally { P.animate = old; window.innerWidth = w; }
  });
  it('이번 주 일정이 있으면 이번 주가 먼저고, 다음 주를 누르면 바뀐다', () => {
    render(<Dashboard records={[row('이번', { listing: '2026-12-30' }), row('다음', { listing: '2027-01-05' })]} meta={okMeta} today="2026-12-28" />);
    const el = screen.getByTestId('week'); expect(within(el).getByText('이번')).toBeTruthy(); expect(within(el).queryByText('다음')).toBeNull(); expect(el.querySelector('[data-today]')).toBeTruthy();
    fireEvent.click(within(el).getByRole('button', { name: '다음 주 보기' })); expect(within(el).getByText('다음')).toBeTruthy(); expect(within(el).queryByText('이번')).toBeNull(); expect(el.querySelector('[data-today]')).toBeNull();
  });
  it('다음 주까지 비면 그 줄에 다음 일정의 날짜와 회사를 적어, 언제인지는 잃지 않는다', () => {
    render(<Dashboard records={[row('마바', { demandForecastStart: '2027-01-20' })]} meta={okMeta} today="2026-12-27" />);
    const el = screen.getByTestId('hero-next'); expect(el.textContent).toBe('다음 일정 27.1.20 마바 수요예측'); expect(within(el).getByRole('link').getAttribute('href')).toContain('/company/마바');
  });
  it('다음 주 수요예측을 누른 목록은 공모 진행 틀로 보인다: 상장 뒤에나 있는 수익률 자리(—)가 나오지 않는다', () => {
    render(<Dashboard records={[row('상장곳', { listing: '2026-12-01' }), { ...row('사아', { demandForecastStart: '2027-01-04', demandForecastEnd: '2027-01-08', subscriptionStart: '2027-01-13', subscriptionEnd: '2027-01-14' }), offer: { underwriters: ['가증권'], priceBandLow: 21000, priceBandHigh: 26000 } } as never]} meta={okMeta} today="2026-12-27" />);
    fireEvent.click(screen.getByRole('button', { name: '수요예측 1' })); expect(screen.getByTestId('focus-chip').textContent).toContain('다음 주 수요예측');
    expect(screen.getByTestId('m-key').textContent).toContain('21,000~26,000원'); expect(screen.queryByTestId('price-basis')).toBeNull();
  });
});

describe('합병을 마치고 상장을 기다리는 스팩합병 회사', () => {
  it('상장 예정 탭에서 상장일이 정해진 곳 다음에 오고, 단계 칸에 합병일을 적는다', () => {
    const m = (id: string, x: object) => rec({ id, name: id, listingType: 'spac_merger', reviewOutcome: 'approved', dates: { registrationFiled: '2026-09-29', ...x }, merger: { merged: '2026-12-10' } } as never);
    render(<Dashboard records={[m('미정사', {}), m('확정사', { listing: '2026-12-30' })]} meta={okMeta} today="2026-12-14" />);
    fireEvent.click(screen.getByRole('tab', { name: /^상장 예정/ })); const rows = screen.getAllByTestId('company-row'); expect(rows.map(r => r.querySelector('b[title]')!.getAttribute('title'))).toEqual(['확정사', '미정사']);
    expect(rows[1].querySelector('[data-testid=stage]')!.textContent).toBe('상장 예정합병 12.10');
  });
});

describe('스팩합병 회사 줄: 있는 값은 채우고 원래 없는 칸은 공모 없음', () => {
  const co = (x: object = {}) => rec({ id: 'mg', name: '합병사', listingType: 'spac_merger', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-06-19', registrationFiled: '2026-10-06' }, financials: { revenue: 29336, netIncome: 1993, equity: 11585 }, merger: { merged: '2026-12-10', coPrice: 7696, value: 93_141_694_256 }, ...x } as never);
  const row = (tab: RegExp, x?: object) => { render(<Dashboard records={[co(x)]} meta={okMeta} today="2026-12-14" />); fireEvent.click(screen.getByRole('tab', { name: tab })); return screen.getByTestId('company-row'); };
  const cell = (r: HTMLElement, id: string) => r.querySelector(`[data-testid=${id}]`)!.textContent;
  it('상장 예정: 회사 가치, 합병가액, 매출이 나오고 줄표만 있는 칸이 없다', () => {
    const r = row(/^상장 예정/); expect(cell(r, 'amount')).toBe('931억회사 가치'); expect(cell(r, 'final-price')).toBe('7,696원합병가액'); expect(cell(r, 'fin')).toContain('293억');
    expect([...r.querySelectorAll('b')].filter(b => /^[—–-]$/.test(b.textContent!.trim()))).toEqual([]); expect(r.textContent).toContain('공모 없음');
  });
  it('신고서 제출: 공모 예정 칸에 회사 가치를 덧붙인다', () => {
    expect(cell(row(/^신고서 제출/, { merger: { merged: '2027-01-20', value: 93_141_694_256 } }), 'offer-plan')).toBe('공모 없음회사 가치 931억');
  });
  it('실적을 모르면 줄표 대신 미확인', () => { expect(cell(row(/^상장 예정/, { financials: {} }), 'fin')).toContain('미확인'); });
});

describe('위쪽 문장에서 누른 목록은 그 단계 탭과 같은 양식', () => {
  it.each([['수요예측', 'filed', { demandForecastStart: '2027-01-05', demandForecastEnd: '2027-01-06' }], ['청약', 'demand_forecast', { demandForecastStart: '2026-12-21', subscriptionStart: '2027-01-05', subscriptionEnd: '2027-01-06' }]])('다음 주 %s', (k, tab, dates) => {
    const r = { ...rec({ name: '가나다' }), dates: { preReviewFiled: '2026-08-01', reviewResult: '2026-10-01', registrationFiled: '2026-12-01', ...dates } } as Parameters<typeof Dashboard>[0]['records'][number];
    const go = (f: () => void) => { render(<Dashboard records={[r]} meta={okMeta} today="2026-12-28" />); f(); const h = screen.getByTestId('list-head').textContent; cleanup(); window.history.replaceState(null, '', '/'); return h; };
    const picked = go(() => fireEvent.click(screen.getByRole('button', { name: `${k} 1` }))), own = go(() => fireEvent.click(screen.getAllByRole('tab').find(t => t.textContent!.startsWith(tab === 'filed' ? '신고서 제출' : '수요예측'))!));
    expect(own).toContain('희망공모가'); expect(own).toContain('청약일'); expect(picked).toBe(own);
  });
});

describe('위쪽 문장의 나머지 항목도 맞는 탭의 양식으로 연다', () => {
  type R = Parameters<typeof Dashboard>[0]['records'][number];
  const base = { preReviewFiled: '2026-08-01', reviewResult: '2026-10-01', registrationFiled: '2026-11-01', demandForecastStart: '2026-12-01', subscriptionStart: '2026-12-08', subscriptionEnd: '2026-12-09' };
  const r = (dates: object, o: object = {}) => ({ ...rec({ name: '가나다' }), dates, ...o }) as unknown as R;
  const open = (rs: R[], btn: RegExp | null, tab: string) => {
    render(<Dashboard records={rs} meta={okMeta} today="2026-12-28" />);
    fireEvent.click(screen.getAllByRole('tab').find(t => t.textContent!.startsWith(btn ? '예비심사 중' : tab))!);   // 다른 탭을 보던 중이어도 맞는 탭으로 간다
    if (btn) fireEvent.click(screen.getAllByRole('button', { name: btn })[0]);
    const h = screen.getByTestId('list-head').textContent!, n = screen.getAllByTestId('company-row').length; cleanup(); window.history.replaceState(null, '', '/'); return [h, n];
  };
  it.each<[string, RegExp, string, R]>([
    ['신규 청구', /^신규 청구 1$/, '예비심사 중', r({ preReviewFiled: '2026-12-28' }, { reviewOutcome: undefined })],
    ['승인', /^승인 1$/, '심사 결과', r({ preReviewFiled: '2026-08-01', reviewResult: '2026-12-28' }, { reviewOutcome: 'approved' })],
    ['미승인·철회', /^미승인·철회 1$/, '심사 결과', r({ preReviewFiled: '2026-08-01', reviewResult: '2026-12-28' }, { reviewOutcome: 'withdrawn' })],
    ['다음 주 상장 예정', /^상장 예정 1$/, '상장 예정', r({ ...base, listing: '2027-01-05' })],
    ['이번 주 수요예측', /1곳 수요예측/, '수요예측', r({ ...base, demandForecastStart: '2026-12-28', demandForecastEnd: '2026-12-29', subscriptionStart: '2027-01-12', subscriptionEnd: '2027-01-13' })],
    ['이번 주 청약', /1곳 청약/, '청약', r({ ...base, subscriptionStart: '2026-12-28', subscriptionEnd: '2026-12-29' })],
    ['오늘 상장', /1곳 상장/, '상장', r({ ...base, listing: '2026-12-28' })],
    ['이번 주 상장, 아직 전', /1곳 상장/, '상장 예정', r({ ...base, listing: '2026-12-30' })],
  ])('%s', (_, btn, tab, x) => { const [head, n] = open([x], btn, tab); expect(n).toBe(1); expect(head).toBe(open([x], null, tab === '상장' ? '상장 1' : tab)[0]); });
});

describe('회사가 없는 탭의 표 머리', () => {
  it('칸 이름은 그대로 두고, 값이 없을 때만 같은 간격으로 놓는다', () => {
    render(<Dashboard records={[{ ...rec({ name: '가나다' }), dates: { preReviewFiled: '2026-12-01' }, reviewOutcome: undefined } as never]} meta={okMeta} today="2026-12-28" />);
    const tab = (x: string) => fireEvent.click(screen.getAllByRole('tab').find(t => t.textContent!.startsWith(x))!), head = () => screen.getByTestId('list-head');
    tab('청약'); expect(head().hasAttribute('data-empty')).toBe(true); expect(head().textContent).toContain('상장예정일');
    tab('예비심사 중'); expect(head().hasAttribute('data-empty')).toBe(false);
    expect(readFileSync('src/components/dashboard.module.css', 'utf-8')).toMatch(/\.listhead\[data-empty\] \{ display: flex; justify-content: space-between;/);
  });
});

describe('메인의 분기 성적에서 연 목록 (사용자 요청, 2026-12-29)', () => {
  const co = rec({ id: 'fd', name: '첫날사', listingType: 'general', dates: { listing: '2026-11-03' }, offer: { priceBandLow: 8000, priceBandHigh: 10000, finalPrice: 10000 }, prices: { firstDayClose: 16770, latest: 3390, latestDate: '2026-12-28' }, results: { institutionalCompetition: 1108.9, retailCompetition: 1899.3 } });
  const show = () => render(<Dashboard records={[co]} meta={{ updatedAt: '2026-12-28T09:00:00Z', sources: {} } as never} today="2026-12-28" />);
  it.each(['hp-band', 'hp-first', 'hp-inst'])('%s: 휴대폰 줄에 첫날과 현재 수익률, 공모가, 기관과 일반 경쟁률. 시총과 첫날 유통은 뺀다', id => {
    show(); const all = screen.getAllByTestId(id); fireEvent.click(all[all.length - 1]);
    const k = screen.getByTestId('m-key'); expect(k.textContent).toBe('첫날 +67.7% 현재 -66.1%공모가 10,000원 (상단)기관 1,108.9:1, 일반 1,899.3:1');
    expect(screen.getByTestId('price-basis').textContent).toBe('공모가 대비 수익률, 현재는 26.12.28 종가 기준');
  });
  it('상장 탭의 목록은 그대로다', () => {
    show(); fireEvent.click(screen.getAllByRole('tab', { name: /^상장/ }).at(-1)!); expect(screen.getByTestId('m-key').textContent).toContain('공모가 대비'); expect(screen.getByTestId('m-key').textContent).toContain('첫날 유통');
  });
});

describe('월별 예비심사 막대를 누르면 (사용자 요청, 2026-12-29)', () => {
  const row = (name: string, dates: Record<string, string>, x: Record<string, unknown> = {}) => rec({ id: name, name, dates, ...x });
  const rows = [row('갑', { preReviewFiled: '2026-10-05', reviewResult: '2026-12-10' }, { reviewOutcome: 'approved' }), row('을', { preReviewFiled: '2026-10-20' }), row('병', { preReviewFiled: '2026-11-03' })];
  const names = () => within(screen.getByTestId('company-list')).getAllByTestId('company-row').map(r => r.querySelector('b')!.textContent);
  it('그 달에 청구한 회사, 승인된 회사가 위 목록에 나온다', () => {
    render(<Dashboard records={rows} meta={okMeta} today="2026-12-28" />);
    fireEvent.click(screen.getByRole('button', { name: '10월 청구 2곳' }));
    expect(screen.getByTestId('focus-chip').textContent).toContain('26년 10월 청구 2곳'); expect(names()).toEqual(['갑', '을']);
    expect(screen.queryByTestId('review-note')).toBeNull();   // '기다리는 회사 전체'라는 설명은 고른 목록에는 틀리다
    fireEvent.click(screen.getByRole('button', { name: '12월 승인 1곳' }));
    expect(screen.getByTestId('focus-chip').textContent).toContain('26년 12월 승인 1곳'); expect(names()).toEqual(['갑']);
  });
  it('한 달만 연 목록은 1일부터 (사용자 요청, 2026-12-29: 펼친 목록은 날짜 오름차순)', () => {
    render(<Dashboard records={[row('늦음', { preReviewFiled: '2026-10-25', reviewResult: '2026-12-20' }, { reviewOutcome: 'approved' }), row('이름', { preReviewFiled: '2026-10-02', reviewResult: '2026-12-24' }, { reviewOutcome: 'approved' })]} meta={okMeta} today="2026-12-28" />);
    fireEvent.click(screen.getByRole('button', { name: '10월 청구 2곳' })); expect(names()).toEqual(['이름', '늦음']);
    fireEvent.click(screen.getByRole('button', { name: '12월 승인 2곳' })); expect(names()).toEqual(['늦음', '이름']);
  });
  it('0곳인 막대는 누를 수 없고, 누를 수 있는 막대에는 커서 꼬리표가 있다', () => {
    render(<Dashboard records={rows} meta={okMeta} today="2026-12-28" />);
    const bs = within(screen.getByTestId('trend')).getAllByRole('button');
    expect(bs.map(b => b.getAttribute('aria-label'))).toEqual(['10월 청구 2곳', '11월 청구 1곳', '12월 승인 1곳']); expect(bs.every(b => b.dataset.cursor === '목록 보기')).toBe(true);
  });
  it('청구한 회사는 승인, 미승인과 철회, 대기로 나눠 보인다', () => {
    render(<Dashboard records={[...rows, row('정', { preReviewFiled: '2026-10-07', reviewResult: '2026-11-10' }, { reviewOutcome: 'withdrawn' })]} meta={okMeta} today="2026-12-28" />);
    fireEvent.click(screen.getByRole('button', { name: '10월 청구 3곳' }));
    expect(screen.getAllByTestId('outcome-divider').map(e => e.textContent)).toEqual(['승인 1곳', '미승인, 철회 1곳', '대기 1곳']); expect(names()).toEqual(['갑', '정', '을']);
  });
});

describe('심사 결과 탭도 승인과 미승인·철회를 나눠 보인다 (사용자 요청, 2026-12-29)', () => {
  const r = (name: string, day: string, reviewOutcome: 'approved' | 'rejected' | 'withdrawn') => rec({ id: name, name, dates: { preReviewFiled: '2026-08-01', reviewResult: day }, reviewOutcome });
  const open = (rs: ReturnType<typeof r>[]) => { render(<Dashboard records={rs} meta={okMeta} today="2026-12-28" />); fireEvent.click(screen.getByRole('tab', { name: /심사 결과/ })); };
  const names = () => within(screen.getByTestId('company-list')).getAllByTestId('company-row').map(x => x.querySelector('b')!.textContent);
  it('묶음마다 최근 결과부터', () => {
    open([r('가', '2026-12-01', 'approved'), r('나', '2026-12-20', 'withdrawn'), r('다', '2026-12-10', 'approved'), r('라', '2026-11-20', 'rejected')]);
    expect(names()).toEqual(['다', '가', '나', '라']); expect(screen.getAllByTestId('outcome-divider').map(e => e.textContent)).toEqual(['승인 2곳', '미승인, 철회 2곳']);
  });
  it('승인이 많아도 미승인·철회가 더 보기 뒤로 숨지 않는다', () => {
    open([...Array.from({ length: 13 }, (_, i) => r(`승${i}`, `2026-12-${String(i + 1).padStart(2, '0')}`, 'approved')), r('철', '2026-11-20', 'withdrawn')]);
    expect(names().length).toBe(11); expect(names()).toContain('철'); expect(screen.getByRole('button', { name: '더 보기 (3곳 남음)' })).toBeTruthy();
  });
  it('한 묶음뿐이면 구분 줄이 없다', () => { open([r('가', '2026-12-01', 'approved')]); expect(screen.queryByTestId('outcome-divider')).toBeNull(); });
});

it('위 문장이나 숫자를 눌러 연 목록은 날짜 오름차순, 탭의 목록은 최신순 (사용자 결정, 2026-12-29)', () => {
  const f = (name: string, preReviewFiled: string) => rec({ id: name, name, dates: { preReviewFiled } });
  render(<Dashboard records={[f('월', '2026-12-28'), f('수', '2026-12-30'), f('화', '2026-12-29')]} meta={okMeta} today="2026-12-30" />);
  const names = () => within(screen.getByTestId('company-list')).getAllByTestId('company-row').map(x => x.querySelector('b')!.textContent);
  fireEvent.click(screen.getByRole('button', { name: /^신규 청구 3$/ })); expect(names()).toEqual(['월', '화', '수']);
  fireEvent.click(screen.getByRole('button', { name: '전체 보기' })); fireEvent.click(screen.getByRole('tab', { name: /^예비심사 중/ })); expect(names()).toEqual(['수', '화', '월']);
});

describe('맨 위 이번 주·다음 주 숫자의 새 표시 (사용자 요청, 2026-12-30)', () => {
  it('새로 바뀐 숫자만 빨간 글씨와 점이고, 누르면 원래 색으로 돌아가 다음에 와도 그대로다', () => {
    localStorage.removeItem('hero-seen');
    const rs = [rec({ id: 'ap', name: '승인사', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-09-10', reviewResult: '2026-12-29' } } as never), rec({ id: 'df', name: '예측사', dates: { preReviewFiled: '2026-07-01', registrationFiled: '2026-12-10', demandForecastStart: '2027-01-05' } } as never)];
    const show = () => { cleanup(); render(<Dashboard records={rs} meta={okMeta} today="2026-12-30" />); }, marks = () => [...document.querySelectorAll('[data-fresh]')].map(e => e.textContent);
    show(); expect(marks()).toEqual(['승인 1']); expect(screen.getByTestId('hero-week').textContent).toBe('이번 주 신규 청구 0 승인 1 미승인·철회 0');
    show(); expect(marks()).toEqual(['승인 1']);   // 다시 열어도 확인 전이면 남는다
    fireEvent.click(within(screen.getByTestId('hero-week')).getByRole('button', { name: '승인 1' })); expect(marks()).toEqual([]); show(); expect(marks()).toEqual([]);
    localStorage.removeItem('hero-seen');
  });
  it('빨간 글씨와 오른쪽 위 점', () => { const css = readFileSync('src/components/dashboard.module.css', 'utf8'); expect(css).toMatch(/\.fresh \{[^}]*color: var\(--accent\)/); expect(css).toMatch(/\.fresh::after \{[^}]*position: absolute; top: [^;]+; right: -[^;]+;[^}]*border-radius: 50%/); });
});

describe('맨 위 숫자 두 줄', () => {
  it('이번 주와 다음 주가 같은 칸에 줄을 서고, 0은 흐리게 있는 숫자는 진하게 (누르는 것도 0이 아닐 때만)', () => {
    render(<Dashboard records={[rec({ id: 'w', name: '가', dates: { preReviewFiled: '2026-12-14' } })]} meta={okMeta} today="2026-12-15" />);
    const w = screen.getByTestId('hero-week'), n = screen.getByTestId('hero-next'); expect(w.parentElement).toBe(n.parentElement); expect(w.parentElement!.getAttribute('data-testid')).toBe('hero-nums');
    expect([...w.querySelectorAll('b[data-zero]')]).toHaveLength(2); expect(within(w).getAllByRole('button').map(b => b.textContent)).toEqual(['신규 청구 1']);
  });
});
