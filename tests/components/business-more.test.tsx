// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { CompanyDetail } from '@/components/CompanyDetail';
import { rec } from '../helpers/record';

afterEach(cleanup);
const biz = { no: '20261211000519', at: '2026-12-26', list: [{ k: '냉장 샐러드', d: '저온살균 샐러드를 만든다.', s: '59.47%' }, { k: '젤리', d: '젤리를 만든다.', s: '0.0%' }] };
const brief = { rcept: '1', at: '2026-12-19', model: 'm', summary: '식품 회사이다.', summaryOk: true, valuation: '', valuationOk: false, risks: [], themes: [], amendment: { changed: false, items: [], note: '' } };
const r = rec({ id: 'm', name: '엠디에스' });
describe('사업 내용 자세히', () => {
  it('is folded under the summary; opening it gives each business by keyword with its share', () => {
    render(<CompanyDetail record={r} today="2026-12-26" brief={brief} biz={biz} />);
    const box = screen.getByTestId('biz') as HTMLDetailsElement; expect(box.open).toBe(false); expect(screen.getByTestId('ai-brief').contains(box)).toBe(true);
    expect(box.querySelector('summary')!.textContent).toBe('사업 내용 자세히');
    expect([...box.querySelectorAll('dt')].map(x => x.textContent)).toEqual(['냉장 샐러드매출 비중 59.47%', '젤리']); expect(box.querySelectorAll('dd')).toHaveLength(2);
    expect(box.querySelector('a')!.getAttribute('href')).toContain('20261211000519');
  });
  it('also sits under the plain summary of companies without an AI summary, and is absent without data', () => {
    const { unmount } = render(<CompanyDetail record={r} today="2026-12-26" biz={biz} />); expect(screen.getByTestId('summary').contains(screen.getByTestId('biz'))).toBe(true); unmount();
    render(<CompanyDetail record={r} today="2026-12-26" biz={{ ...biz, list: [] }} />); expect(screen.queryByTestId('biz')).toBeNull();
  });
});
