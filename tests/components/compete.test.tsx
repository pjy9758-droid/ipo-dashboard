// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { CompeteBoard } from '@/components/CompeteBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const L = (id: string, uw: string, listing: string) => rec({ id, name: id,
  dates: { listing, preReviewFiled: `${listing.slice(0, 4)}-01-01`, reviewResult: `${listing.slice(0, 4)}-03-02`, registrationFiled: `${listing.slice(0, 4)}-04-01` },
  reviewOutcome: 'approved', preReview: { sponsors: [uw] }, offer: { underwriters: [uw], finalPrice: 10_000, amountKrw: 200e8 } });
const rs = [L('a', 'NH투자증권', '2026-05-01'), L('b', 'NH투자증권', '2025-05-01'), L('old', '삼성증권', '2019-05-01')];

describe('주관사 경쟁력', () => {
  it('shows one analysis at a time in one area, switched by buttons, defaulting to the last 3 years', () => {
    render(<CompeteBoard records={rs} codes={{ a: '21210', b: '26110' }} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '섹터별' }));
    const tabs = within(screen.getByTestId('compete-tabs')).getAllByRole('button').map(b => b.textContent);
    expect(tabs).toEqual(['업종 전문성', '규모별 점유율', '예비심사 승인율', '청구→상장 기간']);
    expect((screen.getByLabelText('시작 연도') as HTMLSelectElement).value).toBe('2024');
    expect(screen.getByTestId('sector')).toBeTruthy();
    expect(screen.queryByTestId('durations')).toBeNull();            // 한 번에 하나만
    expect(within(screen.getByTestId('sector')).queryByText('삼성')).toBeNull();   // 2019년 딜은 기간 밖
    fireEvent.click(screen.getByRole('button', { name: '청구→상장 기간' }));
    expect(screen.queryByTestId('sector')).toBeNull();
    const nh = within(screen.getByTestId('durations')).getByText('NH').closest('tr')!;
    expect(nh.textContent).toContain('60일');
    expect(nh.getAttribute('data-few')).toBeNull();                // 건수 적어도 흐리게 하지 않음
    expect(screen.queryByText(/흐리게/)).toBeNull();
  });
  it('widening the range brings older deals in', () => {
    render(<CompeteBoard records={rs} codes={{}} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '예비심사 승인율' }));
    fireEvent.change(screen.getByLabelText('시작 연도'), { target: { value: '2016' } });
    expect(within(screen.getByTestId('approval')).getByText('삼성')).toBeTruthy();
  });
});

describe('업종 전문성 테마 보기 (섹터별과 같은 표)', () => {
  const rs = [rec({ id: 'a', name: '로봇가', dates: { listing: '2025-01-10' }, offer: { underwriters: ['유진투자증권'] } }),
    rec({ id: 'b', name: '로봇나', dates: { listing: '2025-02-10' }, offer: { underwriters: ['유진투자증권'] } }),
    rec({ id: 'c', name: '칩', dates: { listing: '2025-03-10' }, offer: { underwriters: ['NH투자증권'] } })];
  const th = { a: ['로봇'], b: ['로봇'], c: ['후공정·패키징'] };
  const open = () => { render(<CompeteBoard records={rs} codes={{}} themes={th} today="2026-12-18" asOf="2026-12-18" />); fireEvent.click(screen.getByRole('button', { name: '테마별' })); return screen.getByTestId('themes'); };
  it('is a broker × theme table with heat colours, every theme its own column, no group buttons', () => {
    const tb = open();
    const heads = within(tb).getAllByRole('columnheader').map(h => h.textContent);
    expect(heads).toEqual(['증권사', '테마확인', '주력 테마', '로봇', '후공정·패키징']);
    expect(within(tb).queryByRole('button', { name: 'AI' })).toBeNull();
    expect(within(tb).queryByRole('button', { name: '전체' })).toBeNull();
    const row = within(tb).getByRole('cell', { name: '유진' }).closest('tr')!;
    const cell = row.querySelectorAll('td')[3];
    expect(cell.textContent).toContain('2');
    expect(cell.getAttribute('data-share')).toBe('1');
  });
  it('a 전체 row on top sums each column over all brokers', () => {
    const tb = open();
    const top = within(tb).getAllByRole('row')[1];
    const cells = [...top.querySelectorAll('td')].map(c => c.textContent);
    expect(cells.slice(0, 3)).toEqual(['전체', '3', '로봇']);
    expect(cells[3]).toContain('2');          // 로봇 2곳 / 3곳
    expect(cells[3]).toContain('67%');
  });
  it('the list shows each company\'s market and lead brokers; the 전체 row opens too', () => {
    const tb = open();
    fireEvent.click(within(tb).getByRole('button', { name: /유진 로봇 2곳/ }));
    const item = within(within(tb).getByTestId('theme-picks')).getAllByTestId('pick-co')[0];
    expect(item.textContent).toContain('로봇가');
    expect(item.textContent).toContain('코스닥');
    expect(item.textContent).toContain('유진');
    fireEvent.click(within(tb).getByRole('button', { name: /전체 후공정·패키징 1곳/ }));
    const list = within(tb).getByTestId('theme-picks');
    expect(within(list).getByRole('link', { name: '칩' }).getAttribute('href')).toMatch(/^\/company\/c\/?$/);
    expect(list.textContent).toContain('NH');
  });
  it('clicking a cell lists that broker\'s companies there, with links', () => {
    const tb = open();
    fireEvent.click(within(tb).getByRole('button', { name: /유진 로봇 2곳/ }));
    const list = within(tb).getByTestId('theme-picks');
    expect(within(list).getAllByRole('link').map(a => a.textContent)).toEqual(['로봇가', '로봇나']);
    expect(within(list).getByRole('link', { name: '로봇가' }).getAttribute('href')).toMatch(/^\/company\/a\/?$/);
    fireEvent.click(within(tb).getByRole('button', { name: /유진 로봇 2곳/ }));
    expect(within(tb).queryByTestId('theme-picks')).toBeNull();
  });
});

describe('규모별 점유율', () => {
  const B = ['NH투자증권', '삼성증권', '미래에셋증권', '한국투자증권', 'KB증권', '대신증권', '신한투자증권', '하나증권', '키움증권', '신영증권', 'DB금융투자'];
  const rs = [...B.flatMap((b, i) => Array.from({ length: 12 - i }, (_, k) => rec({ id: `${i}-${k}`, name: `${i}-${k}`, dates: { listing: '2025-03-10' }, offer: { underwriters: [b], amountKrw: 100e8 } }))),
    rec({ id: 'eu', name: 'eu', dates: { listing: '2025-03-10' }, offer: { underwriters: ['유진투자증권'], amountKrw: 100e8 } })];
  it('shows the top ten brokers only, styles every row the same, and switches to offering amounts', () => {
    render(<CompeteBoard records={rs} codes={{}} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '규모별 점유율' }));
    const band = within(screen.getByTestId('sizes')).getByTestId('band-s');
    const names = within(band).getAllByRole('listitem').map(li => li.querySelector('span')!.textContent);
    expect(names).toHaveLength(10);
    expect(names).not.toContain('유진');
    expect(new Set(within(band).getAllByRole('listitem').map(li => li.className)).size).toBe(1);
    expect(band.textContent).toContain('중간값 100억');
    fireEvent.click(screen.getByRole('button', { name: '공모금액' }));
    expect(within(band).getAllByRole('listitem')[0].textContent).toContain('1,200억');
  });
});

describe('업종 전문성 색칠', () => {
  it('shades each sector cell by its share of the broker\'s deals, stronger for bigger shares', () => {
    const L2 = (id: string, uw: string) => rec({ id, name: id, dates: { listing: '2025-01-10' }, offer: { underwriters: [uw] } });
    const rs = [L2('a', 'NH투자증권'), L2('b', 'NH투자증권'), L2('c', 'NH투자증권'), L2('d', 'NH투자증권')];
    render(<CompeteBoard records={rs} codes={{ a: '21210', b: '21210', c: '21210', d: '26110' }} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '섹터별' }));
    const cells = [...screen.getByTestId('sector').querySelectorAll('td[data-share]')] as HTMLElement[];
    const bio = cells.find(c => c.dataset.share === '0.75')!, semi = cells.find(c => c.dataset.share === '0.25')!;
    const alpha = (c: HTMLElement) => Number(c.style.backgroundColor.match(/[\d.]+\)$/)![0].slice(0, -1));
    expect(alpha(bio)).toBeGreaterThan(alpha(semi));
  });
});

describe('유진 rows look like every other row', () => {
  it('gives the 유진 row the same classes as its neighbours in the sector table', () => {
    const L2 = (id: string, uw: string) => rec({ id, name: id, dates: { listing: '2025-01-10' }, offer: { underwriters: [uw] } });
    const rs = [L2('a', '유진투자증권'), L2('b', '유진투자증권'), L2('c', 'NH투자증권'), L2('d', 'NH투자증권')];
    render(<CompeteBoard records={rs} codes={{}} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '섹터별' }));
    const rows = within(screen.getByTestId('sector')).getAllByRole('row').slice(1);
    const eu = rows.find(r => r.textContent!.startsWith('유진'))!, nh = rows.find(r => r.textContent!.startsWith('NH'))!;
    expect(eu.className).toBe(nh.className);
  });
});


describe('섹터 표 칸 너비', () => {
  it('gives every sector column the same width', () => {
    const { container } = render(<CompeteBoard records={[]} codes={{}} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '섹터별' }));
    const t = container.querySelector('[data-testid="sector"] table')!;
    const cols = [...t.querySelectorAll('colgroup col[data-sector]')];
    expect(cols.length).toBe(t.querySelectorAll('thead th').length - 3);
    expect(new Set(cols.map(c => (c as HTMLElement).style.width)).size).toBeLessThanOrEqual(1);
    expect(t.className).toMatch(/fixed/);
  });
});

describe('경쟁력 subtitle', () => {
  it('is one auto-fitting line that says co-led deals count once for each broker', () => {
    render(<CompeteBoard records={[]} codes={{}} today="2026-12-19" asOf="2026-12-19" />);
    const p = screen.getByTestId('compete-sub');
    expect(p.tagName).toBe('P');
    expect(p.getAttribute('data-fit')).toBe('line');
    expect(p.textContent).toBe('일반 상장, 공동주관 딜은 각 증권사에 1건씩, 26.12.19 기준');
  });
});

import { readFileSync } from 'node:fs';
describe('섹터 표 on phones', () => {
  const css = readFileSync('src/components/stats.module.css', 'utf-8');
  it('keeps every sector column (scroll sideways) with the broker column pinned, hiding only 주력 섹터', () => {
    expect(css).not.toMatch(/\.fixed th:nth-child\(n\+4\)/);
    expect(css).toMatch(/\.fixed th:first-child, \.fixed td:first-child \{[^}]*position: sticky/);
    expect(css).toMatch(/\.fixed th:nth-child\(3\), \.fixed td:nth-child\(3\) \{ display: none; \}/);
  });
});

describe('섹터별: 숫자를 누르면 회사', () => {
  const rs = [rec({ id: 'a', name: '바이오가', dates: { listing: '2025-01-10' }, offer: { underwriters: ['NH투자증권'] } }),
    rec({ id: 'b', name: '바이오나', dates: { listing: '2025-02-10' }, market: 'KOSPI', offer: { underwriters: ['NH투자증권', '삼성증권'] } })];
  it('a cell opens the companies with market, lead brokers and links', () => {
    render(<CompeteBoard records={rs} codes={{ a: '21210', b: '21300' }} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '섹터별' }));
    const sec = screen.getByTestId('sector');
    fireEvent.click(within(sec).getByRole('button', { name: /NH 바이오·헬스케어 2곳/ }));
    const list = within(sec).getByTestId('sector-picks');
    expect(within(list).getAllByRole('link').map(a => a.textContent)).toEqual(['바이오가', '바이오나']);   // 펼친 목록은 날짜 오름차순 (사용자 결정, 2026-12-29)
    expect(list.textContent).toContain('코스피');
    expect(list.textContent).toContain('NH·삼성');
    fireEvent.click(within(sec).getByRole('button', { name: /전체 바이오·헬스케어 2곳/ }));
    expect(within(within(sec).getByTestId('sector-picks')).getAllByRole('link')).toHaveLength(2);
    fireEvent.click(within(sec).getByRole('button', { name: /전체 바이오·헬스케어 2곳/ }));
    expect(within(sec).queryByTestId('sector-picks')).toBeNull();
  });
});

describe('테마별이 섹터별 앞', () => {
  it('shows 테마별 first and opens on it', () => {
    render(<CompeteBoard records={[]} codes={{}} themes={{}} today="2026-12-18" asOf="2026-12-18" />);
    const labels = screen.getAllByRole('button').map(b => b.textContent).filter(t => t === '테마별' || t === '섹터별');
    expect(labels).toEqual(['테마별', '섹터별']);
    expect(screen.getByRole('button', { name: '테마별' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('전체 줄은 회색', () => {
  it('colours the 전체 row in grey and broker rows in red', () => {
    const rs = [rec({ id: 'a', name: 'a', dates: { listing: '2025-01-10' }, offer: { underwriters: ['NH투자증권'] } })];
    render(<CompeteBoard records={rs} codes={{}} themes={{ a: ['로봇'] }} today="2026-12-18" asOf="2026-12-18" />);
    const tb = screen.getByTestId('themes');
    const bg = (row: HTMLElement) => (row.querySelectorAll('td')[3] as HTMLElement).style.backgroundColor;
    expect(bg(within(tb).getByTestId('theme-total'))).toMatch(/^rgba\(100, 110, 125,/);
    expect(bg(within(tb).getByRole('cell', { name: 'NH' }).closest('tr')!)).toMatch(/^rgba\(200, 40, 62,/);
  });
});

describe('회사 목록 줄도 증권사 칸을 가리지 않음', () => {
  it('the list row keeps the broker name in the pinned first cell and the list beside it', () => {
    const rs = [rec({ id: 'a', name: '로봇가', dates: { listing: '2025-01-10' }, offer: { underwriters: ['유진투자증권'] } })];
    render(<CompeteBoard records={rs} codes={{}} themes={{ a: ['로봇'] }} today="2026-12-18" asOf="2026-12-18" />);
    const tb = screen.getByTestId('themes');
    fireEvent.click(within(tb).getByRole('button', { name: /유진 로봇 1곳/ }));
    const row = within(tb).getByTestId('theme-picks').closest('tr')!;
    const cells = row.querySelectorAll('td');
    expect(cells).toHaveLength(2);
    expect(cells[0].textContent).toBe('유진');
    expect(cells[1].getAttribute('data-testid')).toBe('theme-picks');
  });
});


describe('경쟁력 표는 좁게', () => {
  it('sector and theme columns are a narrow fixed width, and the tables stop growing to fill the page', () => {
    const { container } = render(<CompeteBoard records={[]} codes={{}} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '섹터별' }));
    const t = container.querySelector('[data-testid="sector"] table')!;
    const widths = [...t.querySelectorAll('colgroup col')].map(c => (c as HTMLElement).style.width);
    expect(widths.slice(0, 3)).toEqual(['72px', '48px', '116px']);
    expect(widths.slice(3).every(w => w === '70px')).toBe(true);
    expect(t.className).toMatch(/narrow/);
  });
});

describe('예비심사 승인율 표 모양', () => {
  it('is a narrow table with a short 승인·미승인·철회 bar on each row', () => {
    const rs = [rec({ id: 'p1', name: '가', dates: { preReviewFiled: '2026-01-05', reviewResult: '2026-03-01' }, reviewOutcome: 'approved', preReview: { sponsors: ['삼성증권'] } }),
      rec({ id: 'p2', name: '나', dates: { preReviewFiled: '2026-01-05', reviewResult: '2026-03-01' }, reviewOutcome: 'withdrawn', preReview: { sponsors: ['삼성증권'] } })];
    render(<CompeteBoard records={rs} codes={{}} today="2026-12-18" asOf="2026-12-18" />);
    fireEvent.click(screen.getByRole('button', { name: '예비심사 승인율' }));
    const box = screen.getByTestId('approval');
    expect(box.querySelector('table')!.className).toMatch(/rateNarrow/);
    const row = within(box).getByText('삼성').closest('tr')!;
    const bar = within(row).getByTestId('mix');
    expect(bar.querySelectorAll('i')).toHaveLength(3);
    expect(bar.getAttribute('aria-label')).toBe('승인 1, 미승인 0, 철회 1');
  });
});

describe('아직 상장하지 않은 회사', () => {
  it('a company with a future listing day is not counted as listed', () => {
    const one = (extra: ReturnType<typeof L>[]) => { render(<CompeteBoard records={[...rs, ...extra]} codes={{ a: '21210', b: '26110', c: '26110' }} today="2026-12-18" asOf="2026-12-18" />); fireEvent.click(screen.getByRole('button', { name: '섹터별' })); const t = screen.getByTestId('sector').textContent; cleanup(); return t; };
    expect(one([L('c', 'NH투자증권', '2026-12-29')])).toBe(one([]));
  });
});

describe('예비심사 승인율 설명', () => {
  it('says withdrawals count like rejections, with no leftover note about leaving them out', () => {
    render(<CompeteBoard records={[]} codes={{}} today="2026-12-22" asOf="2026-12-22" />);
    fireEvent.click(screen.getByRole('button', { name: '예비심사 승인율' }));
    const t = screen.getByTestId('approval').textContent!;
    expect(t).toContain('승인 ÷ (승인 + 미승인 + 철회)'); expect(t).not.toMatch(/철회를 뺀|승인율에서 뺍니다/);
  });
});
