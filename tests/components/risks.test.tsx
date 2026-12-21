// @vitest-environment jsdom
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
    fireEvent.change(screen.getByLabelText('기준 회사'), { target: { value: 'b' } });
    const gap = screen.getByTestId('risk-gap');
    expect(gap.textContent).toContain('환율');
    expect(gap.textContent).not.toContain('경쟁 심화');
  });
  it('the 딜 분석 menu has a 위험요소 tab', () => {
    render(<SiteNav current="risks" />);
    expect(screen.getAllByRole('link', { name: '투자위험 비교' })[0].getAttribute('href')).toMatch(/^\/deals\/risks\/?$/);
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
    expect(screen.getByRole('columnheader', { name: /예시 제목/ }).textContent).toContain('2025년 이후 상장');
  });
});

describe('예시가 없는 유형', () => {
  it('says there is no recent example instead of leaving the cell blank', () => {
    const old = [rec({ id: 'x', name: '옛회사', dates: { listing: '2022-01-01' } })];
    render(<RisksBoard records={old} risks={{ x: { b: ['환율 변동 위험'], c: [], e: [] } }} themes={{}} asOf="2026-12-21" />);
    expect(screen.getByTestId('rk-환율').textContent).toContain('2025년 이후 상장사 예시 없음');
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
    await waitFor(() => expect(card.querySelectorAll('details').length).toBeGreaterThan(0));
    const ds = [...card.querySelectorAll('details')];
    expect(ds.every(d => !d.open)).toBe(true);                       // 처음엔 제목만
    expect(ds[0].querySelector('summary')!.textContent).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: '요약 모두 펼치기' }));
    expect([...card.querySelectorAll('details')].every(d => d.open)).toBe(true);
    expect(within(card).getByRole('button', { name: '요약 모두 접기' })).toBeTruthy();
  });
  it('a sector (업종) word finds companies by their industry', () => {
    render(<RisksBoard records={rs2} risks={risks} themes={themes} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('테마·업종 검색'), { target: { value: '의약품' } });
    const cards = within(screen.getByTestId('risk-companies')).getAllByTestId('risk-card');
    expect(cards.map(c => within(c).getByRole('link').textContent)).toEqual(['다바이오']);
  });
});
