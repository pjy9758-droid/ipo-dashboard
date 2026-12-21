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
    fireEvent.change(screen.getByLabelText('테마'), { target: { value: '로봇' } });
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
