// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { BrokerBoard } from '@/components/BrokerBoard';
import { rec } from '../helpers/record';
import { rolled } from '../helpers/rolled';

afterEach(cleanup);
const pr = (name: string, filed: string, sponsors: string[], result: string) =>
  rec({ id: name, name, dates: { preReviewFiled: filed }, preReview: { sponsors, result, type: '신규상장' } });
const records = [
  pr('가', '2025-02-01', ['유진투자증권(주)'], '심사 승인'),
  pr('나', '2025-03-01', ['유진투자증권(주)', '미래에셋증권 주식회사'], '심사 철회'),
  pr('다', '2026-01-10', ['유진투자증권(주)'], '청구서 접수'),
  pr('라', '2025-05-01', ['상상인증권(주)'], '심사 승인'),
  pr('마', '2019-04-01', ['유진투자증권(주)'], '심사 승인'),
  pr('바', '2019-06-01', ['유진투자증권(주)'], '심사 승인'),
];

describe('BrokerBoard', () => {
  it('approved bars and their legend are green', () => {
    const { container } = render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const segs = [...container.querySelectorAll('[data-seg="승인"]')];
    expect(segs.length).toBeGreaterThan(0);
    for (const el of segs) expect(el.getAttribute('data-tone')).toBe('ok');
    expect(container.querySelector('[data-legend="승인"]')?.getAttribute('data-tone')).toBe('ok');
  });
  it('shows previous and current year blocks', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.getByText('25년 누적')).toBeTruthy();
    expect(screen.getByText('26년 누적')).toBeTruthy();
  });
  it('no broker is fixed: headline follows the top broker, and picking one highlights its row and headline', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const h = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
    expect(screen.getByRole('combobox', { name: '강조할 증권사' })).toHaveProperty('value', '');   // 처음엔 강조 없음
    expect(screen.getByTestId('row-유진').className).not.toMatch(/home/);
    fireEvent.change(screen.getByRole('combobox', { name: '강조할 증권사' }), { target: { value: '상상인' } });
    expect(h()).toMatch(/^상상인 /);
    expect(screen.getByTestId('row-상상인').className).toMatch(/home/);
    expect(h()).toBe('상상인 25년 승인 1건(공동 1위), 26년 승인 0건');
  });
  it('rate and no company names in the row', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const row = screen.getByTestId('row-유진');
    expect(within(row).getAllByTestId('rate')[0].textContent).toBe('50%');
    expect(within(row).queryByText(/^가$/)).toBeNull();   // 승인 회사 이름은 표시하지 않음 (사용자 요청)
  });
  it('headline gives both compared years with count and rank, earlier year first', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const h = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
    expect(h()).toMatch(/^\S+ 25년 승인 1건\(공동 1위\), 26년 승인 0건$/);
    fireEvent.change(screen.getByLabelText('비교 연도 2'), { target: { value: '2019' } });
    expect(h()).toMatch(/^유진 25년 승인 1건\(공동 1위\), 19년 승인 2건\(1위\)$/);
  });
  it('clicking a 청구 or 승인 number lists those companies with links', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const row = screen.getByTestId('row-유진');
    fireEvent.click(within(row).getByRole('button', { name: '25년 청구 2건 종목 보기' }));
    const list = screen.getByTestId('picks-유진');
    expect(within(list).getAllByRole('link').map(a => a.textContent)).toEqual(['가', '나']);   // 1월부터 (사용자 요청, 2026-12-28)
    expect(within(list).getByRole('link', { name: '가' }).getAttribute('href')).toMatch(/\/company\/가\/?$/);
    expect(list.textContent).toContain('철회');
    expect([...list.querySelectorAll('h4')].map(h => h.textContent)).toEqual(['승인 1건', '미승인, 철회 1건']);   // 나눠 보인다 (사용자 요청, 2026-12-29)
    fireEvent.click(within(row).getByRole('button', { name: '25년 승인 1건 종목 보기' }));
    expect(within(screen.getByTestId('picks-유진')).getAllByRole('link').map(a => a.textContent)).toEqual(['가']);
    fireEvent.click(within(row).getByRole('button', { name: '25년 승인 1건 종목 보기' }));
    expect(screen.queryByTestId('picks-유진')).toBeNull();
  });
  it('main brokers stay listed with zeros as –; others listed too', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    expect(within(screen.getByTestId('row-NH')).getAllByText('–').length).toBeGreaterThan(5);
    expect(screen.getByTestId('row-상상인')).toBeTruthy();
  });
  it('no tier column: rows sorted by left-year approvals, descending', () => {
    const { container } = render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.queryByText('그 외')).toBeNull();
    expect(container.querySelectorAll('tbody').length).toBe(1);
    const order = [...container.querySelectorAll('tbody tr')].map(r => r.getAttribute('data-testid'));
    // 25년 승인: 유진 1(청구 2), 상상인 1(청구 1), 미래 0(청구 1), 나머지 0
    expect(order.slice(0, 3)).toEqual(['row-유진', 'row-상상인', 'row-미래']);
    fireEvent.change(screen.getByLabelText('비교 연도 1'), { target: { value: '2019' } });
    const order19 = [...container.querySelectorAll('tbody tr')].map(r => r.getAttribute('data-testid'));
    expect(order19[0]).toBe('row-유진');
  });
  it('each year shows a result bar with a caption like 승인 1 · 철회 1', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const caps = within(screen.getByTestId('row-유진')).getAllByTestId('stack-caption').map(c => c.textContent);
    expect(caps).toEqual(['승인 1, 철회 1', '대기 1']);
  });
  it('any two years can be picked and compared', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    fireEvent.change(screen.getByLabelText('비교 연도 1'), { target: { value: '2019' } });
    expect(screen.getByText('19년 누적')).toBeTruthy();
    expect(screen.queryByText('25년 누적')).toBeNull();
    const row = screen.getByTestId('row-유진');
    expect(within(row).getAllByTestId('rate')[0].textContent).toBe('100%');
    fireEvent.change(screen.getByLabelText('비교 연도 2'), { target: { value: '2025' } });
    expect(screen.getByText('25년 누적')).toBeTruthy();
    expect(within(screen.getByTestId('row-유진')).getAllByTestId('rate')[1].textContent).toBe('50%');
  });
  it('year options run from 2016 to this year', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const opts = within(screen.getByLabelText('비교 연도 1')).getAllByRole('option').map(o => o.textContent);
    expect(opts[0]).toBe('2016년');
    expect(opts.at(-1)).toBe('2026년');
  });
});

describe('연도 고르기 문구', () => {
  it('reads "2025년 과 2026년" (받침 있는 년 뒤에는 과)', () => {
    render(<BrokerBoard records={[]} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.getByText('과')).toBeTruthy();
    expect(screen.queryByText('와')).toBeNull();
  });
});

describe('빈칸 많은 줄 접기', () => {
  it('small brokers with at most one filing and no approval in both years are folded behind a button', () => {
    const extra = [
      rec({ id: 'jp', name: 'jp', listingType: 'general', dates: { preReviewFiled: '2026-03-02' }, preReview: { sponsors: ['제이피모간증권'] }, offer: { underwriters: ['제이피모간증권'] } }),
    ];
    render(<BrokerBoard records={[...records, ...extra]} today="2026-12-15" asOf="2026-12-15" />);
    const btn = screen.getByRole('button', { name: /청구 1건 이하 증권사 \d+곳 더 보기/ });
    const hiddenName = btn.textContent!;
    expect(screen.getByTestId('row-NH')).toBeTruthy();       // 주요 증권사는 0건이어도 그대로
    expect(screen.getByTestId('row-상상인')).toBeTruthy();     // 승인이 있으면 그대로
    expect(screen.queryByTestId('row-JP모간')).toBeNull();
    fireEvent.click(btn);
    expect(screen.getByTestId('row-JP모간')).toBeTruthy();
    expect(screen.getByRole('button', { name: '접기' })).toBeTruthy();
    expect(hiddenName).toContain('더 보기');
  });
});

describe('정렬 표시와 칸 눌러 정렬', () => {
  const order = (c: HTMLElement) => [...c.querySelectorAll('tbody tr[data-testid^="row-"]')].map(r => r.getAttribute('data-testid'));
  it('marks the default sort (25년 승인, descending) on its header', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const th = screen.getByRole('columnheader', { name: '25년 승인' });
    expect(th.getAttribute('aria-sort')).toBe('descending');
    expect(th.textContent).toContain('▼');
    expect(screen.getAllByRole('columnheader').filter(h => h.getAttribute('aria-sort') === 'descending')).toHaveLength(1);
  });
  it('clicking another header sorts by it, clicking again flips the order', () => {
    const { container } = render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    fireEvent.click(within(screen.getByRole('columnheader', { name: '26년 청구' })).getByRole('button'));
    expect(order(container)[0]).toBe('row-유진');   // 26년 청구: 유진 1, 나머지 0
    expect(screen.getByRole('columnheader', { name: '26년 청구' }).getAttribute('aria-sort')).toBe('descending');
    expect(screen.getByRole('columnheader', { name: '25년 승인' }).getAttribute('aria-sort')).toBe('none');
    fireEvent.click(within(screen.getByRole('columnheader', { name: '26년 청구' })).getByRole('button'));
    expect(screen.getByRole('columnheader', { name: '26년 청구' }).getAttribute('aria-sort')).toBe('ascending');
    expect(order(container).at(-1)).toBe('row-유진');
  });
  it('승인율 and 증권사 headers sort too, and the subtitle names the current sort', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    expect(rolled(/25년 승인 많은 순/)).not.toEqual([]);
    fireEvent.click(within(screen.getAllByRole('columnheader', { name: /승인율/ })[0]).getByRole('button'));
    expect(rolled(/25년 승인율 높은 순/)).not.toEqual([]);
    fireEvent.click(within(screen.getByRole('columnheader', { name: /증권사/ })).getByRole('button'));
    expect(screen.getByText(/증권사 가나다 순/)).toBeTruthy();
  });
});

describe('연도 사이 띄우기', () => {
  it('puts an empty gap column between the two year blocks in every row', () => {
    render(<BrokerBoard records={records} today="2026-12-15" asOf="2026-12-15" />);
    const rows = screen.getAllByTestId(/^row-/);
    for (const r of rows) {
      const cells = [...r.children];
      const gap = cells.findIndex(c => c.getAttribute('data-gap') === '1');
      expect(gap).toBe(2 + 4);   // 번호, 증권사, 앞 연도 4칸 다음
      expect(cells[gap].textContent).toBe('');
    }
  });
});

describe('심사 청구 순위의 상장 유형 고르기', () => {
  const t = (name: string, listingType: 'general' | 'spac' | 'spac_merger' | 'transfer' | 'reit' | 'relisting', type: string) =>
    ({ ...pr(name, '2026-02-01', ['대신증권(주)'], '심사 승인'), listingType, preReview: { sponsors: ['대신증권(주)'], result: '심사 승인', type } });
  const rs = [t('일반사', 'general', '신규상장'), t('합병사', 'spac_merger', '스팩 소멸합병'), t('스팩사', 'spac', '신규상장'), t('리츠사', 'reit', '신규상장'), t('이전사', 'transfer', '이전상장'), t('재상장사', 'relisting', '재상장')];
  const on = () => within(screen.getByTestId('broker-types')).getAllByRole('button', { pressed: true }).map(b => b.textContent);
  const filed = () => screen.getByRole('button', { name: /^26년 청구 \d+건/ }).textContent;
  it('starts with every type; one click turns off just that type', () => {
    render(<BrokerBoard records={rs} today="2026-12-22" asOf="2026-12-22" />);
    expect(on()).toHaveLength(7); expect(filed()).toBe('6');
    for (const [n, k] of [['재상장', '5'], ['이전상장', '4'], ['리츠', '3'], ['스팩', '2']]) { fireEvent.click(screen.getByRole('button', { name: n })); expect(filed()).toBe(k); }
  });
  it('유형을 모두 끄면 0건짜리 증권사 대신 무엇을 할지 알려 준다. 고른 유형의 청구가 없을 때도 표를 비워 두지 않는다 (사용자 요청, 2026-12-29)', () => {
    render(<BrokerBoard records={rs.slice(0, 1)} today="2026-12-22" asOf="2026-12-22" />); const h1 = () => screen.getByRole('heading', { level: 1 }).textContent!, all = screen.getByRole('button', { name: '유형 전체' });
    fireEvent.click(all); expect(h1()).toBe('증권사별 심사 청구 순위'); expect(document.body.textContent).toContain('상장 유형을 하나 이상 고르면 순위가 나옵니다'); expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '리츠' })); expect(h1()).toBe('증권사별 심사 청구 순위'); expect(document.body.textContent).toContain('고른 연도와 유형에 맞는 청구 없음');
    fireEvent.click(all); expect(h1()).toContain('대신'); expect(screen.getByRole('table')).toBeTruthy();
  });
});
