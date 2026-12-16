// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { DisclosureSearch } from '@/components/DisclosureSearch';
import { SiteNav } from '@/components/SiteNav';

afterEach(cleanup);
const rows = [
  { recordId: 'a', company: '빅웨이브로보틱스', rceptNo: '20261214900462', date: '2026-12-14', title: '주주명부폐쇄기간또는기준일설정' },
  { recordId: 'a', company: '빅웨이브로보틱스', rceptNo: '20260918000412', date: '2026-09-18', title: '증권발행실적보고서' },
  { recordId: 'b', company: '스트라드비젼', rceptNo: '20260617000168', date: '2026-06-17', title: '[발행조건확정]증권신고서(지분증권)' },
];

describe('DisclosureSearch', () => {
  it('has a company search box and DART kind checkboxes, and lists filings newest first', () => {
    render(<DisclosureSearch rows={rows} asOf="2026-12-16" companies={2} />);
    expect(screen.getByRole('searchbox', { name: '회사명' })).toBeTruthy();
    for (const k of ['정기공시', '주요사항보고', '발행공시', '지분공시', '기타공시', '외부감사관련', '거래소공시', '공정위공시'])
      expect(screen.getByRole('checkbox', { name: k })).toBeTruthy();
    const items = screen.getAllByTestId('disclosure-row');
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByRole('link', { name: '주주명부폐쇄기간또는기준일설정' }).getAttribute('href')).toBe('https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261214900462');
    expect(within(items[0]).getByRole('link', { name: '빅웨이브로보틱스' }).getAttribute('href')).toMatch(/^\/company\/a\/?$/);
    expect(items[0].textContent).toContain('2026.12.14');
    expect(items[0].textContent).toContain('기타공시');
  });
  it('search and kind filters narrow the list', () => {
    render(<DisclosureSearch rows={rows} asOf="2026-12-16" companies={2} />);
    fireEvent.change(screen.getByRole('searchbox', { name: '회사명' }), { target: { value: '스트라드' } });
    expect(screen.getAllByTestId('disclosure-row')).toHaveLength(1);
    fireEvent.change(screen.getByRole('searchbox', { name: '회사명' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('checkbox', { name: '발행공시' }));
    expect(screen.getAllByTestId('disclosure-row')).toHaveLength(2);
  });
  it('no match → says so and offers DART itself', () => {
    render(<DisclosureSearch rows={rows} asOf="2026-12-16" companies={2} />);
    fireEvent.change(screen.getByRole('searchbox', { name: '회사명' }), { target: { value: '삼성전자' } });
    expect(screen.queryAllByTestId('disclosure-row')).toHaveLength(0);
    expect(screen.getByText(/이 사이트가 모으는 IPO 회사에 없음/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /DART에서 검색/ }).getAttribute('href')).toBe('https://dart.fss.or.kr/');
  });
  it('nav has a DART 공시 link', () => {
    render(<SiteNav current="disclosures" />);
    expect(screen.getByRole('link', { name: 'DART 공시' }).getAttribute('href')).toMatch(/^\/disclosures\/?$/);
  });
});
