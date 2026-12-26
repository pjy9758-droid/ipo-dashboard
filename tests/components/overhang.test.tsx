// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { OverhangBoard } from '@/components/OverhangBoard';
import { SiteNav } from '@/components/SiteNav';
import type { Holding } from '@/lib/holdings';
import { rec } from '../helpers/record';

afterEach(cleanup);
const T = '2026-12-18';
const a = rec({ id: 'a', name: '가나', market: 'KOSDAQ', dates: { listing: '2026-11-20' }, offer: { finalPrice: 10_000 }, results: { lockupRatio: 0.3 }, prices: { latest: 15_000, latestDate: '2026-12-17' } });
const b = rec({ id: 'b', name: '다라', dates: { listing: '2026-12-10' }, offer: { finalPrice: 20_000 }, results: { lockupRatio: 0 }, prices: { latest: 18_000 } });
const hs: Holding[] = [{ recordId: 'b', company: '다라', broker: '유진', kind: 'warrant', shares: 50_000, pricePerShare: 20_000, sellableFrom: '2027-03-10', source: '' }];

describe('OverhangBoard', () => {
  it('defaults to the next 30 days and widens to 90 days', () => {
    render(<OverhangBoard records={[a, b]} holdings={hs} today={T} asOf={T} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('30일');
    expect(screen.getAllByTestId('oh-row')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: '90일' }));
    expect(screen.getAllByTestId('oh-row')).toHaveLength(3);
  });
  it('each row: date with D-day, company link, what is released, size, offer and latest price with return', () => {
    render(<OverhangBoard records={[a, b]} holdings={hs} today={T} asOf={T} />);
    fireEvent.click(screen.getByRole('button', { name: '90일' }));
    const [first] = screen.getAllByTestId('oh-row');
    expect(first.textContent).toContain('12.20'); expect(first.textContent).toContain('D-2');
    expect(first.textContent).toContain('기관 확약 1개월'); expect(first.textContent).toContain('확약 비율 30.0%');
    expect(first.textContent).toContain('+50.0%');
    expect(within(first).getByRole('link', { name: '가나' }).getAttribute('href')).toMatch(/\/company\/a\/?$/);
    const w = screen.getAllByTestId('oh-row').find(r => r.textContent!.includes('신주인수권'))!;
    expect(w.textContent).toContain('50,000주'); expect(w.textContent).toContain('10.0억');
  });
  it('can show only rows above the offer price (more reason to sell)', () => {
    render(<OverhangBoard records={[a, b]} holdings={hs} today={T} asOf={T} />);
    fireEvent.click(screen.getByRole('button', { name: '90일' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '공모가보다 높은 종목만' }));
    expect(screen.getAllByTestId('oh-row').every(r => r.textContent!.includes('가나'))).toBe(true);
  });
  it('shows shares and share of listed stock, on phones under the label, and says how they were counted', () => {
    const f = { no: '1', total: 1_000_000, src: 'holders' as const, steps: [{ m: 0, n: 300_000 }, { m: 1, n: 1_000_000 }], who: { '1': { '기존 주주': 700_000 } }, inst: { no: '2', lock: { '1m': 40_000 } } };
    render(<OverhangBoard records={[a]} holdings={[]} float={{ a: f }} today={T} asOf={T} />);
    const [x, y] = screen.getAllByTestId('oh-row');
    expect(x.children[4].textContent).toBe('40,000주전체의 4.0%'); expect(y.children[4].textContent).toBe('700,000주전체의 70.0%');
    expect(within(y).getByTestId('oh-ph').textContent).toBe('700,000주 (70.0%)');
    expect(screen.getByTestId('oh-note').textContent).toContain('증권발행실적보고서');
  });
});

describe('nav', () => {
  it('has an 오버행 link', () => {
    render(<SiteNav current="overhang" />);
    expect(screen.getAllByRole('link', { name: '오버행' })[0].getAttribute('href')).toMatch(/^\/overhang\/?$/);
  });
});

describe('물량 해제 대표주관', () => {
  it('shows the lead underwriter of each company in its own column', () => {
    const c = rec({ id: 'c', name: '마바', dates: { listing: '2026-11-20' }, offer: { finalPrice: 10_000, underwriters: ['한국투자증권', '삼성증권'] }, results: { lockupRatio: 0.2 } });
    const { container } = render(<OverhangBoard records={[c]} holdings={[]} today={T} asOf={T} />);
    const heads = [...container.querySelectorAll('thead th')].map(x => x.textContent);
    const i = heads.indexOf('대표주관');
    expect(i).toBe(heads.indexOf('회사') + 1);
    expect(screen.getAllByTestId('oh-row')[0].children[i].textContent).toBe('한투, 삼성');
  });
});

describe('기업명 검색', () => {
  const show = () => render(<OverhangBoard records={[a, b]} holdings={hs} today={T} asOf={T} />);
  const box = () => screen.getByLabelText('기업명 검색') as HTMLInputElement, type = (value: string) => fireEvent.change(box(), { target: { value } });
  const names = () => screen.queryAllByTestId('oh-row').map(r => within(r).getByRole('link').textContent), h1 = () => screen.getByRole('heading', { level: 1 }).textContent;
  it('finds a company whose shares come out later than the period on screen, then goes back when cleared', () => {
    show(); expect(names()).toEqual(['가나']); type(' 다 라'); expect(names()).toEqual(['다라']); expect(h1()).toBe('앞으로 90일 물량 해제 1건'); expect(screen.getByRole('button', { name: '90일' }).getAttribute('aria-pressed')).toBe('true');
    type(''); expect(names()).toEqual(['가나']); expect(h1()).toBe('앞으로 30일 물량 해제 1건');
  });
  it('keeps a period picked while searching, and says when nothing matches', () => {
    show(); type('다라'); fireEvent.click(screen.getByRole('button', { name: '30일' })); expect(names()).toEqual([]); expect(document.body.textContent).toContain('‘다라’ 검색 결과가 없습니다. 30일 안에 물량이 풀리는 회사만 나옵니다.');
  });
});
