// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { SiteFooter } from '@/components/SiteFooter';

afterEach(cleanup);
describe('SiteFooter (유의사항)', () => {
  it('states sources, not investment advice, estimates, update time and where to check originals', () => {
    render(<SiteFooter updatedAt="2026-12-17T22:04:00Z" />);
    const f = screen.getByRole('contentinfo');
    const t = f.textContent!;
    expect(screen.getByRole('heading', { name: '유의사항' })).toBeTruthy();
    expect(t).toContain('DART'); expect(t).toContain('KIND'); expect(t).toContain('KRX');
    expect(t).toContain('투자 권유가 아닙니다');
    expect(t).toContain('추정');
    expect(t).toContain('26.12.18 07:04');       // KST
    expect(t).toContain('평일 하루 4번(오전 7시, 낮 12시, 오후 4시, 오후 7시), 주말 2번(오전 7시, 오후 7시) 갱신');
    expect(screen.getByRole('link', { name: 'DART 전자공시' }).getAttribute('href')).toBe('https://dart.fss.or.kr');
    expect(screen.getByRole('link', { name: 'KIND' }).getAttribute('href')).toBe('https://kind.krx.co.kr');
  });
  it('opens with a plain warning that values can be wrong, with the originals to check', () => {
    render(<SiteFooter />); const li = screen.getByRole('contentinfo').querySelector('li')!;
    expect(li.textContent).toBe('AI로 자동으로 모으고 공시 원문과 여러 차례 대조해 검증했습니다. 그래도 틀린 값이 있을 수 있으니 투자 전에 원문을 확인하십시오: DART 전자공시, KIND');
    expect(li.querySelector('b')).toBeTruthy(); expect(screen.getAllByRole('link', { name: 'KIND' })).toHaveLength(1);
  });
  it('says the data has not been collected yet when there is no update time', () => {
    render(<SiteFooter />);
    expect(screen.getByRole('contentinfo').textContent).toContain('수집 전');
  });
});

describe('footer admin link', () => {
  afterEach(cleanup);
  it('has a small 관리 link to the admin page', () => {
    render(<SiteFooter updatedAt="2026-12-18T00:00:00Z" />);
    expect(screen.getByRole('link', { name: '관리' }).getAttribute('href')).toMatch(/^\/admin\/?$/);
  });
});

describe('visit count in the footer', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetChatEndpoint(); });
  const server = (body: unknown) => { resetChatEndpoint(); vi.stubGlobal('fetch', vi.fn(async (u: string) => new Response(JSON.stringify(u.endsWith('chat-endpoint.json') ? { url: 'https://w' } : u === 'https://w/visits/count' ? body : { n: 0 })))); };
  it('shows today and total visits, read live, as bare numbers in brackets after the 관리 link', async () => {
    server({ today: 12, total: 3456 });
    const { container } = render(<SiteFooter updatedAt="2026-12-18T00:00:00Z" />);
    await waitFor(() => expect(container.querySelector('[data-testid="visits"]')!.textContent).toBe('(12) (3,456)')); expect(container.querySelector('[data-testid="visits"]')!.previousElementSibling!.textContent).toBe('관리');
  });
  it('shows nothing when the server gives no count', async () => {
    server({ error: 'off' });
    const { container } = render(<SiteFooter updatedAt="2026-12-18T00:00:00Z" />);
    await new Promise(r => setTimeout(r, 30));
    expect(container.querySelector('[data-testid="visits"]')).toBeNull();
  });
});

import { fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { resetChatEndpoint } from '@/lib/chat-endpoint';
describe('오류 제보와 관리 표시', () => {
  afterEach(() => { vi.unstubAllGlobals(); resetChatEndpoint(); });
  const stub = (unread: number, sent: unknown[] = []) => { resetChatEndpoint(); return vi.stubGlobal('fetch', vi.fn(async (u: string, o?: RequestInit) => {
    if (u.endsWith('chat-endpoint.json')) return new Response(JSON.stringify({ url: 'https://w.example' }));
    if (u === 'https://w.example/reports/unread') return new Response(JSON.stringify({ n: unread }));
    if (u === 'https://w.example/report') { sent.push(JSON.parse(String(o?.body))); return new Response(JSON.stringify({ ok: true })); }
    return new Response('{}', { status: 404 });
  })); };
  it('sends a report with the page it came from', async () => {
    const sent: { text: string; page: string }[] = [];
    stub(0, sent);
    render(<SiteFooter />);
    fireEvent.click(screen.getByRole('button', { name: '오류 제보·건의사항' }));
    fireEvent.change(screen.getByLabelText('제보 내용'), { target: { value: '상장일이 틀립니다' } });
    fireEvent.click(screen.getByRole('button', { name: '보내기' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('보냈습니다'));
    expect(sent[0]).toMatchObject({ text: '상장일이 틀립니다', page: '/' });
  });
  it('the 관리 link turns dark and bold when an unread report waits', async () => {
    stub(2);
    render(<SiteFooter />);
    const a = screen.getByRole('link', { name: '관리' });
    await waitFor(() => expect(a.getAttribute('data-new')).toBe(''));
  });
  it('stays quiet when nothing is unread', async () => {
    stub(0);
    render(<SiteFooter />);
    await new Promise(r => setTimeout(r, 20));
    expect(screen.getByRole('link', { name: '관리' }).getAttribute('data-new')).toBeNull();
  });
});

describe('무단 복제 금지', () => {
  it('forbids copying what this site made, without claiming the public filings themselves', () => {
    render(<SiteFooter />);
    const li = screen.getByText(/무단으로 복제/);
    expect(li.textContent).toBe('이 사이트가 정리하고 계산한 자료와 화면을 무단으로 복제하거나 자동으로 수집해 다시 게시하는 것을 금합니다. DART, KIND, KRX의 공시 원문은 해당하지 않습니다.');
  });
});
