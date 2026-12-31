// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { reviewSheet } from '@/lib/page-sheets';
import { ListingsBoard } from '@/components/ListingsBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const L = (id: string, listing: string, extra: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, underwriters: ['유진투자증권(주)'] }, prices: { firstDayClose: 15000 }, ...extra });
const recs = [
  L('올해가', '2026-03-02', { results: { institutionalCompetition: 900 }, offer: { finalPrice: 10000, amountKrw: 500e8, underwriters: ['유진투자증권(주)'] } }),
  L('올해나', '2026-07-10', { market: 'KOSPI', prices: { firstDayClose: 30000 }, offer: { finalPrice: 10000, amountKrw: 100e8, underwriters: ['미래에셋증권'] } }),
  L('작년다', '2025-05-01'),
];
const T = '2026-12-15';
const names = () => screen.getAllByTestId('listing-row').map(r => within(r).getByRole('link').textContent);

describe('ListingsBoard', () => {
  it('defaults to this year, largest offering first (사용자 요청), with a headline and averages', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    expect(names()).toEqual(['올해가', '올해나']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2026년 상장 2곳');
    expect(screen.getByTestId('avg-firstDay').textContent).toContain('+125.0%');
  });
  it('year, market and broker filters', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2025' } });
    expect(names()).toEqual(['작년다']);
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2026' } });
    fireEvent.click(screen.getByRole('button', { name: '코스닥' }));
    expect(names()).toEqual(['올해나']);
    fireEvent.click(screen.getByRole('button', { name: '시장 전체' }));
    fireEvent.change(screen.getByLabelText('주관사'), { target: { value: '유진' } });
    expect(names()).toEqual(['올해가']);
  });
  it('shows a fixed set of columns with no column picker', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    expect(screen.queryByRole('group', { name: '항목 고르기' })).toBeNull();
    const table = screen.getByRole('table');
    for (const h of [/공모금액/, /기관경쟁률/, /첫날 수익률/, /주관사/]) expect(within(table).getByRole('columnheader', { name: h })).toBeTruthy();
    expect(within(table).queryByRole('columnheader', { name: /매출액/ })).toBeNull();
  });
  it('clicking a header sorts by that column', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /첫날 수익률/ }));
    expect(names()).toEqual(['올해나', '올해가']);
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /첫날 수익률/ }));
    expect(names()).toEqual(['올해가', '올해나']);
  });

  it('shows the band position mix of the shown listings as a stacked bar', () => {
    const B = (id: string, p: number) => L(id, '2026-04-01', { offer: { finalPrice: p, priceBandLow: 10000, priceBandHigh: 12000, underwriters: ['미래에셋증권'] } });
    render(<ListingsBoard records={[B('상1', 12000), B('상2', 12000), B('초과', 13000), B('하단미만', 9000)]} today={T} asOf={T} />);
    const box = screen.getByTestId('band-mix');
    expect(box.textContent).toContain('상단 이상 75%');   // 4곳 중 상단 2 + 상단 초과 1
    expect(box.textContent).toContain('하단 이하 25%');
    expect(box.querySelector('[data-seg="상단"]')).not.toBeNull();
    expect(within(box).getByTestId('stack-caption').textContent).toBe('상단 초과 1, 상단 2, 하단 미만 1');
  });

  it('band position cell shows a small gauge with the matching step lit', () => {
    const B = (id: string, p: number) => L(id, '2026-04-01', { offer: { finalPrice: p, priceBandLow: 10000, priceBandHigh: 12000, underwriters: ['미래에셋증권'] } });
    render(<ListingsBoard records={[B('상1', 12000)]} today={T} asOf={T} />);
    const g = screen.getByTestId('band-gauge');
    expect(g.getAttribute('data-pos')).toBe('top');
    expect(g.querySelectorAll('i')).toHaveLength(5);
    expect(g.textContent).toContain('상단');
  });
});

describe('monthly chart', () => {
  it('shows 12 month bars with counts, above the averages, following the filters', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    const chart = screen.getByTestId('monthly');
    expect(chart.compareDocumentPosition(screen.getByTestId('avg-firstDay')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(chart).getAllByTestId(/^m-\d+$/)).toHaveLength(12);
    expect(within(chart).getByTestId('m-3').textContent).toContain('1');
    expect(within(chart).getByTestId('m-3').getAttribute('title')).toBe('3월 1곳, 500억');
    expect(within(chart).getByTestId('m-7').getAttribute('title')).toBe('7월 1곳, 100억');
    for (const n of ['코스닥', '코넥스']) fireEvent.click(screen.getByRole('button', { name: n }));
    expect(within(screen.getByTestId('monthly')).getByTestId('m-3').getAttribute('title')).toBe('3월 0곳');
  });
});

describe('휴대폰 간소화', () => {
  it('cells carry their column key so phones can keep only the key columns, with a note', () => {
    render(<ListingsBoard records={[L('올해가', '2026-03-02')]} today={T} asOf={T} />);
    const row = screen.getAllByTestId('listing-row')[0];
    expect([...row.querySelectorAll('[data-col]')].map(td => td.getAttribute('data-col'))).toContain('current');
    expect(screen.getByTestId('pc-note')).toBeTruthy();
  });
});

describe('주소로 연도·유형 열기 (통계 연도별 상장에서 넘어옴)', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));
  it('opens on ?year=2025&type=general', async () => {
    window.history.replaceState(null, '', '/listings/?year=2025&type=general');
    const rs = [rec({ id: 'g25', name: '작년일반', dates: { listing: '2025-05-01' } }),
      rec({ id: 's25', name: '작년스팩', listingType: 'spac', dates: { listing: '2025-06-01' } }),
      rec({ id: 'g26', name: '올해일반', dates: { listing: '2026-05-01' } })];
    render(<ListingsBoard records={rs} today={T} asOf={T} />);
    expect((screen.getByLabelText('상장 연도') as HTMLSelectElement).value).toBe('2025');
    expect(await screen.findByText('작년일반')).toBeTruthy();
    expect(screen.queryByText('작년스팩')).toBeNull();
    expect(screen.queryByText('올해일반')).toBeNull();
  });
});

describe('미승인·철회 보기', () => {
  const rs = [
    rec({ id: 'g26', name: '올해상장', dates: { listing: '2026-05-01' } }),
    rec({ id: 'n1', name: '미승인사', reviewOutcome: 'rejected', dates: { preReviewFiled: '2026-03-01', reviewResult: '2026-08-30' } }),
    rec({ id: 'w1', name: '심사철회사', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2025-11-01', reviewResult: '2026-02-01' } }),
  ];
  afterEach(() => window.history.replaceState(null, '', '/'));
  it('switches to rejections and withdrawals with their own columns', () => {
    render(<ListingsBoard records={rs} today={T} asOf={T} />);
    fireEvent.click(screen.getByRole('button', { name: '미승인·철회' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2026년 미승인·철회 2곳');
    const rows = screen.getAllByTestId('review-row').map(tr => tr.textContent);
    expect(rows[0]).toContain('미승인사'); expect(rows[0]).toContain('미승인'); expect(rows[0]).toContain('182일');
    expect(rows[1]).toContain('심사 철회');
    expect(screen.queryByText('올해상장')).toBeNull();
    expect(screen.getByText('미승인사').closest('a')!.getAttribute('href')).toMatch(/\/company\/n1\/?$/);
  });
  it('opens on ?view=review', () => {
    window.history.replaceState(null, '', '/listings/?view=review&year=2026');
    render(<ListingsBoard records={rs} today={T} asOf={T} />);
    expect(screen.getAllByTestId('review-row')).toHaveLength(2);
  });
});

describe('월별 밴드 위치', () => {
  it('each month bar is split by band position and says the share at or above the top', () => {
    const B = (id: string, d: string, p: number) => rec({ id, name: id, dates: { listing: d }, offer: { underwriters: ['NH투자증권'], finalPrice: p, priceBandLow: 8_000, priceBandHigh: 10_000, amountKrw: 100e8 } });
    render(<ListingsBoard records={[B('a', '2026-05-01', 12_000), B('b', '2026-05-02', 10_000), B('c', '2026-05-03', 8_000), B('d', '2026-05-04', 7_000)]} today="2026-12-18" asOf="2026-12-18" />);
    const may = screen.getByTestId('m-5');
    const parts = [...may.querySelectorAll('[data-part]')].map(e => `${e.getAttribute('data-part')}:${e.getAttribute('data-n')}`);
    expect(parts).toEqual(['below:1', 'bottom:1', 'top:1', 'above:1']);
    expect(may.textContent).toContain('상단↑50%');
  });
});

describe('listings title on two clean lines', () => {
  it('keeps "공모금액 …억" together as the second part of the title', () => {
    render(<ListingsBoard records={recs} today={T} asOf={T} />);
    const part = screen.getByTestId('title-amount');
    expect(part.textContent).toMatch(/^공모금액 [\d,]+억$/);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^2026년 상장 2곳, ?공모금액/);
  });
});

describe('긴 회사명 (휴대폰에서 표가 넘치지 않게)', () => {
  it('marks names longer than 9 characters so phones can shrink and wrap only those', () => {
    const rs = [L('에스케이증권제14호기업인수목적', '2026-03-02', { offer: { finalPrice: 10000, amountKrw: 1e10, underwriters: ['A'] } }), L('다비오', '2026-03-03', { offer: { finalPrice: 10000, amountKrw: 2e10, underwriters: ['A'] } })];
    render(<ListingsBoard records={rs} today={T} asOf={T} />);
    expect(screen.getByRole('link', { name: '에스케이증권제14호기업인수목적' }).getAttribute('data-long')).toBe('');
    expect(screen.getByRole('link', { name: '다비오' }).hasAttribute('data-long')).toBe(false);
  });
});

describe('미승인·철회 표에는 희망공모가 칸이 없다', () => {
  it('has no 희망공모가 column', () => {
    const rs = [rec({ id: 'w1', name: '철회사', dates: { preReviewFiled: '2026-03-01', reviewResult: '2026-06-01' }, reviewOutcome: 'withdrawn', offer: { priceBandLow: 20000, priceBandHigh: 24000 } })];
    render(<ListingsBoard records={rs} today="2026-12-21" asOf="2026-12-21" />);
    fireEvent.click(screen.getByRole('button', { name: '미승인·철회' }));
    expect(screen.queryByRole('columnheader', { name: '희망공모가' })).toBeNull();
    expect(document.body.textContent).not.toContain('20,000원~24,000원');
  });
});

describe('주관사 고르기 순서', () => {
  it('lists underwriters in 가나다 order, not by deal count', () => {
    const rs = [
      rec({ id: 'x1', name: 'x1', dates: { listing: '2026-03-01' }, offer: { underwriters: ['한국투자증권'] } }),
      rec({ id: 'x2', name: 'x2', dates: { listing: '2026-03-02' }, offer: { underwriters: ['한국투자증권'] } }),
      rec({ id: 'x3', name: 'x3', dates: { listing: '2026-03-03' }, offer: { underwriters: ['대신증권'] } }),
      rec({ id: 'x4', name: 'x4', dates: { listing: '2026-03-04' }, offer: { underwriters: ['KB증권'] } }),
    ];
    render(<ListingsBoard records={rs} today={T} asOf={T} />);
    const opts = [...(screen.getByLabelText('주관사') as HTMLSelectElement).options].map(o => o.textContent);
    expect(opts).toEqual(['전체', '대신', '한투', 'KB']);   // 한글 가나다 다음 영문
  });
});

describe('유형 처음 값', () => {
  it('starts with every type on, and clearing the filters goes back to that', () => {
    window.history.replaceState(null, '', '/listings/');
    render(<ListingsBoard records={[]} today="2026-12-22" asOf="2026-12-22" />);
    const all = ['일반', '스팩', '리츠', '이전상장', '스팩합병', '재상장'], on = () => all.filter(n => screen.getByRole('button', { name: n }).getAttribute('aria-pressed') === 'true');
    expect(on()).toEqual(all); expect(screen.queryByRole('button', { name: '필터 지우기' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '스팩' })); expect(on()).toEqual(all.filter(x => x !== '스팩'));
    expect(screen.getByRole('button', { name: '코스피' }).getAttribute('aria-pressed')).toBe('true');   // 시장도 같은 규칙: 전체면 모두 켜져 있다
    fireEvent.click(screen.getByRole('button', { name: '유형 전체' })); expect(on()).toEqual(all); expect(screen.queryByRole('button', { name: '필터 지우기' })).toBeNull();
  });
});

describe('연도별 목록 페이지', () => {
  const rs = [rec({ id: 'y25', name: '작년사', dates: { listing: '2025-05-02' }, offer: { finalPrice: 1000 } } as never)];
  it('opens on its year and links every year with a real address, this year being the main list', () => {
    render(<ListingsBoard records={rs} today="2026-12-24" asOf="2026-12-24" pageYear={2025} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('2025년 상장 1곳'); expect(screen.getByRole('link', { name: '작년사' })).toBeTruthy();
    const nav = screen.getByTestId('year-links'), href = (n: string) => within(nav).getByRole('link', { name: n }).getAttribute('href')!.replace(/\/?$/, '/');
    expect(href('2016년')).toBe('/listings/2016/'); expect(href('2026년')).toBe('/listings/'); expect(within(nav).getByRole('link', { name: '2025년' }).getAttribute('aria-current')).toBe('page');
  });
});

it('평균 카드에 중간값을 함께 적는다 (2026-12-29)', () => {
  const co = (id: string, now: number) => rec({ id, name: id, listingType: 'general', dates: { listing: '2026-03-02' }, offer: { finalPrice: 100 }, prices: { firstDayClose: now, latest: now } } as never);
  render(<ListingsBoard records={[co('가', 50), co('나', 60), co('다', 700)]} today="2026-12-28" asOf="2026-12-28" />); expect(screen.getByTestId('avg-firstDay').textContent).toContain('중간값 -40.0%');
});

describe('미승인·철회 표의 공모 철회 이유', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));
  it('공모 철회에는 철회한 날과 이유가 나오고, 이유를 알 수 없는 심사 철회에는 아무 말도 붙이지 않는다', () => {
    window.history.replaceState(null, '', '/listings/?view=review&year=2026');
    render(<ListingsBoard today={T} asOf={T} records={[rec({ id: 'o', name: '공모철회사', offerWithdrawn: true, withdrawals: [{ date: '2026-12-04', no: '1', text: '수요예측을 실시하였으나 회사의 가치를 적절히 평가받기 어려운' }], dates: { preReviewFiled: '2026-07-27', registrationFiled: '2026-10-21' } } as never), rec({ id: 'w', name: '심사철회사', reviewOutcome: 'withdrawn', dates: { preReviewFiled: '2025-11-01', reviewResult: '2026-02-01' } })]} />);
    const [a, b] = screen.getAllByTestId('review-row'); expect(a.textContent).toContain('기업가치를 적절히 평가받기 어려움'); expect(a.textContent).toContain('26.12.4'); expect(b.querySelector('[data-testid=review-why]')).toBeNull(); expect(a.className).toMatch(/reviewRow/);   // 961~1100 너비에서 표가 넘치지 않게 좁히는 줄
  });
  it('설명글은 철회신고서를 낸 날 기준이라고 말하고, 엑셀에는 공시 원문을 싣는다', () => {
    const o = rec({ id: 'o', name: '공모철회사', offerWithdrawn: true, withdrawals: [{ date: '2026-12-04', no: '1', text: '원문 사유입니다.' }], dates: { registrationFiled: '2026-10-21' } } as never);
    window.history.replaceState(null, '', '/listings/?view=review&year=2026'); render(<ListingsBoard today={T} asOf={T} records={[o]} />); expect(document.body.textContent).toContain('공모 철회는 철회신고서 제출일');
    const sheet = reviewSheet([{ r: o, kind: 'offerWithdrawn', date: '2026-12-04' }]); expect(sheet.cols.at(-1)![0]).toBe('철회 사유'); expect(sheet.rows[0].at(-1)).toBe('원문 사유입니다.');
  });
});
