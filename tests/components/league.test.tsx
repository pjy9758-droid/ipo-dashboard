// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { LeagueBoard } from '@/components/LeagueBoard';
import { rec } from '../helpers/record';
import { rolled } from '../helpers/rolled';

afterEach(cleanup);
const E = 1e8;
const deal = (id: string, listing: string, syndicate: { name: string; role?: string; amount?: number; fee?: number }[]) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000, syndicate } });
const records = [
  deal('가나', '2026-03-02', [{ name: '삼성증권', role: '대표', amount: 300 * E, fee: 9 * E }, { name: '유진투자증권(주)', role: '인수', amount: 100 * E }]),
  deal('다라', '2026-07-10', [{ name: '유진투자증권(주)', role: '대표', amount: 50 * E, fee: 2 * E }]),
  deal('마바', '2025-05-01', [{ name: '미래에셋증권', role: '대표', amount: 900 * E }]),
];
const T = '2026-12-15';

describe('LeagueBoard', () => {
  it('defaults to this year, ranked by underwriting amount, with share and bar', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    const rows = screen.getAllByTestId(/^league-/);
    expect(rows.map(r => r.dataset.testid)).toEqual(['league-삼성', 'league-유진']);
    expect(rolled('300억', rows[0])).not.toEqual([]);
    expect(rolled('점유율 66.7%', rows[0])).not.toEqual([]);
    expect(within(rows[0]).getByText('가나')).toBeTruthy();   // 최근 대표주관
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('삼성');
  });
  it('no broker is highlighted at first; one can be picked and cleared', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    expect(screen.getByTestId('league-유진').className).not.toMatch(/home/);
    expect(screen.queryByTestId('home-rank')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: '강조할 증권사' }), { target: { value: '유진' } });
    expect(screen.getByTestId('league-유진').className).toMatch(/home/);
    expect(screen.getByTestId('home-rank').textContent).toBe('유진 2위, 150억');
    fireEvent.change(screen.getByRole('combobox', { name: '강조할 증권사' }), { target: { value: '' } });
    expect(screen.getByTestId('league-유진').className).not.toMatch(/home/);
  });
  it('year and ranking key can be changed', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2025' } });
    expect(screen.getAllByTestId(/^league-/)[0].dataset.testid).toBe('league-미래');
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: 'all' } });
    fireEvent.click(screen.getByRole('button', { name: '대표주관 건수' }));
    expect(screen.getAllByTestId(/^league-/).length).toBe(3);
  });
  it('clicking the deal count lists the broker listings with role', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    const row = screen.getByTestId('league-유진');
    fireEvent.click(within(row).getByRole('button', { name: '유진 상장 2건 보기' }));
    const list = screen.getByTestId('deals-유진');
    expect(within(list).getAllByRole('link').map(a => a.textContent)).toEqual(['가나', '다라']);   // 1월부터 (사용자 요청, 2026-12-28)
    expect(list.textContent).toContain('대표');
    expect(list.textContent).toContain('인수');
    fireEvent.click(within(row).getByRole('button', { name: '유진 상장 2건 보기' }));
    expect(screen.queryByTestId('deals-유진')).toBeNull();
  });
  it('empty year says so', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2019' } });
    expect(screen.getByText('이 해에 인수 정보가 있는 상장 없음')).toBeTruthy();
  });
});

describe('league title on one line', () => {
  it('the headline is fitted to one line (shrinks instead of wrapping)', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    const h = screen.getByRole('heading', { level: 1 });
    expect(h.getAttribute('data-fit')).toBe('line');
    expect(h.style.whiteSpace).toBe('nowrap');
  });
});

describe('고른 기준의 칸 음영', () => {
  it('shades the column of the chosen ranking key in every row, and moves with it', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    const cols = () => screen.getAllByTestId(/^league-/).map(r => [...r.children].flatMap((c, i) => (c.hasAttribute('data-hit') ? [i] : [])));
    expect(cols()).toEqual(cols().map(() => [2]));
    fireEvent.click(screen.getByRole('button', { name: '대표주관 건수' })); expect(cols()).toEqual(cols().map(() => [3]));
    fireEvent.click(screen.getByRole('button', { name: '인수수수료' })); expect(cols()).toEqual(cols().map(() => [5]));
  });
});

describe('휴대폰 리그테이블', () => {
  it('the amount sits under the bar, so lead count and fee always have a column each', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />);
    expect(document.body.textContent).toContain('휴대폰에서는 대표 딜 평균·최근 딜을 뺍니다');
    const css = readFileSync('src/components/league.module.css', 'utf8'), phone = css.slice(css.indexOf('/* 휴대폰: 순위'));
    expect(phone).toMatch(/\.row > :nth-child\(3\) \{[^}]*grid-column: 2; grid-row: 2/);
    expect(phone).toMatch(/\.row > :nth-child\(5\), [^{]*\.row > :nth-child\(7\) \{ display: none; \}/);
    expect(phone).not.toContain("data-key='fee'");
  });
});

describe('상장 유형 고르기', () => {
  it('starts on every type; a click turns off just that type, and 전체 turns all of them off or on', () => {
    render(<LeagueBoard records={[...records, { ...deal('스팩1', '2026-05-01', [{ name: '키움증권', role: '대표', amount: 900 * E }]), listingType: 'spac' }, rec({ id: 'mg', name: '합병사', listingType: 'spac_merger', dates: { listing: '2026-03-01' }, offer: { underwriters: ['NH투자증권'] } })]} today={T} asOf={T} />);
    const pick = screen.getByTestId('types-pick'), order = () => screen.getAllByTestId(/^league-/).map(r => r.dataset.testid!.slice(7));
    expect(within(pick).getAllByRole('button').map(b => b.textContent)).toEqual(['전체', '일반', '스팩합병', '스팩', '리츠', '이전상장', '재상장']); expect(order()[0]).toBe('키움');
    fireEvent.click(within(pick).getByRole('button', { name: '스팩' })); expect(order()).toEqual(['삼성', '유진', 'NH']);
    fireEvent.click(screen.getByRole('button', { name: 'NH 상장 1건 보기' })); expect(screen.getByTestId('deals-NH').textContent).toContain('스팩합병'); expect(screen.getByTestId('deals-NH').textContent).not.toContain('0억');
    const all = within(pick).getByRole('button', { name: '유형 전체' }); expect(all.getAttribute('aria-pressed')).toBe('false'); fireEvent.click(all);
    expect(order()[0]).toBe('키움'); expect(within(pick).getAllByRole('button', { pressed: true })).toHaveLength(7);
    fireEvent.click(all); expect(within(pick).queryAllByRole('button', { pressed: true })).toHaveLength(0); expect(screen.queryAllByTestId(/^league-/)).toHaveLength(0); expect(document.body.textContent).toContain('상장 유형을 하나 이상 고르면');
  });
});

describe('막대는 고른 순위 기준을 따른다 (2026-12-29)', () => {
  const fill = (b: string) => (screen.getByTestId(`league-${b}`).querySelector('[data-fill]') as HTMLElement)?.style.width;
  it('인수금액, 대표주관 건수, 인수수수료마다 1위 대비 길이가 바뀐다. 범례는 이름만 (사용자 요청, 2026-12-29)', () => {
    render(<LeagueBoard records={records} today={T} asOf={T} />); expect([fill('삼성'), fill('유진')]).toEqual(['100%', '50%']); expect(document.body.textContent).toContain('대표주관공동주관인수단'); expect(document.body.textContent).not.toMatch(/ 몫|막대 길이/);
    fireEvent.click(screen.getByRole('button', { name: '인수수수료' })); expect([fill('삼성'), fill('유진')]).toEqual(['100%', '22.2%']);
    fireEvent.click(screen.getByRole('button', { name: '대표주관 건수' })); expect([fill('삼성'), fill('유진')]).toEqual(['100%', '100%']); expect(screen.getByTestId('league-유진').querySelectorAll('[data-seg]')).toHaveLength(1);
  });
});
it('대표주관 아래의 공동, 인수 건수는 쉼표로 잇지 않고 윗줄과 아랫줄에 칸을 맞춰 쓴다 (사용자 요청, 2026-12-29)', () => {
  const sam = [deal('a', '2026-03-02', [{ name: '삼성증권', role: '공동', amount: 10 * E }]), deal('b', '2026-04-02', [{ name: '삼성증권', role: '인수', amount: 10 * E }])];
  render(<LeagueBoard records={sam} today={T} asOf={T} />); const r = within(screen.getByTestId('league-삼성')).getByTestId('roles'); expect([...r.children].map(x => x.textContent)).toEqual(['공동', '1', '인수', '1']); expect(r.textContent).not.toContain(',');
});
