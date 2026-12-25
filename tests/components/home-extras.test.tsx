// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { TempCard, TempMini, AllotCalc } from '@/components/HomeExtras';
import { rec } from '../helpers/record';

afterEach(cleanup);
const TODAY = '2026-12-21';
const L = (id: string, listing: string, comp: number, lock: number, close: number) =>
  rec({ id, name: id, dates: { listing }, offer: { finalPrice: 10000 }, results: { institutionalCompetition: comp, lockupRatio: lock }, prices: { firstDayClose: close } });

describe('IPO 온도계 카드', () => {
  it('shows the level and the three measures against the 1-year average', () => {
    const old = Array.from({ length: 20 }, (_, i) => L(`o${i}`, `2026-0${1 + (i % 6)}-10`, 500, 0.1, 12000));
    const hot = Array.from({ length: 10 }, (_, i) => L(`h${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 1000, 0.3, 20000));
    render(<TempCard records={[...old, ...hot]} today={TODAY} />);
    const card = screen.getByTestId('temp');
    expect(within(card).getByTestId('temp-level').textContent).toContain('뜨거움');
    expect(card.textContent).toContain('최근 10곳');
    expect(card.textContent).toContain('1,000:1');
    expect(card.textContent).toContain('+100.0%');
    expect(card.textContent).toContain('1년 평균');
  });
  it('draws nothing with too few listings', () => {
    const { container } = render(<TempCard records={[]} today={TODAY} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('청약 배정 계산기', () => {
  const up = rec({ id: 'u', name: '청약예정', dates: { subscriptionStart: '2026-12-28' }, offer: { finalPrice: 10000, underwriters: [], allotment: { retail: { pct: [25, 25], shares: [1_000_000, 1_000_000] } } }, results: { retailCompetition: 1000 } });
  it('estimates equal and pro-rata shares from the deposit, and says it is an estimate', () => {
    render(<AllotCalc records={[up]} today={TODAY} />);
    const box = screen.getByTestId('allot');
    fireEvent.change(within(box).getByLabelText('증거금'), { target: { value: '1000000' } });
    fireEvent.change(within(box).getByLabelText('청약 건수'), { target: { value: '500000' } });
    const out = within(box).getByTestId('allot-result').textContent!;
    expect(out).toContain('증거금 1,000,000원으로 200주 청약');   // 주수가 증거금에서 나온다는 것이 보이게
    expect(out).toContain('균등 1주');
    expect(out).toContain('비례 0.1주');
    expect(box.textContent).toContain('예상');
  });
  it('each company choice says when its subscription is, so it is clear why only these are listed', () => {
    render(<AllotCalc records={[up]} today={TODAY} />);
    expect(within(screen.getByTestId('allot')).getAllByRole('option').map(o => o.textContent)).toEqual(['청약예정 (청약 12.28)', '직접 입력']);
  });
  it('any stock can be typed in: price, retail shares and deposit rate', () => {
    render(<AllotCalc records={[up]} today={TODAY} />);
    const box = within(screen.getByTestId('allot')), set = (n: string, v: string) => fireEvent.change(box.getByLabelText(n), { target: { value: v } });
    expect(box.queryByLabelText('공모가')).toBeNull();
    set('회사', 'custom');
    expect(box.getByTestId('allot-result').textContent).toBe('공모가를 넣으면 계산합니다.');
    set('공모가', '20000'); set('일반 배정', '500000'); set('증거금', '1000000'); set('경쟁률', '500'); set('청약 건수', '1000000');
    expect(box.getByTestId('allot-result').textContent).toContain('100주 청약');
    expect(box.getByTestId('allot-result').textContent).toContain('균등 0.25주(25% 확률로 1주)');
    expect(box.getByTestId('allot-result').textContent).toContain('약 0.35주(균등 0.25주(25% 확률로 1주) + 비례 0.1주)');
    set('경쟁률', '1000'); expect(box.getByTestId('allot-result').textContent).toContain('약 0.3주(균등 0.25주(25% 확률로 1주) + 비례 0.05주)'); set('경쟁률', '500');
    set('증거금률', '100'); expect(box.getByTestId('allot-result').textContent).toContain('50주 청약');
  });
  it('with nothing coming up it opens on direct input instead of being empty', () => {
    render(<AllotCalc records={[]} today={TODAY} />);
    expect(within(screen.getByTestId('allot')).getByLabelText('공모가')).toBeTruthy();
  });
  it('uses the deposit rate of the filing and the smaller end of the retail range', () => {
    render(<AllotCalc records={[{ ...up, offer: { ...up.offer, depositRate: { retail: 100 }, allotment: { retail: { pct: [25, 30], shares: [500_000, 600_000] } } } }]} today={TODAY} />);
    const t = screen.getByTestId('allot').textContent!; expect(t).toContain('100주 청약'); expect(t).toContain('증거금률 100%'); expect(t).toContain('일반 배정 500,000주');
  });
  it('a company without competition yet uses the expected competition you type', () => {
    const noComp = { ...up, results: {} };
    render(<AllotCalc records={[noComp]} today={TODAY} />);
    const box = screen.getByTestId('allot');
    expect((within(box).getByLabelText('경쟁률') as HTMLInputElement).value).toBe('1000');   // 기본 예상값
  });
});

describe('온도계 점수와 근거', () => {
  const old = Array.from({ length: 20 }, (_, i) => L(`o${i}`, `2026-0${1 + (i % 6)}-10`, 500, 0.1, 12000));
  const hot = Array.from({ length: 10 }, (_, i) => L(`h${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 1000, 0.3, 20000));
  it('shows a 0~100 score with a gauge, and each measure’s score and gap from the average', () => {
    render(<TempCard records={[...old, ...hot]} today={TODAY} />);
    const card = screen.getByTestId('temp');
    expect(within(card).getByTestId('temp-score').textContent).toMatch(/^\d{1,3}점$/);
    const gauge = within(card).getByRole('meter', { name: 'IPO 온도' });
    expect(gauge.getAttribute('aria-valuemin')).toBe('0');
    expect(gauge.getAttribute('aria-valuemax')).toBe('100');
    expect(card.textContent).toContain('평균 +50%');      // 경쟁률 1000 vs 667
    expect(card.textContent).toMatch(/평균 \+\d+\.\d%p/); // 첫날 수익률은 %p
  });
  it('lists the 10 companies used, linked to their pages, behind a toggle', () => {
    render(<TempCard records={[...old, ...hot]} today={TODAY} />);
    const card = screen.getByTestId('temp');
    expect(within(card).queryByTestId('temp-companies')).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: /계산에 쓴 10곳/ }));
    const list = within(card).getByTestId('temp-companies');
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(10);
    expect(links[0].textContent).toBe('h9');
    expect(links[0].getAttribute('href')).toMatch(/company\/h9\/?$/);
    expect(list.textContent).toContain('12.10');
  });
});

describe('온도계 아이콘', () => {
  it('uses a drawn thermometer icon filled to the score, not emoji', () => {
    const old = Array.from({ length: 20 }, (_, i) => L(`o${i}`, `2026-0${1 + (i % 6)}-10`, 500, 0.1, 12000));
    const hot = Array.from({ length: 10 }, (_, i) => L(`h${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 1000, 0.3, 20000));
    render(<TempCard records={[...old, ...hot]} today={TODAY} />);
    const lv = screen.getByTestId('temp-level');
    expect(lv.textContent).not.toMatch(/🔥|🌤|🧊/u);
    expect(lv.querySelector('svg[data-testid="temp-icon"]')).toBeTruthy();
  });
});

describe('서로 안 맞는 경쟁률과 청약 건수', () => {
  it('says so under the result, and stays quiet when they fit', () => {
    render(<AllotCalc records={[]} today="2026-12-23" />);
    const set = (l: string, v: string) => fireEvent.change(screen.getByLabelText(l), { target: { value: v } });
    set('공모가', '6000'); set('일반 배정', '1000000'); set('청약 건수', '10000');
    expect(screen.getByRole('status').textContent).toBe('두 값이 서로 맞지 않습니다. 경쟁률 1,000:1에 10,000건이면 한 건당 평균 3억원을 낸 셈입니다. 청약 건수를 확인하십시오.');
    set('청약 건수', '250000'); expect(screen.queryByRole('status')).toBeNull();
    set('경쟁률', '2'); expect(screen.getByRole('status').textContent).toBe('두 값이 서로 맞지 않습니다. 경쟁률 2:1에 250,000건이면 한 건당 평균 8주로, 최소 청약인 10주보다 적습니다. 경쟁률이나 청약 건수를 확인하십시오.');
  });
});

describe('휴대폰 맨 위 온도', () => {
  const rs = [...Array.from({ length: 20 }, (_, i) => L(`o${i}`, `2026-0${1 + (i % 6)}-10`, 500, 0.1, 12000)), ...Array.from({ length: 10 }, (_, i) => L(`h${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 1000, 0.3, 20000))];
  it('shows only the drawn thermometer of the card and the degrees, and a tap opens and closes the full card', () => {
    render(<TempMini records={rs} today={TODAY} />);
    const b = screen.getByTestId('temp-mini'); expect(b.textContent).toMatch(/^\d+°$/); expect(within(b).getByTestId('temp-icon').tagName).toBe('svg'); expect(b.getAttribute('aria-label')).toMatch(/^IPO 온도 \d+점, 뜨거움/);
    expect(screen.queryByTestId('temp')).toBeNull();
    fireEvent.click(b); expect(b.getAttribute('aria-expanded')).toBe('true'); expect(screen.getByTestId('temp').textContent).toContain('기관경쟁률');
    fireEvent.click(b); expect(screen.queryByTestId('temp')).toBeNull();
  });
  it('draws nothing with too few listings, and only phones swap the lower card for it', () => {
    expect(render(<TempMini records={[]} today={TODAY} />).container.innerHTML).toBe('');
    const css = readFileSync('src/components/homeextras.module.css', 'utf8');
    expect(css).toMatch(/\.mini, \.miniCard \{ display: none; \}/);
    expect(css).toMatch(/@media \(max-width: 640px\) \{[^@]*\.stack \[data-testid='temp'\] \{ display: none; \}/);
    expect(readFileSync('src/components/Dashboard.tsx', 'utf8')).toMatch(/className=\{s\.heroTop\}[^\n]*<TempMini /);
  });
});
