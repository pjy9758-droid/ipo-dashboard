// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { PolicyBoard } from '@/components/PolicyBoard';
import { POLICY_ISSUES } from '@/lib/policy-issues';

afterEach(cleanup);

describe('policy issues data', () => {
  it('every issue has a date, summary points, an IPO impact and at least one source', () => {
    expect(POLICY_ISSUES.length).toBeGreaterThanOrEqual(5);
    for (const i of POLICY_ISSUES) {
      expect(i.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(i.points.length).toBeGreaterThan(0);
      expect(i.impact.length).toBeGreaterThan(0);
      expect(i.sources.length).toBeGreaterThan(0);
      for (const s of i.sources) expect(s.url).toMatch(/^https:\/\//);
    }
  });
  it('is newest first', () => {
    const d = POLICY_ISSUES.map(i => i.date);
    expect([...d].sort().reverse()).toEqual(d);
  });
});

describe('PolicyBoard', () => {
  const news = [{ title: '금융위, IPO 제도 개선', source: '연합뉴스', url: 'https://example.com/a', published: '2026-12-10T00:00:00Z' }];
  it('shows each issue with its summary and sources', () => {
    render(<PolicyBoard issues={POLICY_ISSUES} news={news} />);
    const first = screen.getByTestId(`issue-${POLICY_ISSUES[0].id}`);
    expect(within(first).getByText(POLICY_ISSUES[0].title)).toBeTruthy();
    expect(within(first).getByText(POLICY_ISSUES[0].points[0])).toBeTruthy();
    expect(within(first).getAllByRole('link').length).toBeGreaterThanOrEqual(POLICY_ISSUES[0].sources.length);
  });
  it('filters issues by who it hits', () => {
    render(<PolicyBoard issues={POLICY_ISSUES} news={news} />);
    fireEvent.click(screen.getByRole('button', { name: '주관사' }));
    for (const el of screen.getAllByTestId(/^issue-/)) expect(el.getAttribute('data-targets')).toContain('주관사');
  });
  it('lists recent regulator news, or says there is none', () => {
    render(<PolicyBoard issues={POLICY_ISSUES} news={news} />);
    expect(within(screen.getByTestId('policy-news')).getByRole('link', { name: /IPO 제도 개선/ })).toBeTruthy();
    cleanup();
    render(<PolicyBoard issues={POLICY_ISSUES} news={[]} />);
    expect(screen.getByTestId('policy-news').textContent).toContain('최근 30일 관련 보도 없음');
  });
});

describe('보도자료 section', () => {
  const press = [{ org: '금융위' as const, title: '코너스톤투자자 제도 도입 자본시장법 개정안 통과', url: 'https://www.fsc.go.kr/no010101/1', date: '2026-12-01',
    files: [{ name: '261201(보도자료) 코너스톤.pdf', url: 'https://www.fsc.go.kr/comm/getFile?srvcId=BBSTY1&upperNo=1&fileTy=ATTACH&fileNo=2' },
      { name: '261201(보도자료) 코너스톤.hwpx', url: 'https://www.fsc.go.kr/comm/getFile?srvcId=BBSTY1&upperNo=1&fileTy=ATTACH&fileNo=1' }] }];
  it('lists regulator press releases first, with links to the release and its attachments', () => {
    render(<PolicyBoard issues={POLICY_ISSUES} news={[]} press={press} />);
    const sec = screen.getByTestId('press');
    expect(sec.compareDocumentPosition(screen.getByTestId(`issue-${POLICY_ISSUES[0].id}`)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(sec).getByRole('link', { name: /코너스톤투자자 제도 도입/ }).getAttribute('href')).toBe('https://www.fsc.go.kr/no010101/1');
    expect(within(sec).getByRole('link', { name: 'PDF' }).getAttribute('href')).toMatch(/fileNo=2$/);
    expect(within(sec).getByRole('link', { name: 'HWP' }).getAttribute('href')).toMatch(/fileNo=1$/);
    expect(sec.textContent).toContain('2026.12.01');
  });
  it('says so when nothing has been collected yet', () => {
    render(<PolicyBoard issues={POLICY_ISSUES} news={[]} press={[]} />);
    expect(screen.getByTestId('press').textContent).toContain('수집 전');
  });
});
