// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { StatsBoard } from '@/components/StatsBoard';
import { QuarterPricing } from '@/components/QuarterPricing';
import { SiteNav } from '@/components/SiteNav';
import { rec } from '../helpers/record';
import { rolled } from '../helpers/rolled';

afterEach(() => { cleanup(); sessionStorage.clear(); });
const T = '2026-12-15';
const L = (id: string, listing: string, p: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, dates: { listing }, ...p, offer: { finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, amountKrw: 100e8, ...p.offer } });
const rs = [
  L('a', '2026-03-01', { market: 'KOSPI', track: 'tech', results: { institutionalCompetition: 900 }, prices: { firstDayClose: 20_000, latest: 12_000 } }),
  L('b', '2026-05-01', { track: 'general', results: { institutionalCompetition: 100 }, prices: { firstDayClose: 9_000 }, offer: { finalPrice: 8_000 } }),
  L('c', '2025-05-01'),
  rec({ id: 'p1', dates: { preReviewFiled: '2026-02-01', reviewResult: '2026-04-02' }, reviewOutcome: 'approved' }),
];

/** 통계 칸(sec)에서 k 묶음의 key 기간 줄 */
const row = (sec: string, k: 'band' | 'first' | 'comp' | 'avg', key: string) => screen.getByTestId(sec).querySelector(`[data-group="${k}"] [data-key="${key}"]`) as HTMLElement;

describe('StatsBoard', () => {
  it('page title is plain, without a summary sentence', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('통계');
  });
  it('has the four sections', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    expect(screen.queryByRole('heading', { level: 2, name: /상장 트랙별 성과/ })).toBeNull();   // 트랙 확인이 덜 돼 삭제 (사용자 요청)
    for (const h of ['연도별 상장', '확정공모가와 첫날 수익률', '상장 후 성과', '예비심사'])
      expect(screen.getByRole('heading', { level: 2, name: new RegExp(`^${h}`) })).toBeTruthy();
  });
  it('yearly rows show 2026 figures', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const listed = within(screen.getByTestId('listed')).getByTestId('y-2026');
    expect(listed.textContent).toContain('2곳');
    expect(listed.textContent).toContain('200억');
    const perf = within(screen.getByTestId('after')).getByTestId('y-2026');
    expect(perf.textContent).toContain('+56.3%');          // (+100% + 12.5%) / 2
    fireEvent.click(within(screen.getByTestId('pricing')).getByRole('button', { name: '연도별' }));
    expect(row('pricing', 'comp', '2026').textContent).toContain('500.0:1');      // 기관경쟁률 중간값
    expect(row('pricing', 'avg', '2026').textContent).toContain('+56.3%');       // 첫날 평균 (+100% + 12.5%) / 2
    expect(row('pricing', 'band', '2026').textContent).toBe('2026년50%1/2곳');
  });
  it('years with no data show a dash instead of zeros', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    fireEvent.click(within(screen.getByTestId('pricing')).getByRole('button', { name: '연도별' }));
    expect(row('pricing', 'band', '2019').textContent).toBe('2019년—');
    expect(row('pricing', 'avg', '2019').textContent).toContain('—');
  });
  it('switches 확정공모가와 첫날 수익률 to quarters or months of a chosen year', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const sec = screen.getByTestId('pricing');
    fireEvent.click(within(sec).getByRole('button', { name: '분기별' }));
    expect(row('pricing', 'band', '2026Q1').textContent).toBe('26년 1분기100%1/1곳');
    expect(row('pricing', 'comp', '2026Q1').textContent).toContain('900.0:1');   // a 3.1 상장
    expect(row('pricing', 'comp', '2026Q2').textContent).toContain('100.0:1');   // b 5.1 상장
    fireEvent.change(within(sec).getByLabelText('연도'), { target: { value: '2025' } });
    expect(row('pricing', 'band', '2025Q2')).toBeTruthy();
    fireEvent.click(within(sec).getByRole('button', { name: '월별' }));
    expect(within(sec).getAllByTestId('hp-band')).toHaveLength(12);
  });
});

describe('quarterly pricing (moved from home)', () => {
  const TODAY = '2026-12-15';
  const Q = (id: string, listing: string, p: number, extra = {}) => rec({ id, name: id, dates: { preReviewFiled: '2025-01-01', registrationFiled: '2025-06-01', listing },
    offer: { priceBandLow: 10000, priceBandHigh: 12000, finalPrice: p }, results: { institutionalCompetition: 800, retailCompetition: 900 }, prices: { firstDayClose: 25000 }, ...extra });
  it('is one block in the home layout: price position, first day, competition and averages, each once, oldest first', () => {
    render(<StatsBoard records={[Q('q0', '2026-02-02', 11000), Q('q1', '2026-11-02', 13000), Q('q2', '2026-10-02', 12000), Q('q3', '2026-10-05', 9000)]} today={TODAY} asOf={TODAY} view="pricing" />);
    const sec = screen.getByTestId('pricing'); expect(screen.queryByTestId('quarters')).toBeNull(); expect(within(sec).getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['확정공모가와 첫날 수익률']);
    expect(within(sec).getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(['희망가 상단 이상 확정', '첫날 공모가 위 마감', '경쟁률 중간값', '평균']);
    expect(row('pricing', 'band', '2026Q4').textContent).toBe('26년 4분기67%2/3곳'); expect(row('pricing', 'first', '2026Q4').textContent).toBe('26년 4분기100%3/3곳');
    expect(row('pricing', 'comp', '2026Q4').textContent).toBe('26년 4분기800.0:1900.0:1'); expect(row('pricing', 'avg', '2026Q4').textContent).toMatch(/^26년 4분기—\+[\d.]+%3곳$/);
    expect([...sec.querySelectorAll('[data-group="band"] [data-key]')].map(x => (x as HTMLElement).dataset.key)).toEqual(['2026Q1', '2026Q2', '2026Q3', '2026Q4']);
    expect(row('pricing', 'band', '2026Q4').className).toMatch(/now/); expect(row('pricing', 'band', '2026Q1').className).not.toMatch(/now/); expect(screen.queryByRole('table')).toBeNull();
  });
  it('first-day averages keep the up and down colours; the phone note about a cut table is not on this tab', () => {
    render(<StatsBoard records={[Q('q1', '2026-11-02', 13000)]} today={TODAY} asOf={TODAY} view="pricing" />); expect(screen.queryByTestId('pc-note')).toBeNull();
    expect(row('pricing', 'avg', '2026Q4').querySelector('[class*="up"]')!.textContent).toBe('+92.3%');
    expect(readFileSync('src/components/homepricing.module.css', 'utf8')).toMatch(/\.ratios b > b\[class\*="up"\] \{ color: var\(--up\)/);
    cleanup(); render(<StatsBoard records={[Q('q1', '2026-11-02', 13000)]} today={TODAY} asOf={TODAY} view="after" />); expect(screen.getByTestId('pc-note')).toBeTruthy();
  });
  it('starts on quarters, and keeps the unit and year in the address', () => {
    render(<StatsBoard records={[Q('q1', '2026-11-02', 13000), Q('q3', '2025-10-05', 12000)]} today={TODAY} asOf={TODAY} view="pricing" />);
    const b = (name: string) => screen.getByRole('button', { name }); expect(b('분기별').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(b('월별')); expect(row('pricing', 'band', '2026-11').textContent).toContain('26년 11월'); expect(location.search).toContain('unit=month');
    fireEvent.change(screen.getByLabelText('연도'), { target: { value: '2025' } }); expect(row('pricing', 'band', '2025-10').textContent).toContain('1/1곳'); expect(location.search).toContain('year=2025');
    fireEvent.click(b('연도별')); expect(row('pricing', 'avg', '2026').textContent).toContain('1곳'); fireEvent.click(b('분기별')); fireEvent.change(screen.getByLabelText('연도'), { target: { value: '2026' } });
  });
  it('a row opens every company of that period with the counts of each band, and closes again', () => {
    render(<StatsBoard records={[Q('분기회사가', '2026-11-02', 13000), Q('분기회사다', '2026-11-03', 9000), Q('분기회사나', '2026-08-02', 12000)]} today={TODAY} asOf={TODAY} />);
    const sec = screen.getByTestId('pricing');
    expect(within(sec).queryByTestId('q-list')).toBeNull();
    const btn = row('pricing', 'band', '2026Q4'); expect(btn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(btn); expect(btn.getAttribute('aria-expanded')).toBe('true');
    const list = within(sec).getByTestId('q-list');
    expect(list.textContent).toContain('26년 4분기 상장 2곳'); expect(list.textContent).toContain('상단 초과 1, 하단 미만 1'); expect(list.textContent).toContain('100% 이상 1, 50~100% 1');
    fireEvent.click(btn); expect(within(sec).queryByTestId('q-list')).toBeNull();
  });
});

describe('트랙은 통계에서 뺌', () => {
  it('has no track filter and no track mix', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    expect(screen.queryByRole('button', { name: '기술특례' })).toBeNull();
    expect(screen.queryByTestId('track-mix')).toBeNull();
    expect(document.body.textContent).not.toContain('미확인');
  });
});

describe('nav', () => {
  it('has a 통계 link', () => {
    render(<SiteNav current="stats" />);
    const a = screen.getByRole('link', { name: '통계' });
    expect(a.getAttribute('href')).toMatch(/^\/stats\/?$/);   // 테스트 환경의 Link는 끝 / 를 뺀다
    expect(a.className).not.toBe('');
  });
});

describe('연도 비교 카드', () => {
  it('sits right under the header and compares last year with this year by default', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const cmp = screen.getByTestId('compare');
    expect(cmp.compareDocumentPosition(screen.getByTestId('listed')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect((within(cmp).getByLabelText('기준 연도') as HTMLSelectElement).value).toBe('2025');
    expect((within(cmp).getByLabelText('비교 연도') as HTMLSelectElement).value).toBe('2026');
    expect(cmp.textContent).toContain('12.15까지');            // 올해는 진행 중
  });
  it('each card shows both years and the change', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const card = (k: string) => within(screen.getByTestId('compare')).getByTestId(`cmp-${k}`);
    expect(card('listed').textContent).toContain('1곳');
    expect(card('listed').textContent).toContain('2곳');
    expect(within(card('listed')).getByTestId('delta').textContent).toBe('+1곳 (+100%)');
    expect(within(card('amount')).getByTestId('delta').textContent).toBe('+100억 (+100%)');
    expect(within(card('topShare')).getByTestId('delta').textContent).toBe('-50.0%p');
    expect(within(card('medianInst')).getByTestId('delta').textContent).toBe('—');   // 2025 값 없음
    expect(card('medianInst').textContent).toContain('500.0:1');
    expect(within(card('approved')).getByTestId('delta').textContent).toBe('+1곳');
  });
  it('changing a year updates the cards', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const cmp = screen.getByTestId('compare');
    fireEvent.change(within(cmp).getByLabelText('기준 연도'), { target: { value: '2024' } });
    expect(within(within(cmp).getByTestId('cmp-listed')).getByTestId('delta').textContent).toBe('+2곳');   // 0 → 2, 비율 없음
  });
});

describe('같은 시점 비교', () => {
  const rs2 = [...rs, L('late25', '2025-12-20')];
  const card = (k: string) => within(screen.getByTestId('compare')).getByTestId(`cmp-${k}`);
  it('defaults to the same point in both years, and can switch to whole years', () => {
    render(<StatsBoard records={rs2} today={T} asOf={T} />);
    const same = within(screen.getByTestId('compare')).getByRole('button', { name: /같은 시점/ });
    expect(same.getAttribute('aria-pressed')).toBe('true');
    expect(same.textContent).toContain('1.1~12.15');
    expect(card('listed').textContent).toMatch(/1곳.*2곳/);          // 2025-12-20 상장은 빠짐
    fireEvent.click(within(screen.getByTestId('compare')).getByRole('button', { name: '연간 전체' }));
    expect(card('listed').textContent).toMatch(/2곳.*2곳/);
  });
  it('draws cumulative listings by month for both years', () => {
    render(<StatsBoard records={rs2} today={T} asOf={T} />);
    const ch = within(screen.getByTestId('compare')).getByTestId('cumulative');
    expect(ch.querySelector('[data-year="2026"]')).toBeTruthy();
    expect(ch.querySelector('[data-year="2025"]')).toBeTruthy();
    expect(within(ch).getByTestId('end-2026').textContent).toBe('2026 2곳');
    expect(within(ch).getByTestId('end-2025').textContent).toBe('2025 2곳');   // 선은 연말까지
    expect(within(ch).getByTestId('same-2025').textContent).toContain('12.15 1곳');
  });
});

describe('기간별 수익률', () => {
  it('상장 후 성과 has a table of average returns 1·3·6개월·1년 after listing, with counts', () => {
    const P = (id: string, listing: string, prices: Record<string, number>) => rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10_000 }, prices });
    render(<StatsBoard records={[P('a', '2025-01-10', { month1: 12_000, month3: 11_000, month6: 9_000, year1: 8_000 }),
      P('b', '2025-03-10', { month1: 10_000, month3: 13_000, month6: 11_000, year1: 12_000 })]} today="2026-12-15" asOf="2026-12-15" />);
    const t = screen.getByTestId('horizons');
    // 첫날·기간별·현재를 한 표에
    expect(within(t).getAllByRole('columnheader').map(c => c.textContent)).toEqual(['연도', '첫날', '1개월', '3개월', '6개월', '1년', '2년', '3년', '현재', '현재 공모가 하회', '같은 기간 지수', '지수 대비']);
    expect(within(screen.getByTestId('after')).getAllByRole('table')).toHaveLength(1);
    const row = within(t).getByTestId('y-2025');
    expect(row.textContent).toContain('+10.0%');
    expect(row.textContent).toContain('+20.0%');
    expect(row.textContent).toContain('하회 1/2');
  });
  it('2년·3년 come from the KRX closes', () => {
    const a = rec({ id: 'a', name: 'a', dates: { listing: '2023-03-10' }, offer: { finalPrice: 10_000 } });
    render(<StatsBoard records={[a]} today="2026-12-15" asOf="2026-12-15"
      long={{ now: { a: 1 }, byId: { a: { year2: { date: '2025-03-10', close: 15_000, shares: 1 }, year3: { date: '2026-03-10', close: 7_000, shares: 1 } } } }} />);
    const row = within(screen.getByTestId('horizons')).getByTestId('y-2023');
    expect(row.textContent).toContain('+50.0%');
    expect(row.textContent).toContain('-30.0%');
    expect(screen.getByTestId('after').textContent).not.toContain('아직 넣지 않았습니다');
  });
});

describe('연도별 상장 → 상장 리스트', () => {
  it('each year links to that year\'s general listings', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const a = within(screen.getAllByTestId('y-2026')[0]).getByRole('link', { name: '2026' });
    expect(a.getAttribute('href')).toMatch(/^\/listings\/?\?year=2026&type=general&type=spac_merger&type=spac&type=reit&type=transfer&type=relisting$/);
  });
});

describe('통계 전체 스팩·리츠·이전상장 제외', () => {
  it('says so at the top and leaves them out of every count, 예비심사 included', () => {
    const more = [...rs,
      rec({ id: 'sp', listingType: 'spac', dates: { preReviewFiled: '2026-03-01', reviewResult: '2026-04-01', listing: '2026-05-01' }, reviewOutcome: 'approved' }),
      rec({ id: 'rt', listingType: 'reit', dates: { preReviewFiled: '2026-03-02' } }),
      rec({ id: 'tr', listingType: 'transfer', dates: { preReviewFiled: '2026-03-03', listing: '2026-06-01' } })];
    render(<StatsBoard records={more} today={T} asOf={T} />);
    const g = screen.getByRole('group', { name: '통계에 넣을 상장 유형' });
    for (const t of ['스팩', '리츠', '이전상장', '재상장']) fireEvent.click(within(g).getByRole('button', { name: t }));   // 처음엔 전체, 누른 것만 꺼진다
    const pre = screen.getAllByTestId('y-2026').at(-1)!;      // 예비심사 표의 2026 줄
    expect(pre.querySelectorAll('td')[1].textContent).toBe('1');   // p1만 (스팩·리츠·이전상장 청구 제외)
    expect(rolled('2곳', screen.getAllByTestId('y-2026')[0])).not.toEqual([]);
  });
});

describe('스팩합병 포함', () => {
  it('SPAC-merger listings and their pre-reviews are counted; the note says so', () => {
    const more = [...rs, rec({ id: 'mg', listingType: 'spac_merger', dates: { preReviewFiled: '2026-01-10', reviewResult: '2026-03-01', listing: '2026-06-01' }, reviewOutcome: 'approved' })];
    render(<StatsBoard records={more} today={T} asOf={T} />);
    expect(rolled('3곳', screen.getAllByTestId('y-2026')[0])).not.toEqual([]);
    expect(screen.getAllByTestId('y-2026').at(-1)!.querySelectorAll('td')[1].textContent).toBe('2');
    expect(within(screen.getByRole('group', { name: '통계에 넣을 상장 유형' })).getByRole('button', { name: '스팩합병' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('지수 대비 성과', () => {
  it('shows the same-period index return and the gap next to the current return', () => {
    const idx = { latest: '2026-12-15', KOSPI: { '2026-03-01': 5000, '2026-12-15': 5500 }, KOSDAQ: { '2026-05-01': 800, '2026-12-15': 720 } };
    render(<StatsBoard records={rs} today={T} asOf={T} index={idx} />);
    const row = rolled('2026', screen.getByTestId('horizons'))[0].closest('tr')!;
    // a: 공모가 대비 +20%, 같은 기간 코스피 +10% (b는 현재가가 없어 빠짐)
    expect(row.querySelector('[data-col="index"]')!.textContent).toBe('+10.0%');
    expect(row.querySelector('[data-col="excess"]')!.textContent).toBe('+10.0%p');
  });
});

describe('섹터별 통계', () => {
  it('lists sectors with counts and lets you pick a year', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} industry={{ a: '26111', b: '21210', c: '21100' }} />);
    const sec = screen.getByTestId('sectors');
    const rows = within(sec).getAllByTestId('sector-row').map(r => r.textContent);
    expect(rows[0]).toContain('바이오·헬스케어'); expect(rows[0]).toContain('2곳');
    fireEvent.change(within(sec).getByLabelText('섹터 통계 연도'), { target: { value: '2025' } });
    expect(within(sec).getAllByTestId('sector-row').map(r => r.textContent!.slice(0, 8))).toEqual([expect.stringContaining('바이오')]);
  });
});

describe('테마별 상장', () => {
  it('switches the sector table to themes and narrows by theme group', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} industry={{}} themes={{ a: ['로봇'], b: ['ADC·항체'] }} />);
    const sec = screen.getByTestId('sectors');
    fireEvent.click(within(sec).getByRole('button', { name: '테마별' }));
    expect(within(sec).getByRole('heading', { level: 2 }).textContent).toContain('테마별 상장');
    const names = () => within(sec).getAllByTestId('sector-row').map(r => r.querySelector('button')!.textContent);
    expect(names()).toEqual(expect.arrayContaining(['로봇', 'ADC·항체']));
    fireEvent.click(within(sec).getByRole('button', { name: '로봇' }));
    expect(names()).toEqual(['로봇']);
    fireEvent.click(within(sec).getByRole('button', { name: '섹터별' }));
    expect(within(sec).getByRole('heading', { level: 2 }).textContent).toContain('섹터별 상장');
  });
  it('says themes are still being collected when there is no theme data', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} industry={{}} />);
    const sec = screen.getByTestId('sectors');
    fireEvent.click(within(sec).getByRole('button', { name: '테마별' }));
    expect(sec.textContent).toContain('테마 수집 중');
  });
});

describe('딜 성과 분석 on 통계', () => {
  it('comes right after 상장 후 성과', () => {
    render(<StatsBoard records={rs} today={T} asOf={T} />);
    const after = screen.getByTestId('after');
    expect(after.nextElementSibling?.getAttribute('data-testid')).toBe('performance');
  });
});

describe('통계 탭별 페이지', () => {
  const ids = () => [...document.querySelectorAll('main > section[data-testid]')].map(e => e.getAttribute('data-testid'));
  it('each tab shows only its own sections instead of one long page', () => {
    const one = (view: 'overview' | 'pricing' | 'after' | 'review' | 'sectors') => { cleanup(); render(<StatsBoard records={rs} today={T} asOf={T} view={view} />); return ids(); };
    expect(one('overview')).toEqual(['compare', 'listed']);
    expect(one('pricing')).toEqual(['pricing']);
    expect(one('after')).toEqual(['after', 'performance']);
    expect(one('review')).toEqual(['review']);
    expect(one('sectors')).toEqual(['sectors']);
  });
  it('every tab has its own route', () => {
    for (const r of ['pricing', 'after', 'review', 'sectors']) expect(existsSync(`src/app/stats/${r}/page.tsx`)).toBe(true);
  });
});

describe('통계 상장 유형 고르기 (모든 탭 공통)', () => {
  const more = [...rs,
    L('sp', '2026-06-01', { listingType: 'spac', dates: { preReviewFiled: '2026-03-01', listing: '2026-06-01' } }), L('rt', '2026-06-02', { listingType: 'reit' }),
    L('tr', '2026-06-03', { listingType: 'transfer' }), L('rl', '2026-06-04', { listingType: 'relisting' })];
  const count = () => within(screen.getAllByTestId('y-2026')[0]).getByText(/곳$/).textContent;
  afterEach(() => sessionStorage.clear());
  it('one picker at the top starts with every type; adding or removing a type changes every section, 예비심사 included', () => {
    render(<StatsBoard records={more} today={T} asOf={T} />);
    const g = screen.getByRole('group', { name: '통계에 넣을 상장 유형' });
    expect(g.closest('header')).toBeTruthy();
    expect(within(g).getByRole('button', { name: '일반' }).getAttribute('aria-pressed')).toBe('true');
    expect(count()).toBe('6곳');
    const pre = () => screen.getAllByTestId('y-2026').at(-1)!.querySelectorAll('td')[1].textContent;
    expect(pre()).toBe('2');
    expect(screen.getByTestId('end-2026').textContent).toBe('2026 6곳');   // 연도 비교 칸도 고른 유형을 따른다
    for (const t of ['스팩', '리츠', '이전상장', '재상장']) fireEvent.click(within(g).getByRole('button', { name: t }));
    expect(count()).toBe('2곳'); expect(pre()).toBe('1');      // 스팩 청구가 빠진다
    fireEvent.click(within(g).getByRole('button', { name: '리츠' }));
    expect(count()).toBe('3곳');
  });
  it('says that offer pricing and share returns count only general listings among the chosen types', () => {
    render(<StatsBoard records={more} today={T} asOf={T} view="pricing" />);
    expect(screen.getByTestId('stats-types-note').textContent).toContain('수요예측·주가 성과는 고른 유형 중 일반 상장만');
  });
  it('keeps the choice when moving to another stats tab', () => {
    const { unmount } = render(<StatsBoard records={more} today={T} asOf={T} view="overview" />);
    fireEvent.click(within(screen.getByRole('group', { name: '통계에 넣을 상장 유형' })).getByRole('button', { name: '일반' }));
    unmount();
    render(<StatsBoard records={more} today={T} asOf={T} view="review" />);
    expect(within(screen.getByRole('group', { name: '통계에 넣을 상장 유형' })).getByRole('button', { name: '일반' }).getAttribute('aria-pressed')).toBe('false');
  });
});

describe('예비심사: 연도를 누르면 증권사별', () => {
  const mk = (id: string, sponsors: string[], o: 'approved' | 'withdrawn' | undefined, extra: object = {}) => ({ id, name: id, market: 'KOSDAQ', listingType: 'general', reviewOutcome: o, preReview: { sponsors, type: '신규상장' }, dates: { preReviewFiled: '2025-03-02', ...(o ? { reviewResult: '2025-05-01' } : {}) }, offer: { underwriters: [] }, results: {}, prices: {}, ...extra }) as unknown as Parameters<typeof StatsBoard>[0]['records'][number];
  const rs = [mk('a', ['한국투자증권'], 'approved'), mk('b', ['한국투자증권', '삼성증권'], 'withdrawn'), mk('c', ['삼성증권'], undefined), mk('d', ['한국투자증권'], 'approved', { listingType: 'spac' })];
  const open = () => { render(<StatsBoard records={rs} today="2026-12-28" asOf="2026-12-28" view="review" />); fireEvent.click(screen.getByRole('button', { name: '2025년 증권사별 보기' })); };
  const texts = () => screen.getAllByTestId('review-broker').map(r => [...r.querySelectorAll('th, td')].map(c => c.textContent));
  it('청구가 많은 증권사부터, 공동주관은 각각 세고 승인율까지 보인다', () => {
    open(); const t = texts(); expect(t.map(x => [x[0], x[1], x[3]])).toEqual([['한투', '3', '67%'], ['삼성', '2', '0%']]);
    expect(screen.getByTestId('review').querySelector('thead')!.textContent).toMatch(/승인율청구 기준평균 심사 기간청구 기준/);
    expect(t[0][2]).toContain('승인 2'); expect(t[1][2]).toContain('대기 1'); expect(screen.getByTestId('review').textContent).toContain('공동주관');
  });
  it('이름을 누르면 그 증권사의 심사 이력으로 간다', () => { open(); expect(screen.getByRole('link', { name: '한투' }).getAttribute('href')).toMatch(new RegExp(`^/brokers/?\\?y2=2025&broker=${encodeURIComponent('한투')}$`)); });
  it('다시 누르거나 표 밖을 누르면 닫힌다', () => {
    open(); fireEvent.click(screen.getByRole('button', { name: '2025년 증권사별 보기' })); expect(screen.queryAllByTestId('review-broker')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: '2025년 증권사별 보기' })); fireEvent.click(document.body); expect(screen.queryAllByTestId('review-broker')).toHaveLength(0);
  });
  it('위에서 고른 상장 유형을 따른다', () => { open(); fireEvent.click(screen.getByRole('button', { name: '일반' })); expect(texts().map(x => x.slice(0, 2))).toEqual([['한투', '1']]); });
});

describe('수요예측: 펼친 회사 목록은 메인의 상장 탭과 같은 양식', () => {
  type R = Parameters<typeof StatsBoard>[0]['records'][number];
  const co = (id: string, o: object = {}) => ({ id, name: id, market: 'KOSDAQ', listingType: 'general', dates: { listing: '2025-03-02' }, offer: { underwriters: ['한국투자증권'], finalPrice: 10000, priceBandLow: 8000, priceBandHigh: 10000, amountKrw: 14_100_000_000 }, results: { institutionalCompetition: 900.5, retailCompetition: 1200.25, lockupRatio: 0.123 }, prices: { firstDayClose: 16000, latest: 12000, latestDate: '2026-12-24' }, ...o }) as unknown as R;
  const rs = [co('갑'), co('을', { dates: { listing: '2025-04-02' } })];
  const open = () => { render(<StatsBoard records={rs} today="2026-12-28" asOf="2026-12-28" view="pricing" />); fireEvent.click(screen.getByRole('button', { name: '연도별' })); fireEvent.click(screen.getAllByTestId('hp-listed').find(x => x.parentElement!.textContent!.startsWith('2025년'))!); };
  afterEach(() => { vi.unstubAllGlobals(); });
  it('그해 자료를 받아 메인과 같은 머리와 줄로 그린다', async () => {
    const get = vi.fn(async () => Response.json({ records: [...rs, co('다른 분기 회사', { dates: { listing: '2025-09-01' } })], floats: { 갑: { n: 2680000, pct: 0.268 } } })); vi.stubGlobal('fetch', get);
    open(); const rows = await screen.findAllByTestId('company-row'); expect(get).toHaveBeenCalledWith('/listed/2025.json'); expect(rows).toHaveLength(2);   // 누른 기간의 회사만
    const head = screen.getByTestId('list-head').textContent!; for (const x of ['트랙', '매출·순이익', '시가총액', '기관경쟁률', '일반경쟁률', '기관 신청가격', '밸류에이션', '확정공모가', '공모가 대비', '유통물량', '단계']) expect(head).toContain(x);
    expect(rows.map(r => r.querySelector('a')!.getAttribute('href')!.split('/')[2])).toContain('갑'); expect(rows[0].textContent).toContain('900.5:1');
  });
  it('휴대폰은 기업명, 상장일, 트랙, 주관사와 공모가 위치 블럭만 보이고, 누르면 기업 상세로 간다. 자세한 자료는 받지 않는다', () => {
    const get = vi.fn(); vi.stubGlobal('fetch', get); vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 640px'), addEventListener() {}, removeEventListener() {} }));
    open(); const [a] = screen.getAllByTestId('listed-mini'); expect(screen.getAllByTestId('listed-mini')).toHaveLength(2); expect(get).not.toHaveBeenCalled(); expect(screen.queryByTestId('company-row')).toBeNull();
    expect(a.querySelector('a')!.getAttribute('href')).toMatch(/^\/company\/.\/?$/); expect([...a.querySelectorAll('span, b')].map(x => x.textContent)).toEqual(expect.arrayContaining(['25.3.2 상장', '한투']));
    const tag = a.querySelector('em')!; expect(tag.textContent).toBe('상단'); expect(tag.dataset.tone).toBe('up1'); expect(a.textContent).not.toMatch(/경쟁률|:1/);
  });
  it('받지 못하면 까닭과 다시 받기를 보인다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x'); })); render(<StatsBoard records={[co('병', { dates: { listing: '2024-03-02' } })]} today="2026-12-28" asOf="2026-12-28" view="pricing" />); fireEvent.click(screen.getByRole('button', { name: '연도별' })); fireEvent.click(screen.getAllByTestId('hp-listed').find(x => x.parentElement!.textContent!.startsWith('2024년'))!); expect(await screen.findByRole('button', { name: '다시 받기' })).toBeTruthy();
  });
});

describe('섹터별: 누르면 나오는 회사 목록', () => {
  const co = (i: number) => ({ id: `s${i}`, name: `회사${i}`, market: 'KOSDAQ', listingType: 'general', dates: { listing: `2025-03-${String(28 - (i % 28)).padStart(2, '0')}` }, offer: { underwriters: [], finalPrice: 10000, amountKrw: 12_000_000_000 }, results: { institutionalCompetition: 900.5 }, prices: { firstDayClose: 16000, latest: 7000 } }) as unknown as Parameters<typeof StatsBoard>[0]['records'][number];
  const open = (n: number) => { render(<StatsBoard records={Array.from({ length: n }, (_, i) => co(i))} today="2026-12-28" asOf="2026-12-28" view="sectors" />); fireEvent.click(screen.getAllByTestId('sector-row')[0]); return screen.getAllByTestId('sector-co'); };
  it('회사마다 한 줄, 위 표와 같은 칸에 상장일, 공모금액, 기관경쟁률, 첫날, 현재', () => {
    const r = open(2); expect(r).toHaveLength(2); expect(r[0].children[0].getAttribute('colspan')).toBe('3');
    expect(r[0].children[0].textContent).not.toContain('상장'); expect([...r[0].children].slice(1).map(x => x.textContent)).toEqual(['25.3.28', '120억', '900.5:1', '+60.0%', '-30.0%']);
  });
  it('공모금액이 큰 곳부터', () => { const big = { ...co(9), id: 'big', name: '큰회사', offer: { ...co(9).offer, amountKrw: 90_000_000_000 } }; render(<StatsBoard records={[co(1), big, co(2)]} today="2026-12-28" asOf="2026-12-28" view="sectors" />); fireEvent.click(screen.getAllByTestId('sector-row')[0]); expect(screen.getAllByTestId('sector-co')[0].textContent).toContain('큰회사'); });
  it('표 머리를 눌러 펼친 회사의 순서를 바꾼다. 섹터 순서는 그대로이고, 펼친 것이 없으면 누를 것도 없다', () => {
    const mk = (i: number, day: string, amt: number, last?: number) => ({ ...co(i), dates: { listing: day }, offer: { ...co(i).offer, amountKrw: amt * 1e8 }, prices: last ? { latest: last } : {} }) as ReturnType<typeof co>;
    render(<StatsBoard records={[mk(1, '2025-01-02', 300, 9000), mk(2, '2026-01-02', 100, 20000), mk(3, '2024-01-02', 200)]} today="2026-12-28" asOf="2026-12-28" view="sectors" />);
    const sec = screen.getByTestId('sectors'), head = (x: string) => within(sec).getByRole('button', { name: new RegExp(`^${x}`) }), names = () => screen.getAllByTestId('sector-co').map(x => x.querySelector('a')!.textContent), dir = (x: string) => head(x).closest('th')!.getAttribute('aria-sort');
    expect(sec.querySelector('thead')!.textContent).toContain('상장일'); expect(sec.querySelector('thead button')).toBeNull();
    fireEvent.click(screen.getAllByTestId('sector-row')[0]); expect(names()).toEqual(['회사1', '회사3', '회사2']); expect(dir('공모금액')).toBe('descending');
    fireEvent.click(head('현재 평균')); expect(names()).toEqual(['회사2', '회사1', '회사3']); fireEvent.click(head('현재 평균')); expect(names()).toEqual(['회사1', '회사2', '회사3']); expect(dir('현재 평균')).toBe('ascending');
    fireEvent.click(head('상장일')); expect(names()).toEqual(['회사2', '회사1', '회사3']); expect(head('상장일').dataset.cursor).toBe('정렬하기');
  });
  it('스무 곳까지 보이고 나머지는 더 보기로', () => { expect(open(45)).toHaveLength(20); fireEvent.click(screen.getByRole('button', { name: '더 보기 (25곳 더)' })); expect(screen.getAllByTestId('sector-co')).toHaveLength(45); });
});

describe('섹터·테마별: 휴대폰에서 펼친 목록', () => {
  type R = Parameters<typeof StatsBoard>[0]['records'][number];
  // 공모금액 1~n억, 현재가는 번호가 클수록 낮다. 마지막 회사는 종가가 없다
  const co = (i: number, n: number) => ({ id: `c${i}`, name: `회사${i}`, market: 'KOSDAQ', listingType: 'general', dates: { listing: `20${10 + i}-03-02`.replace(/^20(1[0-5])/, '2016') }, offer: { underwriters: ['가증권'], finalPrice: 10000, amountKrw: i * 1e8 }, results: {}, prices: i === n ? {} : { latest: 16000 - i * 1000, latestDate: '2026-12-24' } }) as unknown as R;
  const open = (n = 12) => { vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 640px'), addEventListener() {}, removeEventListener() {} })); render(<StatsBoard records={Array.from({ length: n }, (_, i) => co(i + 1, n))} today="2026-12-28" asOf="2026-12-28" view="sectors" />); fireEvent.click(screen.getAllByTestId('sector-row')[0]); };
  const names = () => screen.getAllByTestId('sector-mini').map(x => x.querySelector('b')!.textContent), press = (x: string) => fireEvent.click(within(screen.getByTestId('sector-phone')).getByRole('button', { name: new RegExp(`^${x}`) }));
  afterEach(() => { vi.unstubAllGlobals(); });
  it('오른 곳과 내린 곳을 세고, 공모금액이 큰 10곳을 금액과 함께 보인다', () => {
    open(); const box = screen.getByTestId('sector-phone'); expect(box.textContent).toContain('공모가보다 오른 곳 5, 내린 곳 5, 같은 곳 1, 미확인 1'); expect(box.textContent).toContain('공모가 대비');
    expect(screen.queryByTestId('sector-co')).toBeNull(); expect(names()).toEqual(['회사12', '회사11', '회사10', '회사9', '회사8', '회사7', '회사6', '회사5', '회사4', '회사3']);
    const [a, b] = screen.getAllByTestId('sector-mini'); expect(a.querySelector('a')!.getAttribute('href')).toMatch(/^\/company\/c12\/?$/); expect(a.textContent).toContain('12억'); expect(a.textContent).toContain('미확인'); expect(b.textContent).toContain('-50.0%');
    fireEvent.click(screen.getByRole('button', { name: '더 보기 (2곳 남음)' })); expect(names()).toHaveLength(12);
  });
  it('순서는 전체를 다시 세우고, 한 번 더 누르면 뒤집히며, 값이 없는 곳은 늘 맨 뒤', () => {
    open(); press('수익률순'); expect(names().slice(0, 2)).toEqual(['회사1', '회사2']); expect(screen.getAllByTestId('sector-mini')[0].textContent).toContain('16.3.2');
    press('수익률순'); expect(names().slice(0, 2)).toEqual(['회사11', '회사10']); fireEvent.click(screen.getByRole('button', { name: /더 보기/ })); expect(names().at(-1)).toBe('회사12');
    press('최신순'); expect(names()[0]).toBe('회사12');
  });
  it('고른 순서는 다른 섹터를 열어도, 테마별로 바꿔도 이어진다', () => {
    open(); press('수익률순'); fireEvent.click(screen.getAllByTestId('sector-row')[0]); expect(screen.queryByTestId('sector-phone')).toBeNull(); fireEvent.click(screen.getAllByTestId('sector-row')[0]); expect(names()[0]).toBe('회사1');
  });
});

describe('수요예측 통계에서 펼친 회사 목록의 자리 (사용자 요청, 2026-12-28)', () => {
  const listed = (id: string, listing: string) => rec({ id, name: id, market: 'KOSDAQ', dates: { listing }, offer: { priceBandLow: 9000, priceBandHigh: 10000, finalPrice: 10000 }, prices: { firstDayClose: 12000 } });
  const show = () => { render(<QuarterPricing rows={[listed('가', '2026-01-05'), listed('나', '2026-04-05'), listed('다', '2026-08-05')]} today="2026-12-28" />); return screen.getByTestId('hp-pc'); };
  const v = (e: Element, k: string) => (e as HTMLElement).style.getPropertyValue(k);
  it('누른 줄 바로 다음에 온다. 막대든 상장 수든 같고, 한 번에 하나만 열린다', () => {
    const pc = show(), row = within(pc).getAllByTestId('hp-band')[1]; fireEvent.click(row);
    expect(row.nextElementSibling?.contains(screen.getByTestId('q-list'))).toBe(true);
    const n = within(pc).getAllByTestId('hp-listed')[0]; fireEvent.click(n);
    expect(screen.getAllByTestId('q-list')).toHaveLength(1); expect(n.parentElement?.nextElementSibling?.contains(screen.getByTestId('q-list'))).toBe(true);
  });
  it('경쟁률과 평균도 줄 전체를 누르고, 목록은 누른 묶음의 줄 밑에 열린다 (2026-12-29)', () => {
    const pc = show(); for (const g of ['comp', 'avg']) { const row = pc.querySelectorAll(`[data-group=${g}] > button`)[1]; fireEvent.click(row); expect(row.getAttribute('aria-expanded')).toBe('true'); expect(row.nextElementSibling?.contains(screen.getByTestId('q-list'))).toBe(true); expect(pc.querySelectorAll('[aria-expanded=true]')).toHaveLength(1); }
  });
  it('PC는 옆 묶음의 같은 기간도 함께 밀려 줄이 나란하다', () => {
    const pc = show(); fireEvent.click(within(pc).getAllByTestId('hp-band')[1]);
    const of = (g: string) => [...pc.querySelectorAll(`[data-group=${g}] [data-key]`)].filter(e => !e.closest('[data-testid=q-list]')).map(e => v(e, '--r'));
    expect(of('band')).toEqual(of('first')); expect(of('band')).toEqual(of('comp')); expect(of('band')).toEqual(of('avg')); expect(of('band').slice(0, 3)).toEqual(['3', '4', '6']);
    expect(v(within(pc).getAllByTestId('hp-band')[1].nextElementSibling!, '--r')).toBe('5');
  });
});

describe('평균 옆에 중간값 (한두 곳이 평균을 끌어올려 오해하기 쉽다, 2026-12-29)', () => {
  const co = (id: string, now: number, first: number) => rec({ id, name: id, listingType: 'general', dates: { listing: '2025-03-02' }, offer: { finalPrice: 100 }, prices: { firstDayClose: first, latest: now } } as never);
  const rs = [co('가', 50, 110), co('나', 60, 120), co('다', 700, 250)];
  it('상장 후 성과', () => { render(<StatsBoard records={rs} today="2026-12-28" asOf="2026-12-28" view="after" />); const t = screen.getByTestId('y-2025').textContent!; expect(t).toContain('+60.0%중간 +20.0%'); expect(t).toContain('+170.0%중간 -40.0%'); });
  it('섹터별 상장. 줄은 키보드로도 펼친다', () => {
    render(<StatsBoard records={rs} today="2026-12-28" asOf="2026-12-28" view="sectors" />); const row = screen.getByTestId('sector-row'); expect(row.textContent).toContain('+170.0%중간 -40.0%');
    const b = screen.getByRole('button', { name: /회사 목록 보기$/ }); expect(b.getAttribute('aria-expanded')).toBe('false'); fireEvent.click(b); expect(screen.getAllByTestId('sector-co')).toHaveLength(3); expect(screen.getByRole('button', { name: /회사 목록 보기$/ }).getAttribute('aria-expanded')).toBe('true');
  });
});

describe('새해 첫 석 달의 연도 비교', () => {
  it('끝난 두 해를 견줄 때는 연간 전체로 시작한다', () => {
    render(<StatsBoard records={[L('a25', '2025-12-20'), L('a26', '2026-11-20')]} today="2027-01-01" asOf="2027-01-01" />);
    const cmp = screen.getByTestId('compare');
    expect(within(cmp).getByRole('button', { name: '연간 전체' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(cmp).getByTestId('cmp-listed').textContent).toMatch(/1곳.*1곳/);
  });
});

describe('섹터·테마: 아직 상장이 없는 해', () => {
  it('빈 표 대신 상장한 회사가 없다고 적는다', () => {
    render(<StatsBoard records={[L('a26', '2026-11-20')]} today="2027-01-01" asOf="2027-01-01" view="sectors" />);
    fireEvent.change(screen.getByLabelText('섹터 통계 연도'), { target: { value: '2027' } });
    expect(screen.getByTestId('sector-none').textContent).toBe('2027년에 상장한 회사 없음');
    fireEvent.change(screen.getByLabelText('섹터 통계 연도'), { target: { value: '2026' } });
    expect(screen.queryByTestId('sector-none')).toBeNull();
  });
});
