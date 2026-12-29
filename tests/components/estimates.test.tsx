// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { EstimatesBoard } from '@/components/EstimatesBoard';
import { SiteNav } from '@/components/SiteNav';
import { estimateRows, brokerAccuracy, achievement } from '@/lib/estimates';
import { estimateSheets } from '@/lib/work-sheets';
import { rec } from '../helpers/record';

afterEach(cleanup);

const rs = [
  rec({ id: 'a', name: '아이에스티이', dates: { listing: '2025-02-12' }, offer: { underwriters: ['KB증권'] } }),
  rec({ id: 'b', name: '나회사', dates: { listing: '2024-06-01' }, offer: { underwriters: ['KB증권'] } }),
];
const data = {
  a: { rcept: 'r1', at: '2026-12-21', statement: '별도' as const, used: [2025, 2026], ok: true,
    est: { '2025': { rev: 70644, op: 10517, net: 7756 }, '2026': { rev: 87628, op: 17517, net: 13534 } },
    actual: { '2025': { rev: 32135, op: -5843, net: -4530, fs: '별도' as const } } },
  b: { rcept: 'r2', at: '2026-12-21', statement: '연결' as const, used: [2025], ok: true,
    est: { '2025': { rev: 10000, op: 1000, net: 800 } },
    actual: { '2025': { rev: 12000, op: 1500, net: 1000, fs: '연결' as const } } },
};

describe('achievement and rows', () => {
  it('rate is actual over estimate, nothing for a loss estimate', () => {
    expect(achievement(7756, -4530)).toBeCloseTo(-0.584, 3);
    expect(achievement(-100, 50)).toBeNull();
  });
  it('one row per company on the latest year used for pricing that has actuals', () => {
    const rows = estimateRows(rs, data, r => r.offer.underwriters);
    expect(rows.map(x => [x.name, x.year])).toEqual([['아이에스티이', '2025'], ['나회사', '2025']]);
    expect(rows[0].revRate).toBeCloseTo(0.455, 3);
  });
  it('broker summary gives medians and the share that hit the estimate', () => {
    const b = brokerAccuracy(estimateRows(rs, data, r => r.offer.underwriters), 1);
    expect(b[0]).toMatchObject({ broker: 'KB증권', count: 2, hit: 0.5 });
  });
});

describe('추정 vs 실제 page', () => {
  it('says up top that the companies are mostly 기술특례 and why general listings are missing', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    const n = screen.getByTestId('scope-note').textContent ?? '';
    expect(n).toContain('기술특례');
    expect(n).toContain('일반 상장은 지난 실적으로 공모가를 정해');
  });
  it('lists each company with estimate, actual and rates, the filing link and the basis', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    const row = screen.getByTestId('es-a');
    expect(row.textContent).toContain('706억');
    expect(row.textContent).toContain('321억');
    expect(row.textContent).toContain('45%');   // 32,135 ÷ 70,644
    expect(row.textContent).toContain('78억');
    expect(row.textContent).toContain('-45억');
    expect(within(row).getByRole('link', { name: /신고서/ }).getAttribute('href')).toContain('rcpNo=r1');
  });
  it('other estimate years open under the company row, with far years waiting for their report', () => {
    const rows = estimateRows(rs, data, r => r.offer.underwriters);
    expect(rows[0].others.map(o => [o.year, o.act ? 'act' : 'wait'])).toEqual([['2026', 'wait']]);
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    expect(screen.queryByTestId('es-a-2026')).toBeNull();
    fireEvent.click(within(screen.getByTestId('es-a')).getByRole('button', { name: '다른 연도 1개' }));
    const sub = screen.getByTestId('es-a-2026');
    expect(sub.textContent).toContain('876억');                    // 2026년 추정 매출
    expect(sub.textContent).toContain('2027년 3월 사업보고서 뒤');   // 아직 실적 없음
    expect(within(screen.getByTestId('es-b')).queryByRole('button')).toBeNull();   // 다른 연도가 없으면 버튼 없음
  });
  it('opened years run oldest first, starting on the company row', () => {
    const d2 = { ...data, b: { ...data.b, est: { '2024': { rev: 9000, op: 900, net: 700 }, '2025': { rev: 10000, op: 1000, net: 800 } },
      actual: { '2024': { rev: 8000, op: 500, net: 400, fs: '연결' as const }, '2025': { rev: 12000, op: 1500, net: 1000, fs: '연결' as const } } } };
    render(<EstimatesBoard records={rs} data={d2} asOf="2026-12-21" />);
    expect(screen.getByTestId('es-b').textContent).toContain('2025년 추정');   // 접혀 있을 땐 공모가 산정 연도
    fireEvent.click(within(screen.getByTestId('es-b')).getByRole('button', { name: '다른 연도 1개' }));
    expect(screen.getByTestId('es-b').textContent).toContain('2024년 추정');
    expect(screen.getByTestId('es-b-2025').textContent).toContain('2025년 추정');
    expect(screen.queryByTestId('es-b-2024')).toBeNull();
  });
  it('shows a summary of how often estimates were met', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    expect(screen.getByTestId('es-hit').textContent).toContain('50%');
  });
  it('the 딜 분석 menu has a 추정 vs 실제 tab', () => {
    render(<SiteNav current="estimates" />);
    expect(screen.getAllByRole('link', { name: '추정 실적 검증' })[0].getAttribute('href')).toMatch(/^\/deals\/estimates\/?$/);
  });
});

import { fireEvent } from '@testing-library/react';
describe('상장 트랙으로 나눠 보기', () => {
  const rs2 = [
    rec({ id: 'a', name: '아이에스티이', track: 'tech', dates: { listing: '2025-02-12' }, offer: { underwriters: ['KB증권'] } }),
    rec({ id: 'b', name: '나회사', track: 'general', dates: { listing: '2024-06-01' }, offer: { underwriters: ['KB증권'] } }),
  ];
  it('filters to 특례 or 일반 listings', () => {
    render(<EstimatesBoard records={rs2} data={data} asOf="2026-12-21" />);
    fireEvent.change(screen.getByLabelText('상장 트랙'), { target: { value: 'special' } });
    expect(screen.queryByText('나회사')).toBeNull();
    expect(screen.getByText('아이에스티이')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('상장 트랙'), { target: { value: 'general' } });
    expect(screen.queryByText('아이에스티이')).toBeNull();
    expect(screen.getByText('나회사')).toBeTruthy();
  });
});

describe('트랙 확인 안내', () => {
  it('says which companies have a confirmed track when one is picked', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    expect(screen.queryByTestId('track-note')).toBeNull();
    fireEvent.change(screen.getByLabelText('상장 트랙'), { target: { value: 'general' } });
    expect(screen.getByTestId('track-note').textContent).toContain('트랙을 확인한 회사만');
  });
});

describe('추정 실적 표의 트랙 칸', () => {
  it('shows each company track in its own column, 미확인 when not confirmed', () => {
    const rs3 = [
      rec({ id: 'a', name: '아이에스티이', track: 'tech', dates: { listing: '2025-02-12' }, offer: { underwriters: ['KB증권'] } }),
      rec({ id: 'b', name: '나회사', dates: { listing: '2024-06-01' }, offer: { underwriters: ['KB증권'] } }),
    ];
    render(<EstimatesBoard records={rs3} data={data} asOf="2026-12-21" />);
    const table = screen.getByText('아이에스티이').closest('table')!;
    expect([...table.querySelectorAll('thead th')].map(t => t.textContent)).toContain('트랙');
    const cell = (n: string) => screen.getByText(n).closest('tr')!.querySelector('[data-testid="est-track"]')!.textContent;
    expect(cell('아이에스티이')).toBe('기술특례');
    expect(cell('나회사')).toBe('미확인');
  });
});

describe('추정·실제 매출 연도', () => {
  it('writes the year beside the estimated and the actual figures, without a separate year column', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    const row = screen.getByTestId('es-a');
    const yr = (id: string) => row.querySelector(`[data-testid="${id}"]`)!.textContent!;
    expect(yr('est-rev')).toMatch(/20\d\d년 추정/);
    expect(yr('act-rev')).toMatch(/20\d\d년 실적/);
    expect(yr('est-rev').match(/20\d\d/)![0]).toBe(yr('act-rev').match(/20\d\d/)![0]);
    const table = row.closest('table')!;
    expect([...table.querySelectorAll('thead th')].map(t => t.textContent)).not.toContain('기준 연도');
  });
});

describe('대표주관 고르기 순서', () => {
  it('uses the shared broker order (Hangul first, English after)', () => {
    const src = require('node:fs').readFileSync('src/components/EstimatesBoard.tsx', 'utf-8') as string;
    expect(src).toContain('sortBrokerNames(');
    for (const f of ['HoldingsBoard', 'ListingsBoard', 'BrokerBoard', 'LeagueBoard']) expect(require('node:fs').readFileSync(`src/components/${f}.tsx`, 'utf-8')).toContain('sortBrokerNames(');
  });
});

describe('칸 이름 눌러 정렬', () => {
  const order = () => screen.getAllByTestId(/^es-[ab]$/).map(r => r.getAttribute('data-testid'));
  it('starts newest listing first and sorts by any column when its header is clicked, again to reverse', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    expect(order()).toEqual(['es-a', 'es-b']);
    const rev = screen.getByRole('button', { name: '매출 달성률' });
    fireEvent.click(rev);
    expect(order()).toEqual(['es-b', 'es-a']);   // 120% → 45%
    expect(rev.closest('th')!.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(rev);
    expect(order()).toEqual(['es-a', 'es-b']);
    fireEvent.click(screen.getByRole('button', { name: '회사' }));
    expect(order()).toEqual(['es-b', 'es-a']);   // 나회사 → 아이에스티이
    for (const n of ['상장일', '대표주관', '트랙', '추정 매출', '실제 매출', '추정 순이익', '실제 순이익', '순이익 달성률']) expect(screen.getByRole('button', { name: n })).toBeTruthy();
  });
});

describe('휴대폰에서 달성률이 바로 보인다', () => {
  it('the company cell carries the listing day, brokers and track, and those columns fold on phones', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    const row = screen.getByTestId('es-a');
    expect(within(row).getByTestId('es-meta').textContent).toMatch(/25\.2\.12.*KB/);
    expect(row.querySelectorAll('td[class*="phHide"]')).toHaveLength(3);
    const css = readFileSync('src/components/risks.module.css', 'utf-8');
    expect(css).toMatch(/@media \(max-width: 960px\) \{[^@]*\.phHide \{ display: none; \}/);
  });
  it('the listing-day sort stays reachable on phones', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />);
    const b = screen.getByRole('button', { name: '상장일로 정렬' }), first = () => screen.getAllByTestId(/^es-[ab]$/)[0].getAttribute('data-testid');
    expect(first()).toBe('es-a'); fireEvent.click(b); expect(first()).toBe('es-b');
  });
});

describe('추정 실적 표는 한 줄로 읽힌다', () => {
  it('no (참고) under the forecast, numbers share a baseline, the corner header stays above the names', () => {
    expect(readFileSync('src/components/EstimatesBoard.tsx', 'utf8')).not.toContain('(참고)');
    const css = readFileSync('src/components/risks.module.css', 'utf8');
    expect(css).toMatch(/\.est tbody td \{ vertical-align: baseline; \}/); expect(css).toMatch(/\.est thead tr > :first-child \{ z-index: 3; \}/);
    expect(readFileSync('src/components/brokers.module.css', 'utf8')).toMatch(/\.arrow \{ position: absolute; right: 100%;/);
  });
});

describe('흑자를 추정했는데 적자가 난 회사 (사용자 요청, 2026-12-28)', () => {
  it('달성률은 마이너스 비율이 아니라 적자로 적고, 달성하지 못한 것으로 센다', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-21" />); const row = screen.getByTestId('es-a');
    expect(row.textContent).toContain('적자'); expect(document.querySelector('main')!.textContent).not.toMatch(/-\d+%/); expect(screen.getByTestId('es-hit').textContent).toContain('50%');
  });
  it('엑셀과 대표주관별 중간값도 같다', () => {
    const rows = estimateRows(rs, data, r => r.offer.underwriters), [a] = estimateSheets({ rows, trackOf: () => '', brokers: [] }); expect(a.rows.find(r => r[0] === '아이에스티이')![13]).toBe('적자');
    const three = brokerAccuracy([rows[0], { ...rows[0], id: 'x' }, rows[1]]); expect(estimateSheets({ rows, trackOf: () => '', brokers: three })[1].rows[0][3]).toBe('적자');
  });
});

describe('회사명 검색 (사용자 요청, 2026-12-29)', () => {
  const box = () => screen.getByRole('searchbox', { name: '회사명 검색' }), names = () => [...document.querySelectorAll('tbody a[href*="/company/"]')].map(a => a.textContent);
  it('다른 조건과 상관없이 전체에서 찾고, 지우면 고른 조건으로 돌아간다', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-28" />);
    fireEvent.change(screen.getByRole('combobox', { name: '시작 연도' }), { target: { value: '2025' } }); expect(names()).toEqual(['아이에스티이']);
    fireEvent.change(box(), { target: { value: '나 회' } }); expect(names()).toEqual(['나회사']);
    fireEvent.change(box(), { target: { value: '' } }); expect(names()).toEqual(['아이에스티이']);
  });
  it('한 곳만 나오면 중간값이 아니라 그 회사의 달성률이고, 주관사별 표는 숨긴다', () => {
    const more = [...rs, rec({ id: 'c', name: '다회사', dates: { listing: '2024-07-01' }, offer: { underwriters: ['KB증권'] } })];
    render(<EstimatesBoard records={more} data={{ ...data, c: { ...data.b, rcept: 'r3' } }} asOf="2026-12-28" />); expect(screen.getByText(/대표주관별/)).toBeTruthy();
    fireEvent.change(box(), { target: { value: '나회사' } }); expect(screen.getByText('매출 달성률')).toBeTruthy(); expect(screen.queryByText('매출 달성률 중간값')).toBeNull();
    expect(screen.getByTestId('es-hit').textContent).not.toMatch(/%/); expect(screen.getByTestId('es-hit').textContent).toContain('달성'); expect(screen.queryByText(/대표주관별/)).toBeNull();
  });
  it('없으면 없다고 하고 어떤 회사가 있는지 알린다', () => {
    render(<EstimatesBoard records={rs} data={data} asOf="2026-12-28" />); fireEvent.change(box(), { target: { value: '삼성전자' } });
    expect(screen.getByText(/‘삼성전자’ 검색 결과가 없습니다/)).toBeTruthy();
  });
});
