// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import type { Sheet } from '@/lib/xlsx';
import { RatioBoard } from '@/components/RatioBoard';
import { SiteNav } from '@/components/SiteNav';
import { offerSplits } from '@/lib/offer-split';
import { rec } from '../helpers/record';
const plain = (e: Element) => { const c = e.cloneNode(true) as Element; c.querySelectorAll('[aria-hidden]').forEach(x => x.remove()); return c.textContent ?? ''; };

const save = vi.hoisted(() => vi.fn(async (_f: string, _s: Sheet[]) => {}));
vi.mock('@/lib/xlsx', async o => ({ ...(await o<typeof import('@/lib/xlsx')>()), saveXlsx: save }));
afterEach(() => { cleanup(); save.mockReset(); window.history.replaceState(null, '', '/'); });
const r = (id: string, listing: string, offer: object, o: object = {}) => rec({ id, name: id, market: 'KOSDAQ', dates: { listing }, offer: offer as never, ...o });
// 가: 100만주 x 1만원 = 100억, 구주 25만주, 상장예정 400만주
const rs = [r('가', '2026-03-05', { shares: 1_000_000, secondaryShares: 250_000, finalPrice: 10_000, amountKrw: 10_000_000_000, underwriters: ['NH투자증권', '삼성증권'], syndicate: [{ name: 'NH투자증권', role: '대표', shares: 600_000, amount: 6e9, fee: 180_000_000 }, { name: '삼성증권', role: '공동', shares: 400_000, amount: 4e9, fee: 120_000_000 }] }, { track: 'tech', profile: { listingShares: 4_000_000 } }),
  r('나', '2026-05-06', { shares: 3_000_000, finalPrice: 10_000, amountKrw: 30_000_000_000 }, { market: 'KOSPI' }),
  r('다', '2026-06-07', { shares: 1_000_000, finalPrice: 10_000, amountKrw: 7_000_000_000 }), r('라', '2024-02-02', { shares: 100, secondaryShares: 100, finalPrice: 1_000_000, amountKrw: 100_000_000 }),
  r('스팩', '2026-01-01', { shares: 10, finalPrice: 2000, amountKrw: 20000 }, { listingType: 'spac' }), r('예정', '2027-02-02', { shares: 10, finalPrice: 2000, amountKrw: 20000 })];
const rows = offerSplits(rs, { 나: { total: 10_000_000 } as never, 가: { total: 4_000_000, steps: [{ m: 0, n: 800_000 }] } as never }, '2026-12-28');
const show = () => render(<RatioBoard rows={rows} today="2026-12-28" asOf="2026-12-28" />);
const line = (n: string) => within(screen.getByTestId('ratio-table')).getByRole('link', { name: n }).closest('tr')!;

describe('연도별 회사 공모비율 (실무자 요청, 2026-12-28)', () => {
  it('주식수로 신주·구주와 공모비율을 셈하고, 금액이 맞지 않으면 나누지 않는다', () => {
    expect(rows.map(x => x.name)).toEqual(['가', '나', '다', '라']);
    expect(rows[0]).toMatchObject({ amount: 1e10, fresh: 7.5e9, old: 2.5e9, ratio: .25 }); expect(rows[1]).toMatchObject({ fresh: 3e10, old: 0, ratio: .3 }); expect(rows[2]).toMatchObject({ amount: 7e9, fresh: null, old: null, ratio: null });
  });
  it('투자설명서에서 읽은 주식수가 있으면 그것으로 셈한다: 금액이 맞지 않던 곳을 채우고, 구주를 빠뜨린 곳을 바로잡는다', () => {
    const x = offerSplits(rs, {}, '2026-12-28', { 다: { f: 500_000, o: 200_000, t: 2_800_000, no: '1' }, 나: { f: 2_000_000, o: 1_000_000, no: '2' }, 가: { none: true, no: '3' } });
    expect(x[2]).toMatchObject({ fresh: 5e9, old: 2e9, ratio: .25 }); expect(x[1]).toMatchObject({ fresh: 2e10, old: 1e10, ratio: null }); expect(x[0]).toMatchObject({ fresh: 7.5e9, old: 2.5e9, ratio: .25 });
  });
  it('PC 표: 비율 세 칸과 막대. 막대는 상장주식 전체에서 신주와 구주를 선으로 묶어 공모비율을 보인다 (사용자 결정, 2026-12-29)', () => {
    show(); const heads = within(screen.getByTestId('ratio-table')).getAllByRole('columnheader'); expect(heads.map(h => h.textContent!.replace(/[▼▲]/g, '').trim())).toEqual(['회사명', '상장일', '공모 시총', '공모금액', '신주모집액', '구주매출액', '공모비율', '신주모집비율', '구주매출비율', '상장주식 100%']);
    expect([...line('가').children].slice(1, 9).map(c => c.textContent)).toEqual(['26.3.5', '400', '100.0', '75.0', '25.0', '25.0%', '75.0%', '25.0%']);
    expect([...line('가').querySelectorAll('td:first-child small span')].map(c => c.textContent)).toEqual(['NH, 삼성', '기술특례']); expect([...line('다').children].slice(6, 9).map(c => c.textContent)).toEqual(['미확인', '미확인', '미확인']);   // 실무자가 견주는 값 (사용자 결정, 2026-12-29)
    expect(document.querySelector('[class*=fan]')).toBeNull();
    const last = (n: string) => line(n).querySelector('td:last-child')!, nums = (n: string) => [...last(n).querySelectorAll('[data-num]')].map(e => e.textContent);
    expect(nums('가')).toEqual(['공모 25.0%', '기존 75.0%', '신주 18.8%', '구주 6.3%']); expect(nums('나')).toEqual(['공모 30.0%', '기존 70.0%', '신주 30.0%']);
    // 묶는 선은 막대의 공모 부분과 길이가 같고, 신주만 있어도 있다
    const tie = (n: string) => last(n).querySelector<HTMLElement>('[data-tie]')!.style.width; expect(tie('가')).toBe('25%'); expect(tie('나')).toBe('30%');
    expect([...last('가').querySelectorAll('[role=img]')].map(e => e.getAttribute('aria-label'))).toEqual(['상장주식 중 기존 주주 75.0%, 신주 18.8%, 구주 6.3%, 공모 25.0%']); expect([...last('가').querySelectorAll<HTMLElement>('[data-anim]')].map(e => e.style.width)).toEqual(['18.75%', '6.25%']);
    expect(last('다').textContent).toBe('공모비율 미확인');
  });
  it('휴대폰 카드는 두 막대 그대로', () => {
    show(); const card = [...document.querySelectorAll('ul li')].find(e => e.querySelector('a')?.textContent === '가')!;
    expect([...card.querySelectorAll('[role=img]')].map(e => e.getAttribute('aria-label'))).toEqual(['상장주식 중 기존 주주 75.0%, 공모 25.0%', '공모금액 중 신주 75.0%, 구주 25.0%']); expect(card.querySelector('[data-tie]')).toBeNull();
    expect(readFileSync('src/components/ratio.module.css', 'utf8')).toMatch(/\.nums \{[^}]*justify-content: space-between/);
  });
  it('회사명으로 찾는다: 다른 해에 상장한 곳도, 시장과 구분을 좁혀 두었어도 나온다', () => {
    show(); const table = () => screen.getByTestId('ratio-table').querySelectorAll('tbody tr'), all = table().length, other = rows.find(x => !x.listing.startsWith('2026'))!;
    const box = screen.getByRole('searchbox', { name: '회사명 검색' });
    fireEvent.change(box, { target: { value: other.name.slice(0, 2) } });
    expect(table()[0].textContent).toContain(other.name); expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('검색');
    fireEvent.change(box, { target: { value: '없는회사' } }); expect(screen.getByText(/‘없는회사’ 검색 결과가 없습니다/)).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: '상장 연도' }), { target: { value: '2026' } }); expect((box as HTMLInputElement).value).toBe(''); expect(table().length).toBe(all);
  });
  it('연도 막대: 해마다 구주매출 비율을 보이고 누르면 그 연도로 간다', () => {
    show(); const ys = within(screen.getByTestId('ratio-years')).getAllByRole('button'); expect(ys.map(b => b.getAttribute('aria-label'))).toEqual(['2024년 신주모집 0.0%, 구주매출 100.0%, 이 연도 보기', '2026년 신주모집 93.8%, 구주매출 6.3%, 이 연도 보기']); expect(ys[1].getAttribute('aria-current')).toBe('true');
    expect([...ys[1].querySelectorAll('[data-full]')].map(x => x.textContent)).toEqual(['6.3%', '93.8%']); expect([...ys[1].querySelectorAll('[data-round]')].map(x => x.textContent)).toEqual(['6%', '94%']);
    fireEvent.click(ys[0]); expect(plain(screen.getByRole('heading', { level: 1 }))).toBe('2024년 상장 1곳의 공모 구조');
  });
  it('요약 숫자', () => {
    show(); expect(plain(screen.getByRole('heading', { level: 1 }))).toBe('2026년 상장 3곳의 공모 구조'); const t = plain(screen.getByTestId('ratio-sum')); expect(t).toContain('470억'); expect(t).toContain('93.8%'); expect(t).toContain('6.3%'); expect(t).toMatch(/신주모집93\.8%[\d,]+억, 2곳/); expect(t).toMatch(/구주매출6\.3%[\d,]+억, 1곳/);   // 신주와 구주 모두 몇 곳인지 (확인된 회사만)
    expect(screen.getByTestId('ratio-note').textContent).toContain('1곳');
  });
  it('연도, 시장, 구주매출로 고르고 칸 이름으로 정렬한다', () => {
    show(); const names = () => within(screen.getByTestId('ratio-table')).getAllByRole('link').map(a => a.textContent); expect(names()).toEqual(['나', '가', '다']);
    fireEvent.click(within(screen.getByTestId('ratio-table')).getByRole('button', { name: '구주매출비율' })); expect(names()[0]).toBe('가');
    fireEvent.click(within(screen.getByTestId('ratio-table')).getByRole('button', { name: '공모비율' })); expect(names()).toEqual(['나', '가', '다']);
    fireEvent.click(screen.getByRole('button', { name: '구주매출 있는 곳만' })); expect(names()).toEqual(['가']); fireEvent.click(screen.getByRole('button', { name: '전체' })); fireEvent.click(screen.getByRole('button', { name: '코스피' })); expect(names()).toEqual(['가', '다']);
    fireEvent.click(screen.getByRole('button', { name: '시장 전체' })); fireEvent.change(screen.getByLabelText('상장 연도'), { target: { value: '2024' } }); expect(names()).toEqual(['라']);
  });
  it('엑셀은 요청한 양식 순서, 억원, 소수점 그대로', async () => {
    show(); fireEvent.click(screen.getByRole('button', { name: '엑셀로 받기' })); await waitFor(() => expect(save).toHaveBeenCalled()); const x = save.mock.calls[0][1];
    expect(x[0].cols.map(c => c[0])).toEqual(['회사명', '상장일', '공모금액(억원)', '신주모집액(억원)', '구주매출액(억원)', '공모비율', '신주모집비율', '구주매출비율', '공모 시총(억원)', '상장주식 중 신주', '상장주식 중 구주', '첫날 유통', '인수수수료율', '인수수수료(억원)', '주관사', '트랙']); expect(x[0].rows[1]).toEqual(['가', '2026-03-05', 100, 75, 25, .25, .75, .25, 400, .1875, .0625, .2, .03, 3, 'NH, 삼성', '기술특례']);   // 요청받은 양식은 그대로 두고 시총은 맨 뒤에
    expect(x[1].rows).toHaveLength(4); expect(x.at(-1)!.name).toBe('안내');
  });
  it('코스피와 코스닥은 다른 화면과 같은 색 꼬리표로 구분한다 (사용자 요청, 2026-12-28)', () => {
    show(); const tag = (n: string) => line(n).querySelector('[data-market]'); expect(tag('나')?.getAttribute('data-market')).toBe('KOSPI'); expect(tag('가')?.getAttribute('data-market')).toBe('KOSDAQ'); expect(document.querySelectorAll('ul [data-market]')).toHaveLength(3);
  });
  it('딜 분석 메뉴 아래에 있다', () => { render(<SiteNav current="ratio" />); expect(screen.getAllByRole('link', { name: '공모 구조' })[0].getAttribute('href')).toMatch(/^\/deals\/ratio\/?$/); const all = screen.getAllByRole('link').map(a => a.textContent); expect(all.indexOf('공모 구조')).toBe(all.indexOf('유사 딜 찾기') + 1); });
});

it('색: 신주는 빨강, 구주는 기존 주주와 같은 회색 계열 (사용자 결정)', () => {
  const css = readFileSync('src/components/ratio.module.css', 'utf8');
  expect(css).toMatch(/\.bar i\[data-part="신주"\] \{ background: var\(--accent\)/); expect(css).toMatch(/\.bar i \{[^}]*background: var\(--old\)/);
  expect(css).toMatch(/\.years p span::before \{[^}]*background: var\(--accent\)/); expect(css).toMatch(/\.years \[aria-current\] > span \{ background: var\(--accent\)/); expect(css).not.toContain('.red');
});
it('회사를 검색하는 동안에는 연도별 막대를 숨기고, 지우면 다시 보인다', () => {
  render(<RatioBoard rows={rows} today="2026-12-28" asOf="2026-12-28" />); const box = screen.getByRole('searchbox', { name: '회사명 검색' });
  expect(screen.getByTestId('ratio-years')).toBeTruthy(); fireEvent.change(box, { target: { value: '가' } }); expect(screen.queryByTestId('ratio-years')).toBeNull(); expect(screen.getByTestId('ratio-sum')).toBeTruthy();
  fireEvent.change(box, { target: { value: '' } }); expect(screen.getByTestId('ratio-years')).toBeTruthy();
});

it('검색해서 한 곳만 나오면 중간값이 아니라 공모비율이라고 쓴다', () => {
  render(<RatioBoard rows={rows} today="2026-12-28" asOf="2026-12-28" />); const sum = () => screen.getByTestId('ratio-sum').textContent!; expect(sum()).toContain('공모비율 중간값');
  fireEvent.change(screen.getByRole('searchbox', { name: '회사명 검색' }), { target: { value: '가' } }); expect(sum()).not.toContain('공모비율 중간값'); expect(sum()).toContain('공모비율25.0%');
});
it('휴대폰 카드: 구주매출뿐인 회사는 신주 0.0억을 적지 않는다', () => {
  render(<RatioBoard rows={rows} today="2026-12-28" asOf="2026-12-28" />); fireEvent.change(screen.getByRole('searchbox', { name: '회사명 검색' }), { target: { value: '라' } });
  expect(screen.getByRole('listitem').textContent).toContain('구주 1.0억 100.0%'); expect(screen.getByRole('listitem').textContent).not.toContain('신주 0.0억');
});

it('한 곳만 찾으면 위쪽 요약을 그해 상장한 회사들과 견준다', () => {
  render(<RatioBoard rows={rows} today="2026-12-28" asOf="2026-12-28" />); fireEvent.change(screen.getByRole('searchbox', { name: '회사명 검색' }), { target: { value: '가' } }); const t = plain(screen.getByTestId('ratio-sum'));
  expect(t).toContain('2026년 3곳 중 2번째'); expect(t).toContain('2026년 전체 93.8%'); expect(t).toContain('2026년 전체 6.3%'); expect(t).toContain('2026년 중간값 27.5%');
});

describe('휴대폰 카드: 공모를 펼친 두 막대 (사용자 결정, 2026-12-29: 기준이 다른 신주·구주 비율이 나란히 있어 헷갈렸다)', () => {
  const card = (n: string) => [...document.querySelectorAll('li')].find(li => li.querySelector('a')?.textContent === n)!;
  const nums = (n: string) => [...card(n).querySelectorAll('[data-num]')].map(e => e.textContent);
  it('위 막대는 상장주식 중 공모, 아래 막대는 그 공모 중 신주와 구주라서 비율이 한 번씩만 나온다', () => {
    show(); expect(nums('가')).toEqual(['기존 75.0%', '공모 25.0%', '신주 75.0억 75.0%', '구주 25.0억 25.0%']); expect(nums('나')).toEqual(['기존 70.0%', '공모 30.0%', '신주 300.0억 100.0%']);
    expect([...card('가').querySelectorAll('[role=img]')].map(e => e.getAttribute('aria-label'))).toEqual(['상장주식 중 기존 주주 75.0%, 공모 25.0%', '공모금액 중 신주 75.0%, 구주 25.0%']);
    expect([...card('가').querySelectorAll<HTMLElement>('[data-anim]')].map(e => e.style.width)).toEqual(['25%', '75%', '25%']);
  });
  it('시총 옆의 공모비율은 막대와 겹쳐서 뺀다. 막대가 없는 회사에는 미확인이라고 쓴다', () => {
    show(); expect(card('가').textContent).toContain('시총 400억'); expect(card('가').textContent).not.toContain('공모비율'); expect(card('다').textContent).toContain('공모비율, 신주·구주 미확인');
  });
  it('공모비율만 모르면 신주·구주 막대만 그린다', () => {
    render(<RatioBoard rows={rows.map(x => x.name === '가' ? { ...x, ratio: null, cap: null } : x)} today="2026-12-28" asOf="2026-12-28" />);
    expect(nums('가')).toEqual(['신주 75.0억 75.0%', '구주 25.0억 25.0%']); expect(card('가').textContent).toContain('공모비율 미확인');
  });
});

it('이름으로 찾는 동안 연도는 전체, 시장과 구분도 모두로 보이고, 하나를 고르면 검색이 지워진다', () => {
  render(<RatioBoard rows={rows} today="2026-12-28" asOf="2026-12-28" />); const box = screen.getByRole('searchbox', { name: '회사명 검색' }) as HTMLInputElement, year = screen.getByLabelText('상장 연도') as HTMLSelectElement, on = (n: string) => screen.getByRole('button', { name: n }).getAttribute('aria-pressed');
  fireEvent.click(screen.getByRole('button', { name: '코스닥' })); fireEvent.change(box, { target: { value: '라' } });
  expect(year.selectedOptions[0].textContent).toBe('전체'); expect([on('코스피'), on('코스닥'), on('전체')]).toEqual(['true', 'true', 'true']);
  fireEvent.click(screen.getByRole('button', { name: '구주매출 있는 곳만' })); expect(box.value).toBe(''); expect(year.value).toBe('2026');
});
