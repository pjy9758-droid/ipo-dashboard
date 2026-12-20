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

describe('보도자료 attached to each issue', () => {
  const issue = { ...POLICY_ISSUES[0], id: 'x', press: ['88071'] };
  const other = { ...POLICY_ISSUES[1], id: 'y', press: undefined };
  const press = [{ org: '금융위' as const, title: '코너스톤투자자 제도 시행령 의결', url: 'https://www.fsc.go.kr/no010101/88071', date: '2026-11-03',
    files: [{ name: '261103(보도자료) 코너스톤.hwpx', url: 'https://www.fsc.go.kr/comm/getFile?upperNo=88071&fileNo=1' },
      { name: '261103(보도자료) 코너스톤.pdf', url: 'https://www.fsc.go.kr/comm/getFile?upperNo=88071&fileNo=2' }] }];
  it('no separate press list at the top', () => {
    render(<PolicyBoard issues={[issue, other]} news={[]} press={press} />);
    expect(screen.queryByTestId('press')).toBeNull();
  });
  it('an issue shows one attachment of its press release, PDF first', () => {
    render(<PolicyBoard issues={[issue, other]} news={[]} press={press} />);
    const att = within(screen.getByTestId('issue-x')).getByTestId('press-file');
    expect(att.getAttribute('href')).toMatch(/fileNo=2$/);
    expect(att.textContent).toContain('금융위 보도자료');
    expect(att.textContent).toContain('PDF');
    expect(att.getAttribute('title')).toContain('2026.11.03');
    expect(within(screen.getByTestId('issue-x')).getAllByTestId('press-file')).toHaveLength(1);
    expect(within(screen.getByTestId('issue-y')).queryByTestId('press-file')).toBeNull();
  });
  it('press not collected yet → links the release page', () => {
    render(<PolicyBoard issues={[issue]} news={[]} press={[]} />);
    expect(within(screen.getByTestId('issue-x')).getByTestId('press-file').getAttribute('href')).toBe('https://www.fsc.go.kr/no010101/88071');
  });
  it('mapped releases exist for the FSC issues', () => {
    const ids = POLICY_ISSUES.flatMap(i => i.press ?? []);
    expect(ids).toEqual(expect.arrayContaining(['88071', '87456', '86875', '83895']));
  });
});

describe('policy title is short', () => {
  it('reads 제도 변화 N건 · 시행 중 M건', () => {
    render(<PolicyBoard issues={POLICY_ISSUES} news={[]} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^제도 변화 \d+건, 시행 중 \d+건$/);
  });
});

describe('영향 대상 필터 상태', () => {
  it('전체 is pressed by default and released when a target is picked', () => {
    render(<PolicyBoard issues={POLICY_ISSUES} news={[]} />);
    const all = screen.getByRole('button', { name: '전체' });
    expect(all.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '발행사' }));
    expect(all.getAttribute('aria-pressed')).toBe('false');
  });
});
