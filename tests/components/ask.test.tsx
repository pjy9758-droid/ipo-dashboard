// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { AskBoard } from '@/components/AskBoard';
import { SiteNav } from '@/components/SiteNav';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function stubFetch(answer: unknown, status = 200) {
  const f = vi.fn(async (url: string) => {
    if (String(url).endsWith('/chat-endpoint.json')) return new Response(JSON.stringify({ url: 'https://chat.example' }));
    return new Response(JSON.stringify(answer), { status });
  });
  vi.stubGlobal('fetch', f);
  return f;
}

describe('AI에게 묻기', () => {
  it('sends the question to the chat server and shows the answer with source links and visits left', async () => {
    const f = stubFetch({ answer: '로봇 딜은 2곳입니다.\n근거: 가로봇', sources: [{ id: 'a', name: '가로봇' }], left: 4 });
    render(<AskBoard filings={837} />);
    fireEvent.change(screen.getByLabelText('질문'), { target: { value: '로봇 IPO 몇 곳?' } });
    fireEvent.click(screen.getByRole('button', { name: '묻기' }));
    await waitFor(() => expect(screen.getByTestId('ask-answer').textContent).toContain('로봇 딜은 2곳입니다.'));
    expect(f).toHaveBeenCalledWith('https://chat.example', expect.objectContaining({ method: 'POST' }));
    expect(screen.getByRole('link', { name: '가로봇' }).getAttribute('href')).toMatch(/\/company\/a\/?$/);
    expect(screen.getByTestId('ask-left').textContent).toContain('4');
  });
  it('shows the limit message from the server', async () => {
    stubFetch({ error: '질문은 하루 5번까지입니다.' }, 429);
    render(<AskBoard filings={837} />);
    fireEvent.change(screen.getByLabelText('질문'), { target: { value: '아무 질문' } });
    fireEvent.click(screen.getByRole('button', { name: '묻기' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('하루 5번'));
  });
  it('says it is AI, uses public data only and is not investment advice', () => {
    stubFetch({});
    render(<AskBoard filings={837} years={[2016, 2026]} />);
    const note = screen.getByTestId('ask-note').textContent!;
    expect(note).toContain('미리 수집한 2016~2026년 증권신고서 837건의 데이터를 확인해서 답변을 작성합니다');
    expect(note).toMatch(/AI/); expect(note).toContain('투자 권유 아님'); expect(note).toContain('하루 3번까지');
  });
  it('has no separate paragraph about the limits (the note already says three a day)', () => {
    render(<AskBoard filings={837} years={[2016, 2026]} />);
    expect(screen.queryByTestId('ask-limits')).toBeNull();
    expect(screen.getByTestId('ask-note').textContent).toContain('하루 3번');
  });
  it('the top menu has an AI에게 묻기 link', () => {
    render(<SiteNav current="ask" />);
    for (const a of screen.getAllByRole('link', { name: 'AI에게 묻기' })) expect(a.getAttribute('href')).toMatch(/^\/ask\/?$/);
  });
});

describe('예시 질문 look like examples', () => {
  it('groups sample questions under a 예시 질문 label as buttons', () => {
    stubFetch({});
    render(<AskBoard filings={837} />);
    const box = screen.getByRole('group', { name: '예시 질문' });
    expect(box.querySelectorAll('button').length).toBe(3);
  });
});

describe('AI에게 묻기 title', () => {
  it('the page heading is AI에게 묻기', () => {
    stubFetch({});
    render(<AskBoard filings={837} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('AI에게 묻기');
  });
});

describe('질문 칸 안내', () => {
  it('the box placeholder does not repeat an example question', () => {
    stubFetch({});
    render(<AskBoard filings={837} />);
    expect(screen.getByLabelText('질문').getAttribute('placeholder')).toBe('질문을 입력하세요');
  });
});

describe('브라우저 기록과 봇 확인', () => {
  it('sends the same browser id every time (kept in localStorage)', async () => {
    localStorage.clear();
    const f = stubFetch({ answer: 'ok' });
    render(<AskBoard filings={837} />);
    fireEvent.change(screen.getByLabelText('질문'), { target: { value: '로봇 IPO 몇 곳?' } });
    fireEvent.click(screen.getByRole('button', { name: '묻기' }));
    await waitFor(() => expect(screen.getByTestId('ask-answer')).toBeTruthy());
    const body = JSON.parse(String((f.mock.calls.find(c => c[0] === 'https://chat.example') as unknown as [string, RequestInit])[1].body));
    expect(body.cid).toMatch(/^[a-z0-9-]{8,64}$/i);
    expect(localStorage.getItem('ask-id')).toBe(body.cid);
  });
  it('shows the bot check box when the server has a site key', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => String(url).endsWith('/chat-endpoint.json')
      ? new Response(JSON.stringify({ url: 'https://chat.example', turnstile: 'site-key-1' })) : new Response('{}')));
    render(<AskBoard filings={837} />);
    await waitFor(() => expect(screen.getByTestId('bot-check').getAttribute('data-sitekey')).toBe('site-key-1'));
  });
});

describe('봇 확인은 필요할 때만 보인다', () => {
  it('renders Turnstile with interaction-only appearance', async () => {
    const render1 = vi.fn(() => 'w1');
    vi.stubGlobal('turnstile', { render: render1, reset: vi.fn() });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => String(url).endsWith('/chat-endpoint.json')
      ? new Response(JSON.stringify({ url: 'https://chat.example', turnstile: 'site-key-1' })) : new Response('{}')));
    render(<AskBoard filings={837} />);
    await waitFor(() => expect(render1).toHaveBeenCalled());
    expect((render1.mock.calls[0] as unknown as [HTMLElement, Record<string, unknown>])[1]).toMatchObject({ sitekey: 'site-key-1', appearance: 'interaction-only' });
  });
});

describe('답을 기다리는 동안', () => {
  it('a spinner turns from pressing 묻기 until the answer (or an error) comes', async () => {
    let done: (v: unknown) => void = () => {};
    vi.stubGlobal('fetch', vi.fn((u: string) => String(u).endsWith('chat-endpoint.json') ? Promise.resolve({ ok: true, json: async () => ({ url: 'https://w.example/' }) }) : new Promise(r => { done = r; })));
    render(<AskBoard filings={1} />); expect(screen.queryByTestId('ask-spinner')).toBeNull();
    fireEvent.change(screen.getByLabelText('질문'), { target: { value: '로봇 테마 알려 줘' } }); fireEvent.click(screen.getByRole('button', { name: '묻기' }));
    expect(screen.getByTestId('ask-spinner')).toBeTruthy(); expect(screen.getByRole('status').textContent).toContain('자료를 찾고 있습니다');
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2)); expect(screen.getByTestId('ask-spinner')).toBeTruthy();
    done({ json: async () => ({ answer: '답' }) }); await screen.findByTestId('ask-answer'); expect(screen.queryByTestId('ask-spinner')).toBeNull();
  });
});
