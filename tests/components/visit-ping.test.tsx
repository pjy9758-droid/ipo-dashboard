// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, waitFor } from '@testing-library/react';
let path = '/';
vi.mock('next/navigation', () => ({ usePathname: () => path }));
vi.mock('@/lib/chat-endpoint', () => ({ chatEndpoint: async () => 'https://w' }));
import { VisitPing } from '@/components/VisitPing';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); history.replaceState(null, '', '/'); path = '/'; });

describe('방문 알림', () => {
  it('sends one count per page, marks only the first of the day, and sends nothing that identifies the visitor', async () => {
    const f = vi.fn(async (_u: string, _o: RequestInit) => new Response('{}')); vi.stubGlobal('fetch', f);
    const v = render(<VisitPing host="localhost" />); await waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    path = '/company/a-1/'; v.rerender(<VisitPing host="localhost" />); await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
    expect(f.mock.calls.map(c => [c[0], c[1].body])).toEqual([
      ['https://w/visit', '{"first":true,"path":"/","device":"desktop","from":"직접 또는 알 수 없음"}'], ['https://w/visit', '{"first":false,"path":"/company/","device":"desktop"}']]);
  });
  it('tells where a visit came from once per tab, and takes the mark off the address so it is not passed on', async () => {
    const f = vi.fn(async (_u: string, _o: RequestInit) => new Response('{}')); vi.stubGlobal('fetch', f); history.replaceState(null, '', '/?from=단톡방&q=1');
    render(<VisitPing host="localhost" />); await waitFor(() => expect(f).toHaveBeenCalledTimes(1)); cleanup(); expect(location.search).toBe('?q=1');
    render(<VisitPing host="localhost" />); await waitFor(() => expect(f).toHaveBeenCalledTimes(2));   // 같은 탭에서 다시 연 화면
    expect(f.mock.calls.map(c => JSON.parse(c[1].body as string).from)).toEqual(['링크: 단톡방', undefined]);
  });
  it('does not count a browser driven by a program, such as our own checks', async () => {
    const f = vi.fn(async () => new Response('{}')); vi.stubGlobal('fetch', f); Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
    render(<VisitPing host="localhost" />); await new Promise(r => setTimeout(r, 30)); delete (navigator as { webdriver?: boolean }).webdriver; expect(f).not.toHaveBeenCalled();
  });
  it('does not count the admin page or other hosts', async () => {
    const f = vi.fn(async () => new Response('{}')); vi.stubGlobal('fetch', f);
    path = '/admin/'; render(<VisitPing host="localhost" />); path = '/'; render(<VisitPing />);
    await new Promise(r => setTimeout(r, 30)); expect(f).not.toHaveBeenCalled();
  });
});
