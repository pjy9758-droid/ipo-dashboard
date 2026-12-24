// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';
import { FloatBox } from '@/components/FloatBox';
import type { FloatEntry } from '@/lib/float';
const e: FloatEntry = { no: '20260101000001', total: 1000, src: 'holders', steps: [{ m: 0, n: 300 }, { m: 1, n: 500 }, { m: 30, n: 1000 }], who: { '1': { '기존 주주': 200 }, '30': { '최대주주 등': 500 } }, inst: { lock: { '3m': 50 } } };

afterEach(cleanup);
describe('유통가능물량과 보호예수', () => {
  it('shows when, how many, the running share and whose shares', () => {
    render(<FloatBox entry={e} listing="2026-01-30" today="2026-02-10" />);
    const rows = screen.getAllByTestId('float-row').map(r => [...r.children].map(c => c.textContent));
    expect(rows[0]).toEqual(['상장일', '26.1.30', '250주', '25.0%250주', '바로 팔 수 있는 주식']);
    expect(rows[1]).toEqual(['1개월', '26.2.28D-18', '200주', '45.0%450주', '기존 주주']);
    expect(rows[2][4]).toBe('기관 확약'); expect(rows[3].slice(0, 2)).toEqual(['2년 6개월', '28.7.30D-901']);
    expect(screen.getByTestId('float').textContent).toContain('상장예정주식 1,000주');
    expect(within(screen.getByTestId('float')).getByRole('link', { name: '증권신고서' }).getAttribute('href')).toContain('20260101000001');
  });
  it('says 미정 for dates before the listing day is known, and that institutional lock-ups are not in yet', () => {
    render(<FloatBox entry={{ ...e, inst: undefined }} today="2026-02-10" />);
    expect(screen.getAllByTestId('float-row')[1].children[1].textContent).toBe('상장일 미정'); expect(screen.getByTestId('float').textContent).toContain('기관 확약분은 배정 결과가 공시되면 반영');
  });
  it('says so when the institutional allotment could not be read, or was zero', () => {
    const { unmount } = render(<FloatBox entry={{ ...e, inst: { no: '9' } }} today="2026-02-10" />); expect(screen.getByTestId('float').textContent).toContain('기관 확약분은 미확인'); unmount();
    render(<FloatBox entry={{ ...e, inst: { no: '9', lock: {} } }} today="2026-02-10" />); expect(screen.getByTestId('float').textContent).toContain('기관 확약 배정 없음');
  });
  it('says 미확인 when the table could not be read', () => {
    render(<FloatBox filing="https://dart/x" today="2026-02-10" />); expect(screen.getByTestId('float').textContent).toContain('미확인'); expect(screen.queryAllByTestId('float-row')).toHaveLength(0);
  });
  it('tells how many shares have no known release date', () => { render(<FloatBox entry={{ ...e, left: 77 }} today="2026-02-10" />); expect(screen.getByTestId('float').textContent).toContain('77주는 풀리는 시점 미확인'); });
});
