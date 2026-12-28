// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { DisclosureSearch } from '@/components/DisclosureSearch';
import { SiteNav } from '@/components/SiteNav';
import { rolled } from '../helpers/rolled';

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
    expect(items[0].textContent).toContain('26.12.14');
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
  it('nav has a 공시 검색 link', () => {
    render(<SiteNav current="disclosures" />);
    expect(screen.getAllByRole('link', { name: '공시 검색' })[0].getAttribute('href')).toMatch(/^\/disclosures\/?$/);
  });
});

import { vi } from 'vitest';
import { waitFor } from '@testing-library/react';

describe('회사별 10년 공시', () => {
  it('offers matching companies, loads that company\'s file, and filters by year', async () => {
    const file = { name: '빅웨이브로보틱스', items: [['20261214900462', '주주명부폐쇄기간또는기준일설정'], ['20190320000111', '감사보고서제출'], ['20170102000222', '최대주주변경', '홍길동']] };
    const fetchMock = vi.fn(async (_url: string) => ({ ok: true, json: async () => file }));
    vi.stubGlobal('fetch', fetchMock);
    render(<DisclosureSearch rows={rows} asOf="2026-12-16" companies={2} history={[{ id: 'a', name: '빅웨이브로보틱스', n: 3 }, { id: 'c', name: '빅텐츠', n: 9 }]} />);
    fireEvent.change(screen.getByRole('searchbox', { name: '회사명' }), { target: { value: '빅웨이브' } });
    fireEvent.click(screen.getByRole('button', { name: /빅웨이브로보틱스 10년 공시/ }));
    await waitFor(() => expect(screen.getAllByTestId('disclosure-row')).toHaveLength(3));
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/disclosures\/a\.json$/);
    expect(screen.getByTestId('history-head').textContent).toContain('빅웨이브로보틱스 공시 3건');
    fireEvent.click(screen.getByRole('button', { name: '2017' }));
    expect(screen.getAllByTestId('disclosure-row')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: '최근 공시로' }));
    expect(screen.getAllByTestId('disclosure-row')).toHaveLength(2);   // 최근 1년 목록에서 '빅웨이브' 검색 결과
    vi.unstubAllGlobals();
  });
});

describe('공시 검색 범위 안내', () => {
  it('says IPO companies have 10 years and other listed companies 5 years', () => {
    render(<DisclosureSearch rows={[]} asOf="2026-12-21" companies={48} history={[{ id: 'a', name: '가', n: 1 }, { id: 'c1', name: '나', n: 1 }]} />);
    expect(rolled(/상장사 2곳은 검색하면 과거 공시\(IPO 회사 10년, 그 밖 5년\)/)).not.toEqual([]);
  });
});

describe('공시 구분은 앞에', () => {
  it('each row reads date, kind, company, title', () => {
    render(<DisclosureSearch rows={[{ recordId: 'a', company: '갑', rceptNo: '20261201000001', date: '2026-12-01', title: '분기보고서 (2026.09)' }]} asOf="2026-12-23" companies={1} />);
    expect([...screen.getByTestId('disclosure-row').children].map(x => x.textContent)).toEqual(['26.12.1', '정기공시', '갑', '분기보고서 (2026.09)']);
  });
});
