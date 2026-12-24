// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { act, render, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resetChatEndpoint } from '@/lib/chat-endpoint';
import { ShibaWalker } from '@/components/ShibaWalker';
import { todayKst } from '@/lib/dates';
import { ShibaRun, view } from '@/components/ShibaRun';

let frames: FrameRequestCallback[] = [], clock = 0, calls: { u: string; body?: string }[] = [];
const tick = (seconds: number) => { for (let i = 0; i < seconds * 30; i++) { clock += 1000 / 30; const f = frames; frames = []; act(() => f.forEach(x => x(clock))); } };
/** 끝날 때까지 돌린다. 장애물이 무작위라 가끔 9초도 넘게 버틴다: 몇 초로 정해 두면 드물게 틀리고, 그때마다 자료 배포까지 막힌다 */
const untilOver = () => { for (let i = 0; i < 60 && !screen.queryByTestId('run-over'); i++) tick(1); };
beforeEach(() => {
  frames = []; clock = 0; calls = []; resetChatEndpoint(); localStorage.clear();
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f)); vi.stubGlobal('cancelAnimationFrame', () => { frames = []; });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('fetch', async (u: string, o?: { body?: string }) => { calls.push({ u, body: o?.body }); return new Response(JSON.stringify(u.includes('chat-endpoint') ? { url: 'https://w' } : o?.body ? { rank: 5, total: 37, best: 230, top: 412 } : { top: 412, total: 36 })); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('시바 장애물 넘기 화면', () => {
  it('after a jump the bubble beside the Shiba also has the way in, under the height and rank', () => {
    const { container } = render(<ShibaWalker />);
    expect(screen.queryByRole('button', { name: '시바 장애물 넘기', hidden: true })).toBeNull();   // 아는 사람만: 눌러야 나온다
    fireEvent.click(container.querySelector('[data-testid="shiba-hop"]')!);
    const go = screen.getByRole('button', { name: '시바 장애물 넘기', hidden: true });
    expect(go.textContent).toBe('🚧'); expect(go.previousElementSibling!.textContent).toMatch(/^[\d.]+cm$/); expect(go.parentElement!.children).toHaveLength(2);   // 뛴 높이와 같은 줄에 장애물 모양만
    expect(container.querySelector('[data-testid="shiba-tip"]')!.parentElement!.contains(go)).toBe(true);
    fireEvent.click(go);
    const box = screen.getByRole('dialog', { name: '시바 장애물 넘기' });
    expect(container.contains(box)).toBe(true); expect(box.closest('[aria-hidden]')).toBeNull();   // 따로 창을 띄우지 않고 바닥 띠에서 그대로 한다
    expect(container.querySelector('[data-testid="shiba-walker"]')!.getAttribute('data-away')).toBe('1');   // 바닥의 시바는 놀이판으로 갔다
    fireEvent.click(screen.getByRole('button', { name: '닫기' })); expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.querySelector('[data-testid="shiba-walker"]')!.getAttribute('data-away')).toBeNull();
  });
  it('the Shiba walks quickly to the starting point and waits there; taps on the way do nothing', () => {
    render(<ShibaRun from={900} onClose={() => {}} />);
    tick(0.2); expect(screen.queryByRole('button', { name: '시작하기' })).toBeNull();
    fireEvent.keyDown(window, { code: 'Space' }); tick(2.5);
    expect(screen.getByRole('button', { name: '시작하기' })).toBeTruthy(); expect(screen.getByTestId('run-score').textContent).toBe('0점');
  });
  it('starts only with 시작하기, then a tap on the board jumps; ends at a stamp with the score, my best and my rank, and can start again', async () => {
    render(<ShibaRun onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('오늘 1위 412점')).toBeTruthy());
    tick(8); expect(screen.queryByText('다시 하기')).toBeNull(); expect(screen.getByTestId('run-score').textContent).toBe('0점');
    const board = screen.getByTestId('run-board'); fireEvent.pointerDown(board); fireEvent.keyDown(window, { code: 'Space' }); tick(1);
    expect(screen.getByTestId('run-score').textContent).toBe('0점');   // 버튼 말고는 시작되지 않는다
    fireEvent.click(screen.getByRole('button', { name: '시작하기' })); expect(screen.queryByRole('button', { name: '시작하기' })).toBeNull();
    tick(0.5); expect(board.getAttribute('data-air')).toBeNull(); fireEvent.pointerDown(board); tick(0.2); expect(board.getAttribute('data-air')).toBe('1');
    untilOver();
    await waitFor(() => expect(screen.getByTestId('run-over').textContent).toMatch(/((미승인|철회) 도장에 걸렸습니다|승인 도장을 놓쳤습니다)\d+점오늘 내 최고 230점오늘 37명 중 5위다시 하기/));
    const sent = calls.filter(c => c.body); expect(sent).toHaveLength(1); expect(sent[0].u).toBe('https://w/shiba/run'); expect(JSON.parse(sent[0].body!).ms).toBeGreaterThan(1000);
    fireEvent.click(screen.getByText('다시 하기')); expect(screen.queryByTestId('run-over')).toBeNull();
  });
  it('a tap anywhere on the page jumps, but the close button does not', () => {
    render(<ShibaRun onClose={() => {}} />); tick(3); fireEvent.click(screen.getByRole('button', { name: '시작하기' })); tick(0.2);
    const board = screen.getByTestId('run-board'), air = () => { tick(0.15); return board.getAttribute('data-air'); };
    fireEvent.pointerDown(screen.getByRole('button', { name: '닫기' })); expect(air()).toBeNull();
    fireEvent.pointerDown(screen.getByTestId('run-page')); expect(air()).toBe('1');
  });
  it('shows the same distance ahead on every screen, with the course in the middle of a wide one', () => {
    expect(view(390)).toMatchObject({ left: 0 }); expect(view(390).k * 480).toBeCloseTo(390);
    const pc = view(1280); expect((pc.left + 240) * pc.k).toBeCloseTo(640); expect(pc.k * 62).toBeCloseTo(70.5, 0);   // 시바 크기는 걷던 때와 같다
  });
  it('touch phones are told to tap, even those that report a mouse-like pointer', () => { expect(readFileSync('src/components/shibarun.module.css', 'utf-8')).toMatch(/@media \(hover: none\), \(pointer: coarse\)/); });
  it('closes with Escape', () => { const close = vi.fn(); render(<ShibaRun onClose={close} />); fireEvent.keyDown(window, { code: 'Escape' }); expect(close).toHaveBeenCalled(); });
  it('the worker has the address the page calls', () => { expect(readFileSync('worker/src/index.ts', 'utf-8')).toContain("path === '/shiba/run'"); });
});

describe('장애물 넘기 1~3위 왕관', () => {
  const crowns = (c: HTMLElement) => ['shiba-crown', 'shiba-crown-run'].map(k => c.querySelector(`[data-testid="${k}"]`)!.getAttribute('data-on'));
  const reply = (rank: number) => vi.stubGlobal('fetch', async (u: string, o?: { body?: string }) => new Response(JSON.stringify(u.includes('chat-endpoint') ? { url: 'https://w' } : o?.body ? { rank, total: 9, best: 230, top: 412 } : { top: 412, total: 8 })));
  const playOnce = async (c: HTMLElement) => {
    fireEvent.click(c.querySelector('[data-testid="shiba-hop"]')!); fireEvent.click(screen.getByRole('button', { name: '시바 장애물 넘기', hidden: true }));
    tick(3); fireEvent.click(screen.getByRole('button', { name: '시작하기' })); untilOver(); await waitFor(() => expect(screen.getByTestId('run-over').textContent).toContain('위'));
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
  };
  it('adds a second crown above the height-jump one, and keeps it on the next page', async () => {
    localStorage.setItem('shiba-crown', `${todayKst()} 1`); reply(2);
    const a = render(<ShibaWalker />).container; expect(crowns(a)).toEqual(['1', null]);
    await playOnce(a); expect(crowns(a)[1]).toBe('2'); cleanup();
    expect(crowns(render(<ShibaWalker />).container)[1]).toBe('2');
  });
  it('none from 4th place, and yesterday\'s is gone', async () => {
    localStorage.setItem('shiba-crown-run', '2020-01-01 1'); reply(4);
    const c = render(<ShibaWalker />).container; expect(crowns(c)[1]).toBeNull(); await playOnce(c); expect(crowns(c)[1]).toBeNull();
  });
  it('sits higher only when there is a crown below it', () => {
    localStorage.setItem('shiba-crown-run', `${todayKst()} 3`);
    const one = render(<ShibaWalker />).container; expect(one.querySelector('[data-testid="shiba-crown-run"]')!.getAttribute('data-up')).toBeNull(); cleanup();
    localStorage.setItem('shiba-crown', `${todayKst()} 1`);
    const two = render(<ShibaWalker />).container; expect(two.querySelector('[data-testid="shiba-crown-run"]')!.getAttribute('data-up')).toBe('1');
  });
});

describe('1위 한마디', () => {
  const server = (rank: number, say?: string, reply: [number, object] = [200, { say: '덤벼라' }]) => { calls = []; resetChatEndpoint(); vi.stubGlobal('fetch', async (u: string, o?: { body?: string }) => { calls.push({ u, body: o?.body });
    return u.endsWith('/say') ? new Response(JSON.stringify(reply[1]), { status: reply[0] }) : new Response(JSON.stringify(u.includes('chat-endpoint') ? { url: 'https://w' } : o?.body ? { rank, total: 9, best: 230, top: 230, say } : { top: 412, say })); }); };
  const over = async () => { tick(3); fireEvent.click(screen.getByRole('button', { name: '시작하기' })); untilOver(); await waitFor(() => expect(screen.getByTestId('run-over').textContent).toContain('9명 중')); };
  it('is shown to everyone before the start and after a run', async () => {
    server(5, '시바는 내가 지킨다'); render(<ShibaRun onClose={() => {}} />); tick(3);
    await waitFor(() => expect(screen.getByTestId('run-say').textContent).toBe('1위 한마디 “시바는 내가 지킨다”'));
    await over(); expect(within(screen.getByTestId('run-over')).getByTestId('run-say')).toBeTruthy(); expect(screen.queryByLabelText('1위 한마디')).toBeNull();
  });
  it('only 1st gets the box; what they write is sent and shown, and typing a space does not start a new run', async () => {
    server(1); render(<ShibaRun onClose={() => {}} />); await over();
    const box = screen.getByLabelText('1위 한마디') as HTMLInputElement; expect(box.maxLength).toBe(30);
    await new Promise(r => setTimeout(r, 750)); fireEvent.keyDown(box, { code: 'Space' }); expect(screen.getByTestId('run-over')).toBeTruthy();
    fireEvent.change(box, { target: { value: '덤벼라' } }); fireEvent.click(screen.getByRole('button', { name: '남기기' }));
    await waitFor(() => expect(screen.getByTestId('run-say').textContent).toBe('1위 한마디 “덤벼라”')); expect(screen.queryByLabelText('1위 한마디')).toBeNull();
    const sent = calls.find(c => c.u === 'https://w/shiba/run/say')!; expect(JSON.parse(sent.body!)).toMatchObject({ text: '덤벼라' });
  });
  it('says why when the server refuses it', async () => {
    server(1, undefined, [400, { error: '욕설이나 비방은 쓸 수 없습니다.' }]); render(<ShibaRun onClose={() => {}} />); await over();
    fireEvent.change(screen.getByLabelText('1위 한마디'), { target: { value: 'x' } }); fireEvent.click(screen.getByRole('button', { name: '남기기' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('욕설이나 비방은 쓸 수 없습니다.')); expect(screen.getByLabelText('1위 한마디')).toBeTruthy();
  });
  it('the worker lets only the site write, and only the owner take it down', () => { const w = readFileSync('worker/src/index.ts', 'utf-8'); expect(w).toContain("path === '/shiba/run/say'"); expect(w).toMatch(/path === '\/shiba\/run\/say\/clear'[^\n]*\n?[^\n]*!admin/); });
});
