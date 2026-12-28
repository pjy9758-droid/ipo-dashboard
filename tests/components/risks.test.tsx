// @vitest-environment jsdom
import { FilterBar, FilterGroup } from '@/components/FilterGroup';
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { RisksBoard } from '@/components/RisksBoard';
import { SiteNav } from '@/components/SiteNav';
import { rec } from '../helpers/record';

afterEach(cleanup);

const rs = [
  rec({ id: 'a', name: '가로봇', dates: { listing: '2026-03-01' } }),
  rec({ id: 'b', name: '나로봇', dates: { listing: '2026-05-01' } }),
  rec({ id: 'c', name: '다바이오', dates: { listing: '2026-07-01' } }),
];
const risks = {
  a: { b: ['시장 내 경쟁심화에 따른 위험', '환율 변동에 따른 위험'], c: ['핵심연구인력 유출 관련 위험'], e: [] },
  b: { b: ['산업 내 경쟁 심화에 따른 위험', '환율 변동 위험'], c: [], e: [] },
  c: { b: ['임상 실패 관련 위험'], c: [], e: [] },
};
const themes = { a: { t: ['로봇'] }, b: { t: ['로봇'] }, c: { t: ['ADC·항체'] } };

describe('위험요소 벤치마크', () => {
  it('ranks risk types by the share of companies, with example titles linking to the company', () => {
    render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.click(screen.getByRole('button', { name: '전체 회사로 보기' }));
    const row = screen.getByTestId('rk-경쟁 심화');
    expect(row.textContent).toContain('2곳');
    expect(row.textContent).toContain('67%');
    expect(within(row).getByRole('link', { name: /가로봇/ }).getAttribute('href')).toMatch(/\/company\/a\/?$/);
  });
  it('narrows to one theme', () => {
    render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } });
    expect(screen.getByTestId('rk-경쟁 심화').textContent).toContain('100%');
    expect(screen.queryByTestId('rk-기술·제품 개발')).toBeNull();   // 바이오 회사의 임상 위험은 빠짐
  });
  it('for a chosen company, lists common risks in its theme that its filing does not have', () => {
    render(<RisksBoard records={rs} risks={{ ...risks, b: { b: ['산업 내 경쟁 심화에 따른 위험'], c: [], e: [] } }} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('기준 회사'), { target: { value: '나로봇' } });
    const gap = screen.getByTestId('risk-gap');
    expect(gap.textContent).toContain('환율');
    expect(gap.textContent).not.toContain('경쟁 심화');
  });
  it('the 딜 분석 menu has a 위험요소 tab', () => {
    render(<SiteNav current="risks" />);
    expect(screen.getAllByRole('link', { name: '투자위험 비교' })[0].getAttribute('href')).toMatch(/^\/deals\/risks\/?$/);
  });
});

describe('첫 화면', () => {
  it('explains the two ways to use it and offers theme buttons instead of a table of every filing', () => {
    render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />);
    const start = screen.getByTestId('risk-start');
    expect(start.textContent).toContain('기준 회사');
    expect(start.textContent).toContain('테마');
    expect(screen.queryByTestId('rk-경쟁 심화')).toBeNull();
    fireEvent.click(within(start).getByRole('button', { name: '로봇 2곳' }));
    expect((screen.getByLabelText('테마·업종 검색') as HTMLInputElement).value).toBe('로봇');
    expect(screen.queryByTestId('risk-start')).toBeNull();
  });
  it('offers recent companies as quick picks for the base company', () => {
    render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.click(within(screen.getByTestId('risk-start')).getByRole('button', { name: '다바이오' }));
    expect((screen.getByLabelText('기준 회사') as HTMLInputElement).value).toBe('다바이오');
    expect(screen.getByTestId('risk-gap')).toBeTruthy();
  });
  it('the first screen has a bar chart of the most used risk types across all filings', () => {
    render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />);
    const chart = screen.getByTestId('risk-chart');
    const rows = within(chart).getAllByTestId('risk-bar');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].textContent).toMatch(/\d+%/);
    expect(rows[0].textContent).toMatch(/\d+곳/);
    expect(chart.textContent).not.toContain('그 밖의 위험');
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } });
    expect(screen.queryByTestId('risk-chart')).toBeNull();   // 고른 뒤엔 아래 표가 같은 일을 한다
  });
  it('leaves the unclassified type out of the table', () => {
    render(<RisksBoard records={rs} risks={{ ...risks, a: { ...risks.a, c: ['주주간계약 관련 위험'] } }} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } });
    expect(screen.queryByTestId('rk-그 밖의 위험')).toBeNull();
  });
});

describe('기준 회사 고르기', () => {
  const r2 = { ...risks, b: { b: ['산업 내 경쟁 심화에 따른 위험'], c: ['원재료 가격 변동 위험'], e: [] } };
  it('typing a company name fills its theme, offers its other themes, and compares with the others only', () => {
    const th = { ...themes, b: { t: ['로봇', '산업 자동화'] } };
    render(<RisksBoard records={rs} risks={r2} themes={th} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('기준 회사'), { target: { value: '나로봇' } });
    expect((screen.getByLabelText('테마·업종 검색') as HTMLInputElement).value).toBe('로봇');
    expect(screen.getByRole('button', { name: '산업 자동화' })).toBeTruthy();
    const gap = screen.getByTestId('risk-gap');
    expect(gap.textContent).toContain('나로봇을 뺀 로봇 회사 1곳');
    expect(gap.textContent).toContain('환율');
    expect(gap.textContent).toContain('1곳 중 1곳');
  });
  it('lists the risks only the chosen company wrote, so the team can check they belong', () => {
    render(<RisksBoard records={rs} risks={r2} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('기준 회사'), { target: { value: '나로봇' } });
    const own = screen.getByTestId('risk-own');
    expect(own.textContent).toContain('원재료 가격 변동 위험');
    expect(own.textContent).not.toContain('경쟁 심화');
  });
  it('says so when the typed theme is not one of the chosen company themes', () => {
    render(<RisksBoard records={rs} risks={r2} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('기준 회사'), { target: { value: '나로봇' } });
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: 'ADC' } });
    expect(screen.getByTestId('risk-mismatch').textContent).toContain('나로봇은 ADC 회사가 아닙니다');
  });
});

describe('테마 회사들이 많이 쓴 제목', () => {
  it('after picking a theme, lists titles its companies used, most used first, with company links', () => {
    render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />);
    expect(screen.queryByTestId('theme-titles')).toBeNull();
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } });
    const box = screen.getByTestId('theme-titles');
    expect(box.textContent).toContain('로봇 회사들이 많이 쓴 제목');
    const row = within(box).getAllByTestId('tt-row')[0];
    expect(row.textContent).toContain('2곳');
    expect(row.textContent).toMatch(/환율 변동/);
    expect(within(row).getByRole('link', { name: '나로봇' }).getAttribute('href')).toMatch(/\/company\/b\/?$/);
  });
  it('the example column says it shows recent filings only', () => {
    render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.click(screen.getByRole('button', { name: '전체 회사로 보기' }));
    expect(screen.getByRole('columnheader', { name: /예시 제목/ }).textContent).toContain('2016년 이후 상장');
  });
  it('네 개까지 보이고, 더 보기를 누르면 2016년 상장사 예시까지 스무 개씩 나온다', () => {
    const many = Array.from({ length: 30 }, (_, i) => rec({ id: `m${i}`, name: `회사${i}`, dates: { listing: `${2026 - Math.min(10, i)}-03-01` } }));
    render(<RisksBoard records={many} risks={Object.fromEntries(many.map((r, i) => [r.id, { b: [`${String.fromCharCode(0xac00 + i * 28)} 통화 환율 변동 위험`], c: [], e: [] }]))} themes={{}} asOf="2026-12-21" />);
    fireEvent.click(screen.getByRole('button', { name: '전체 회사로 보기' }));
    const box = () => within(screen.getByTestId('rk-환율')), n = () => box().getAllByRole('link').length; expect(n()).toBe(4);
    fireEvent.click(box().getByRole('button', { name: '26개 더 보기' })); expect(n()).toBe(24);
    fireEvent.click(box().getByRole('button', { name: '6개 더 보기' })); expect(n()).toBe(30); fireEvent.click(box().getByRole('button', { name: '접기' })); expect(n()).toBe(4);
  });
  it('위험 유형 표, 많이 쓴 제목, 회사별 목록 순서 (사용자 요청, 2026-12-28)', () => {
    render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />); fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } });
    expect(within(screen.getByTestId('risk-types')).getByRole('heading', { level: 2 }).textContent).toMatch(/^로봇 회사들이 많이 쓴 위험 유형 \d+곳의 신고서 기준$/);
    const table = screen.getByRole('columnheader', { name: /예시 제목/ }); expect(table.compareDocumentPosition(screen.getByTestId('risk-companies')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('theme-titles').compareDocumentPosition(screen.getByTestId('risk-companies')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('회사 이름이 많아도 칸 안에서 줄이 바뀐다 (이름 사이에 띄어쓰기가 없어 inline-block이어야 한다)', () => { expect(readFileSync('src/components/risks.module.css', 'utf8')).toMatch(/\.cos a \{ display: inline-block;/); });
});

describe('예시가 없는 유형', () => {
  it('says there is no recent example instead of leaving the cell blank', () => {
    const old = [rec({ id: 'x', name: '옛회사', dates: { listing: '2015-12-31' } })];
    render(<RisksBoard records={old} risks={{ x: { b: ['환율 변동 위험'], c: [], e: [] } }} themes={{}} asOf="2026-12-21" />);
    fireEvent.click(screen.getByRole('button', { name: '전체 회사로 보기' }));
    expect(screen.getByTestId('rk-환율').textContent).toContain('2016년 이후 상장사 예시 없음');
  });
});

import { vi, beforeEach } from 'vitest';
import { waitFor } from '@testing-library/react';
describe('테마·업종으로 찾아 회사별 위험 요약 보기', () => {
  const text: Record<string, unknown> = {
    a: { b: [{ t: '시장 내 경쟁심화에 따른 위험', s: '로봇 시장에 대기업이 들어오고 있습니다. 가격 경쟁이 심해질 수 있습니다.' }], c: [{ t: '핵심연구인력 유출 관련 위험', s: '연구 인력 20명 중 5명이 핵심입니다.' }], e: [] },
    b: { none: true },
  };
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      const id = String(u).match(/risk-text\/(.+)\.json/)?.[1] ?? '';
      return text[id] ? { ok: true, json: async () => text[id] } : { ok: false, json: async () => null };
    }));
  });
  const rs2 = [rec({ id: 'a', name: '가로봇', dates: { listing: '2026-03-01' }, financials: { industry: '특수 목적용 기계 제조업' } } as never),
    rec({ id: 'b', name: '나로봇', dates: { listing: '2026-05-01' }, financials: { industry: '특수 목적용 기계 제조업' } } as never),
    rec({ id: 'c', name: '다바이오', dates: { listing: '2026-07-01' }, financials: { industry: '의약품 제조업' } } as never)];
  it('a theme lists each company with every risk title and the summary written under it', async () => {
    render(<RisksBoard records={rs2} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } });
    const list = screen.getByTestId('risk-companies');
    const cards = within(list).getAllByTestId('risk-card');
    expect(cards.map(c => within(c).getByRole('link').textContent)).toEqual(['나로봇', '가로봇']);   // 최근 상장 먼저
    cards.forEach(c => fireEvent.click(within(c).getByRole('button', { name: /위험 \d+개/ })));
    await waitFor(() => expect(cards[1].textContent).toContain('가격 경쟁이 심해질 수 있습니다.'));
    expect(cards[1].textContent).toContain('핵심연구인력 유출 관련 위험');
    expect(cards[1].textContent).toContain('회사위험');
    // 요약이 없는 회사는 제목만, 그 까닭을 적음
    await waitFor(() => expect(cards[0].textContent).toContain('산업 내 경쟁 심화에 따른 위험'));
    expect(cards[0].textContent).toContain('요약 없음');
  });
  it('summaries are folded under their titles, open by clicking, and one button opens all of a company', async () => {
    render(<RisksBoard records={rs2} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } });
    const card = within(screen.getByTestId('risk-companies')).getAllByTestId('risk-card')[1];
    fireEvent.click(within(card).getByRole('button', { name: /위험 \d+개/ }));
    await waitFor(() => expect(card.querySelectorAll('details').length).toBeGreaterThan(0));
    const ds = [...card.querySelectorAll('details')];
    expect(ds.every(d => !d.open)).toBe(true);                       // 처음엔 제목만
    expect(ds[0].querySelector('summary')!.textContent).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: '요약 모두 펼치기' }));
    expect([...card.querySelectorAll('details')].every(d => d.open)).toBe(true);
    expect(within(card).getByRole('button', { name: '요약 모두 접기' })).toBeTruthy();
  });
  it('cards start folded to the company line and open with a count button', () => {
    render(<RisksBoard records={rs2} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } });
    const card = within(screen.getByTestId('risk-companies')).getAllByTestId('risk-card')[1];
    expect(card.textContent).not.toContain('사업위험');
    const btn = within(card).getByRole('button', { name: /위험 \d+개/ });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(btn);
    expect(card.textContent).toContain('사업위험');
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });
  it('the theme and industry list is in 가나다 order', () => {
    const { container } = render(<RisksBoard records={rs2} risks={risks} themes={themes} asOf="2026-12-21" />);
    const vals = [...container.querySelectorAll('#risk-q option')].map(o => o.getAttribute('value')!);
    expect(vals.length).toBeGreaterThan(2);
    expect(vals).toEqual([...vals].sort((x, y) => x.localeCompare(y, 'ko')));
  });
  it('the base company list is in 가나다 order', () => {
    const { container } = render(<RisksBoard records={rs2} risks={risks} themes={themes} asOf="2026-12-21" />);
    expect([...container.querySelectorAll('#risk-co option')].map(o => o.getAttribute('value'))).toEqual(['가로봇', '나로봇', '다바이오']);
  });
  it('a sector (업종) word finds companies by their industry', () => {
    render(<RisksBoard records={rs2} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '의약품' } });
    const cards = within(screen.getByTestId('risk-companies')).getAllByTestId('risk-card');
    expect(cards.map(c => within(c).getByRole('link').textContent)).toEqual(['다바이오']);
  });
});

describe('회사 줄은 한 줄, 필터 이름도 한 줄', () => {
  it('the company row leaves the industry out, and the name gives way with an ellipsis', () => {
    const src = readFileSync('src/components/RisksBoard.tsx', 'utf8'), css = readFileSync('src/components/risks.module.css', 'utf8');
    expect(src).not.toMatch(/<span>\{r\.financials\.industry\}<\/span>/); expect(src).toMatch(/title=\{r\.name\}/);
    expect(css).toMatch(/\.card header \{ display: flex; flex-wrap: nowrap;/); expect(css).toMatch(/\.card header a \{[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/);
  });
  it('names of four letters or more get a wider column on phones', () => {
    render(<FilterBar><FilterGroup label="테마·업종">x</FilterGroup><FilterGroup label="시장">y</FilterGroup></FilterBar>);
    expect(screen.getByText('테마·업종').hasAttribute('data-long')).toBe(true); expect(screen.getByText('시장').hasAttribute('data-long')).toBe(false);
    const css = readFileSync('src/components/filtergroup.module.css', 'utf8'); expect(css).toMatch(/\.lab \{[^}]*white-space: nowrap;/); expect(css).toMatch(/\.bar\.bar:has\(\.lab\[data-long\]\) \.grp \{ grid-template-columns: 72px/);
  });
});

describe('투자위험 비교에서 되돌아가기 (사용자 요청, 2026-12-28)', () => {
  it('테마를 고른 뒤 처음 화면으로를 누르면 처음 화면이 다시 나온다', () => {
    window.history.replaceState(null, '', '/deals/risks/'); render(<RisksBoard records={rs} risks={risks} themes={themes} asOf="2026-12-21" />); expect(screen.queryByRole('button', { name: '처음 화면으로' })).toBeNull();
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '로봇' } }); expect(screen.queryByTestId('risk-start')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '처음 화면으로' })); expect(screen.getByTestId('risk-start')).toBeTruthy(); expect(window.location.search).toBe('');
  });
});
