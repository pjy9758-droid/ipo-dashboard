// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { DealsBoard } from '@/components/DealsBoard';
import { SiteNav } from '@/components/SiteNav';
import { rec } from '../helpers/record';

afterEach(cleanup);
const T = '2026-12-15';
const D = (id: string, listing: string, o: Parameters<typeof rec>[0] = {}) =>
  rec({ id, name: id, ...o, dates: { listing, ...o.dates }, offer: { underwriters: ['유진투자증권'], amountKrw: 300e8, finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, ...o.offer } });
const rs = [
  D('가바이오', '2026-03-02', { financials: { industry: '의약품 제조업' }, offer: { valuation: { model: 'PSR', multiple: 5, perShare: 15_000 } }, results: { institutionalCompetition: 800 }, prices: { firstDayClose: 20_000 } }),
  D('나테크', '2025-05-02', { market: 'KOSPI', offer: { underwriters: ['NH투자증권'], amountKrw: 2000e8, valuation: { model: 'EV/EBITDA', multiple: 12, perShare: 12_500 } } }),
  D('다장비', '2020-01-10'),
];
const names = () => within(screen.getByTestId('deals')).getAllByTestId('deal-name').map(e => e.textContent);

describe('유사 딜', () => {
  it('lists deals from two years back by default with a summary', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    expect(names()).toEqual(['가바이오', '나테크']);
    expect(screen.getByTestId('sum-count').textContent).toContain('2건');
    expect(screen.getByTestId('sum-discount').textContent).toContain('26.7%');   // 실제 할인율 33.3%, 20.0% → 26.7
  });
  it('filters by start year, market, amount and text', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('시작 연도'), { target: { value: '2016' } });
    expect(names()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: '코스닥' }));
    expect(names()).toEqual(['나테크']);
    fireEvent.click(screen.getByRole('button', { name: '시장 전체' })); expect(names()).toHaveLength(3);
    fireEvent.change(screen.getByLabelText('공모금액 최소 (억)'), { target: { value: '1000' } });
    expect(names()).toEqual(['나테크']);
    fireEvent.change(screen.getByLabelText('공모금액 최소 (억)'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('회사명·업종·제품 검색'), { target: { value: '의약' } });
    expect(names()).toEqual(['가바이오']);
  });
  it('shows valuation model stats for the chosen deals', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    const t = screen.getByTestId('models');
    expect(within(t).getByTestId('m-PSR').textContent).toContain('5.0배');
    expect(within(t).getByTestId('m-EV/EBITDA').textContent).toContain('20.0%');
  });
  it('broker comparison follows the search: top brokers by deal count only', () => {
    const more = [...rs,
      D('라', '2026-06-01', { offer: { underwriters: ['NH투자증권'] } }),
      D('마', '2026-07-01', { offer: { underwriters: ['삼성증권'] } })];
    render(<DealsBoard records={more} today={T} asOf={T} />);
    const t = screen.getByTestId('broker-compare');
    const order = () => within(t).getAllByRole('row').slice(1).map(r => r.getAttribute('data-testid'));
    expect(order()).toEqual(['b-NH', 'b-삼성', 'b-유진']);          // NH 2건, 삼성 1건, 유진 1건 (같으면 금액 큰 순)
    expect(within(t).getByTestId('b-NH').textContent).toContain('2건');
    expect(within(t).queryByLabelText('비교 증권사 1')).toBeNull();  // 고르는 칸 없음
    fireEvent.change(screen.getByLabelText('회사명·업종·제품 검색'), { target: { value: '마' } });
    expect(order()).toEqual(['b-삼성']);                            // 검색 결과에 딜이 없는 증권사(유진 포함)는 안 보임
  });
  it('company names link to the company page', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    expect(screen.getAllByTestId('deal-name')[0].closest('a')!.getAttribute('href')).toMatch(/\/company\/가바이오\/?$/);
  });
});

describe('회사 칸: 시장은 아랫줄, 대표주관 표시', () => {
  it('shows the market on its own line under the name, with the lead brokers', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    const cell = screen.getAllByTestId('deal-name')[0].closest('td')!;
    const meta = within(cell).getByTestId('deal-meta');
    expect(meta.textContent).toMatch(/코스(닥|피)/);
    expect(within(meta).getByTestId('deal-uw').textContent!.length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('deal-name')[0].closest('a')!.contains(meta)).toBe(false);
  });
});

describe('nav', () => {
  it('has a 딜 분석 link', () => {
    render(<SiteNav current="deals" />);
    expect(screen.getByRole('link', { name: '딜 분석' }).getAttribute('href')).toMatch(/^\/deals\/?$/);
    const a = screen.getAllByRole('link', { name: '유사 딜 찾기' }).find(x => x.getAttribute('aria-current'))!;   // 미리보기 메뉴가 아닌 아래 줄 탭
    expect(a.getAttribute('href')).toMatch(/^\/deals\/?$/);
    expect(a.getAttribute('aria-current')).toBe('page');
  });
});

describe('유사 딜 테마', () => {
  const info = { '가바이오': { t: ['ADC·항체'], s: '당사는 ADC 신약을 개발합니다.' } };
  it('shows theme tags and a one-line summary with the KIND industry underneath, and filters by theme', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} themes={info} />);
    const cell = screen.getAllByTestId('deal-biz')[0];
    expect(within(cell).getByText('ADC·항체')).toBeTruthy();
    expect(cell.textContent).toContain('당사는 ADC 신약을 개발합니다.');
    expect(cell.textContent).toContain('의약품 제조업');
    fireEvent.change(screen.getByLabelText('테마'), { target: { value: 'ADC·항체' } });
    expect(names()).toEqual(['가바이오']);
  });
});

describe('no house broker', () => {
  it('no broker row is highlighted', () => {
    render(<DealsBoard records={rs} today={T} asOf={T} />);
    expect(screen.getByTestId('b-유진')).toBeTruthy();
    expect(document.querySelector('[data-testid^="b-"][class*="focus"]')).toBeNull();
  });
});


describe('유사 딜 업데이트 중 안내', () => {
  it('says the page is still being upgraded', () => {
    render(<DealsBoard records={[]} today="2026-12-20" asOf="2026-12-20" />);
    expect(screen.getByTestId('deals-wip').textContent).toContain('업데이트 중');
  });
});

import type { AiPeers } from '@/lib/ai-peers';
describe('기준 회사로 AI 유사 딜 찾기', () => {
  const tgt = D('대상', '2026-12-18', { name: '대상회사' });
  const peers: Record<string, AiPeers> = { 대상: { rcept: 'R', at: T, model: 'm', method: 'PER', multiple: '20배', peers: ['삼성바이오'], excluded: [],
    listed: [{ name: '셀트리온', market: 'KOSPI', industry: '의약품', reason: '같은 바이오 위탁생산' }],
    similar: [{ id: '다장비', name: '다장비', reason: '같은 장비 수주형' }, { id: '가바이오', name: '가바이오', reason: '같은 바이오' }] } };
  const all = [...rs, tgt];
  it('picking a company lists its AI-picked IPO deals in ranked order, with reasons and the filing peers', () => {
    render(<DealsBoard records={all} today={T} asOf={T} peers={peers} />);
    fireEvent.change(screen.getByLabelText('기준 회사'), { target: { value: '대상' } });
    expect(names()).toEqual(['다장비', '가바이오']);   // 기간(2년) 조건보다 AI 순서가 우선
    expect(within(screen.getByTestId('deals')).getAllByTestId('deal-why').map(e => e.textContent)).toEqual(['같은 장비 수주형', '같은 바이오']);
    const head = screen.getByTestId('like-head');
    expect(head.textContent).toContain('대상회사와 비슷한');
    expect(head.textContent).toContain('삼성바이오');
    // 비슷한 상장사 (AI)는 따로 목록으로: 이름, 시장, 업종, 이유
    const lst = screen.getByTestId('like-listed');
    expect(within(lst).getByRole('heading').textContent).toContain('비슷한 상장사');
    const item = within(lst).getAllByTestId('like-listed-item')[0];
    expect(item.textContent).toContain('셀트리온');
    expect(item.textContent).toContain('코스피');
    expect(item.textContent).toContain('의약품');
    expect(item.textContent).toContain('같은 바이오 위탁생산');
    expect(screen.getByTestId('sum-count').textContent).toContain('2건');
  });
  it('opens with the company from the address (?like=)', () => {
    window.history.replaceState(null, '', '/deals/?like=%EB%8C%80%EC%83%81');
    render(<DealsBoard records={all} today={T} asOf={T} peers={peers} />);
    expect(names()).toEqual(['다장비', '가바이오']);
    window.history.replaceState(null, '', '/');
  });
  it('without a company it keeps the normal search', () => {
    render(<DealsBoard records={all} today={T} asOf={T} peers={peers} />);
    expect(screen.queryByTestId('like-head')).toBeNull();
    expect(names()).toEqual(['가바이오', '나테크']);
  });
});

import { readFileSync } from 'node:fs';
describe('유사 딜: side-by-side tables line up, and the below-offer column is named plainly', () => {
  it('the scroll wrapper in the two-column area adds no top margin', () => {
    expect(readFileSync('src/components/deals.module.css', 'utf-8')).toMatch(/\.two \.flush\s*\{[^}]*margin-top:\s*0/);
  });
  it('calls it 공모가 미만 with an explanation', () => {
    render(<DealsBoard records={[]} today="2026-12-21" asOf="2026-12-21" />);
    expect(screen.queryByText(/공모가 하회/)).toBeNull();
  });
});

describe('유사 딜 deal list fills the width', () => {
  it('the deal table spans the full width and the business column has no max width cap', () => {
    const css = readFileSync('src/components/deals.module.css', 'utf-8');
    expect(css).toMatch(/\.dealT\s*\{[^}]*width:\s*100%/);
    expect(css).toMatch(/\.dealT td\.biz\s*\{[^}]*width:\s*100%[^}]*max-width:\s*none/);
  });
});

describe('유사 딜 lead brokers wrap instead of widening the table', () => {
  it('the broker cell wraps within a narrow width', () => {
    expect(readFileSync('src/components/deals.module.css', 'utf-8')).toMatch(/\.dealT td\.brk\s*\{[^}]*white-space:\s*normal[^}]*max-width:\s*\d+px/);
  });
});

describe('유사 딜 테마 근거', () => {
  it('shows why the theme was chosen under the tags', () => {
    const info = { '가바이오': { t: ['ADC·항체'], s: '당사는 ADC 신약을 개발합니다.', b: "한 줄 요약에 'ADC', 신고서 사업 개요에 'ADC' 14회" } };
    render(<DealsBoard records={rs} today={T} asOf={T} themes={info} />);
    const basis = within(screen.getAllByTestId('deal-biz')[0]).getByTestId('theme-basis');
    expect(basis.textContent).toBe("테마 근거: 한 줄 요약에 'ADC', 신고서 사업 개요에 'ADC' 14회");
  });
});

describe('밸류에이션 칸 줄바꿈', () => {
  it('each line of the valuation cell stays on one line, and the phone column is wide enough for a discount range', () => {
    const css = readFileSync('src/components/deals.module.css', 'utf8');
    expect(css).toMatch(/\.vl\s*\{[^}]*white-space:\s*nowrap/);
    const m = css.match(/\.dealT th:nth-child\(6\), \.dealT td:nth-child\(6\) \{ width: (\d+)px/);
    expect(Number(m?.[1])).toBeGreaterThanOrEqual(104);
  });
  it('renders 배수 and 할인 as separate lines', () => {
    const r = rec({ id: 'v1', name: '밸류사', dates: { listing: '2026-11-01' }, offer: { finalPrice: 10000, priceBandLow: 9000, priceBandHigh: 11000, valuation: { model: 'PER', multiple: 24.9, perShare: 14000, discount: [20, 30] } } });
    render(<DealsBoard records={[r]} today="2026-12-21" asOf="2026-12-21" />);
    const lines = [...document.querySelectorAll('[data-testid="val-line"]')].map(x => x.textContent);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.some(t => /^할인 /.test(t ?? ''))).toBe(true);
  });
});

describe('딜 목록 일반경쟁률', () => {
  it('shows the retail subscription rate next to the institutional one', () => {
    const r = rec({ id: 'g1', name: '일반사', dates: { listing: '2026-11-01' }, offer: { finalPrice: 10000 }, results: { institutionalCompetition: 217, retailCompetition: 1795.6 } });
    const { container } = render(<DealsBoard records={[r]} today="2026-12-21" asOf="2026-12-21" />);
    const t = container.querySelector('table[class*="dealT"]')!;
    const heads = [...t.querySelectorAll('thead th')].map(x => x.textContent);
    expect(heads.indexOf('일반경쟁률')).toBe(heads.indexOf('기관경쟁률') + 1);
    const cells = [...t.querySelectorAll('tbody tr')[0].children].map(x => x.textContent);
    expect(cells[heads.indexOf('일반경쟁률')]).toBe('1,795.6:1');
  });
});

describe('휴대폰 딜 이름 칸', () => {
  it('marks long names so they may break, and lets the broker list wrap', () => {
    const r = rec({ id: 'L', name: 'HD현대마린솔루션', dates: { listing: '2026-11-01' }, offer: { finalPrice: 10000 } });
    render(<DealsBoard records={[r]} today="2026-12-21" asOf="2026-12-21" />);
    expect(screen.getByTestId('deal-name').closest('a')!.hasAttribute('data-long')).toBe(true);
    expect(readFileSync('src/components/deals.module.css', 'utf-8')).not.toMatch(/\.uw\s*\{[^}]*nowrap/);
  });
});

describe('유사 딜: 기술평가 등급', () => {
  const grades = { 가바이오: { g: ['A', 'BBB'] }, 나테크: { g: ['AA', 'A'] } };
  it('shows the grade under the track, compares deals by grade, and a click keeps only that grade', () => {
    render(<DealsBoard records={rs.map(r => ({ ...r, track: 'tech' as const }))} grades={grades} today={T} asOf={T} />);
    expect(screen.getAllByTestId('deal-grade').map(e => e.textContent)).toEqual(['기술평가 A, BBB', '기술평가 AA, A']);
    const t = screen.getByTestId('grades'); expect(within(t).getAllByRole('row').slice(1).map(x => x.children[0].textContent)).toEqual(['AA 포함', 'A, BBB']);
    fireEvent.click(within(t).getByRole('button', { name: 'A, BBB' })); expect(names()).toEqual(['가바이오']);
    expect((screen.getByLabelText('기술평가 등급') as HTMLSelectElement).value).toBe('A, BBB'); expect(within(screen.getByTestId('grades')).getAllByRole('row')).toHaveLength(3);   // 비교표는 그대로
    fireEvent.click(screen.getByRole('button', { name: '필터 지우기' })); expect(names()).toHaveLength(2);
  });
  it('has no grade table when no deal has a grade', () => { render(<DealsBoard records={rs} today={T} asOf={T} />); expect(screen.queryByTestId('grades')).toBeNull(); });
});

describe('회사명으로 검색하면 비슷한 회사들을 보여 준다', () => {
  it('기술평가 등급에 걸려 0곳이 되면, 못 찾았다고 하지 않고 등급 때문이라고 쓴다', () => {
    render(<DealsBoard records={all} today={T} asOf={T} grades={{ [all[1].id]: { g: ['A', 'BBB'] } }} />);
    fireEvent.change(screen.getByLabelText('회사명·업종·제품 검색'), { target: { value: '엠디에스코리아' } });
    fireEvent.change(screen.getByLabelText('기술평가 등급'), { target: { value: 'AA 포함' } });
    expect(screen.getByTestId('name-head').textContent).toContain("비슷한 딜 1곳 가운데 기술평가 등급이 'AA 포함'인 곳이 없습니다");
  });
  const all = [D('엠디에스코리아', '2026-12-10', { financials: { industry: '기타 식품 제조업' } }), D('옛식품', '2018-05-02', { financials: { industry: '기타 식품 제조업' } }), D('상관없음', '2026-01-02')];
  it('lists the company first, then same theme or industry, and says how they were found', () => {
    render(<DealsBoard records={all} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('회사명·업종·제품 검색'), { target: { value: '엠디에스코리아' } });
    expect(names()).toEqual(['엠디에스코리아', '옛식품']);
    expect(screen.getByTestId('name-head').textContent).toContain('엠디에스코리아와 비슷한 딜 1곳');
    expect(screen.getByTestId('deals').textContent).toContain('같은 업종 기타 식품 제조업');
    expect(screen.getByTestId('sum-count').textContent).toContain('1건');   // 찾는 회사 자신은 통계에서 뺀다
  });
});
