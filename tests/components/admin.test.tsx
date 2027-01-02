// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { AdminBoard } from '@/components/AdminBoard';
import { encryptJson } from '@/lib/admin-crypto';
import { ShibaWalker } from '@/components/ShibaWalker';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetChatEndpoint(); });

const payload = {
  builtAt: '2026-12-18T07:00:00Z',
  stats: { asOf: '2026-12-18', total: 900, listed: 700, byType: { general: 650, spac: 200 },
    coverage: [{ label: '확정공모가', filled: 690, total: 700 }, { label: '테마', filled: 220, total: 700 }],
    gaps: [{ id: 'x', name: '빈칸회사', listing: '2026-11-01', missing: ['밸류에이션', '재무제표'] }] },
  samples: [{ at: '2026-12-13', companies: 30, values: 250, bad: [{ name: '틀린회사', what: '공모가 1,000원을 원문에서 못 찾음' }], unread: 0 }],
  runs: [{ createdAt: '2026-12-18T03:35:00Z', event: 'schedule', status: 'completed', conclusion: 'success', minutes: 180 }],
  visitors: { daily: [{ date: '2026-12-17', views: 30, visits: 10 }], pages: [{ path: '/', views: 20 }], devices: [{ type: 'desktop', views: 25 }] },
};

async function setup(pw = 'right') {
  const pack = await encryptJson(payload, pw);
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(pack), { status: 200 })));
  render(<AdminBoard />);
}
const login = (pw: string) => {
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: pw } });
  fireEvent.click(screen.getByRole('button', { name: '들어가기' }));
};

describe('관리자 페이지', () => {
  it('asks for a password first and shows nothing else', async () => {
    await setup();
    expect(screen.getByLabelText('비밀번호')).toBeTruthy();
    expect(screen.queryByText('빈칸회사')).toBeNull();
  });
  it('refuses a wrong password', async () => {
    await setup(); login('nope');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('비밀번호가 맞지 않습니다'), { timeout: 5000 });
  });
  it('shows collection and visitor stats with the right password', async () => {
    await setup(); login('right');
    await waitFor(() => expect(screen.getByText('빈칸회사')).toBeTruthy(), { timeout: 5000 });
    expect(screen.getByTestId('cov-테마').textContent).toContain('220 / 700');
    expect(screen.getByTestId('visitors').textContent).toContain('30');
    expect(screen.getByTestId('runs').textContent).toContain('성공');
  });
  it('매주 원문 대조에서 확인한 값과 못 찾은 값, 그 비율을 보인다', async () => {
    await setup(); login('right'); const box = await screen.findByTestId('samples', {}, { timeout: 5000 });
    expect(box.querySelector('tbody')!.textContent).toBe('26.12.133025010.4%'); expect(box.textContent).toContain('틀린회사: 공모가 1,000원을 원문에서 못 찾음');
  });
  it('says when there is no locked data yet', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    render(<AdminBoard />); login('x');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('관리자 데이터가 아직 없습니다'));
  });
});

describe('숨은 입구', () => {
  it('the way in is the small 관리 link in the footer, not the Shiba', () => {
    const { container } = render(<ShibaWalker />);
    expect(container.querySelector('a')).toBeNull();
    expect(readFileSync('src/components/FooterTools.tsx', 'utf-8')).toContain('href="/admin/"');
  });
  it('admin page is hidden from search engines and the menu', () => {
    expect(readFileSync('src/app/admin/page.tsx', 'utf-8')).toMatch(/robots:\s*\{\s*index:\s*false/);
    expect(readFileSync('src/components/SiteNav.tsx', 'utf-8')).not.toContain('/admin');
  });
});

describe('방문자 집계 스크립트', () => {
  it('layout adds the Cloudflare beacon only when a token is set at build time', () => {
    const src = readFileSync('src/app/layout.tsx', 'utf-8');
    expect(src).toContain('NEXT_PUBLIC_CF_BEACON');
    expect(src).toContain('static.cloudflareinsights.com/beacon.min.js');
  });
});

describe('방문자 일별 집계', () => {
  it('lists every day newest first and charts the last 30 days', async () => {
    const daily = Array.from({ length: 40 }, (_, i) => ({ date: `2026-${i < 9 ? '11' : '12'}-${String(i < 9 ? 22 + i : i - 8).padStart(2, '0')}`, views: i + 1, visits: 1 }));
    const pack = await encryptJson({ ...payload, visitors: { ...payload.visitors, daily } }, 'right');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(pack), { status: 200 })));
    render(<AdminBoard />); login('right');
    await waitFor(() => expect(screen.getByTestId('daily')).toBeTruthy(), { timeout: 5000 });
    const rows = within(screen.getByTestId('daily')).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(40);
    expect(rows[0].textContent).toContain('12.31');
    expect(rows[0].textContent).toContain('40');
    expect(screen.getByLabelText('일별 조회').children).toHaveLength(30);
  }, 15000);
});


describe('방문자 그래프', () => {
  it('draws 조회 and 방문 bars for each day with their numbers, a legend, and a weekday under the date', async () => {
    const daily = [{ date: '2026-12-20', views: 150, visits: 0 }, { date: '2026-12-21', views: 80, visits: 10 }];
    const pack = await encryptJson({ ...payload, visitors: { ...payload.visitors, daily } }, 'right');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(pack), { status: 200 })));
    render(<AdminBoard />); login('right');
    await waitFor(() => expect(screen.getByTestId('daily')).toBeTruthy(), { timeout: 5000 });
    const chart = screen.getByLabelText('일별 조회');
    const day = chart.children[1] as HTMLElement;
    expect(day.querySelector('[data-k="views"]')!.getAttribute('style')).toMatch(/height:\s*53/);   // 80/150
    expect(day.querySelector('[data-k="visits"]')).toBeTruthy();
    expect(day.textContent).toContain('80');
    expect(day.textContent).toContain('21');
    expect(day.textContent).toContain('월');
    expect(screen.getByTestId('chart-legend').textContent).toMatch(/조회.*방문/);
  }, 15000);
  it('the bar colors are real colors, not an undefined variable', () => {
    const css = readFileSync('src/components/admin.module.css', 'utf8');
    expect(css).not.toContain('var(--blue)');
  });
});

describe('관리자: AI에게 묻기 사용 현황', () => {
  it('shows questions, cost, average per question and refused questions', async () => {
    const chat = { month: '2026-12', questions: 4, costUsd: 0.6, avgUsd: 0.15, refused: 2,
      refusals: [{ day: '2026-12-21', kind: 'dev' }, { day: '2026-12-21', kind: 'advice' }] };
    const pack = await encryptJson({ ...payload, chat }, 'right');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(pack), { status: 200 })));
    render(<AdminBoard />); login('right');
    const box = await waitFor(() => screen.getByTestId('chat-usage'), { timeout: 5000 });
    expect(box.textContent).toContain('4건');
    expect(box.textContent).toContain('$0.60');
    expect(box.textContent).toContain('$0.150');
    expect(box.textContent).toContain('거절2건');
    expect(box.textContent).toContain('개발 요청');
    expect(box.textContent).toContain('개발 요청'); expect(box.textContent).not.toContain('질문 앞부분');
    expect(box.textContent).toContain('투자 권유');
  });
});

import { pageRows } from '@/lib/page-names';
describe('많이 본 페이지 표', () => {
  it('shows menu names with views and share instead of raw paths', async () => {
    await setup(); login('right');
    const t = await screen.findByTestId('admin-pages', {}, { timeout: 5000 });
    expect(t.textContent).toContain('홈');
    expect(t.textContent).toContain('20');
    expect(t.textContent).toContain('100%');
  });
});

describe('많이 본 페이지 이름', () => {
  it('names pages by menu, groups company pages, and gives each share of views', () => {
    const rows = pageRows([
      { path: '/', views: 50 }, { path: '/brokers/', views: 20 }, { path: '/company/a-1/', views: 15 },
      { path: '/company/b-2/', views: 10 }, { path: '/deals/risks', views: 5 },
    ]);
    expect(rows.map(r => r.name)).toEqual(['홈', '회사 상세', '심사 청구 순위', '투자위험 비교']);
    expect(rows[1]).toMatchObject({ views: 25, group: '', share: 0.25 });
    expect(rows[2]).toMatchObject({ group: '주관사', path: '/brokers/' });
  });
  it('keeps an unknown path as it is', () => {
    expect(pageRows([{ path: '/old-page/', views: 3 }])[0].name).toBe('/old-page/');
  });
});

import { resetChatEndpoint } from '@/lib/chat-endpoint';
describe('관리 화면의 오류 제보', () => {
  it('lists reports with the admin key, marks the unread ones, and clears them on request', async () => {
    resetChatEndpoint();
    const pack = await encryptJson(payload, 'right');
    const calls: { u: string; key?: string; m?: string }[] = [];
    const enc = new TextEncoder().encode('right:chat-stats');
    const want = [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc))].map(b => b.toString(16).padStart(2, '0')).join('');
    vi.stubGlobal('fetch', vi.fn(async (u: string, o?: RequestInit) => {
      const key = (o?.headers as Record<string, string> | undefined)?.['x-stats-key'];
      calls.push({ u, key, m: o?.method });
      if (u.endsWith('admin.enc.json')) return new Response(JSON.stringify(pack));
      if (u.endsWith('chat-endpoint.json')) return new Response(JSON.stringify({ url: 'https://w.example' }));
      if (u === 'https://w.example/reports') return new Response(JSON.stringify({ unread: 1, items: [
        { at: '2026-12-22T03:00:00Z', page: '/company/x/', text: '상장일이 틀립니다', contact: 'a@b.c' },
        { at: '2026-12-21T03:00:00Z', page: '/', text: '예전 제보' }] }));
      if (u === 'https://w.example/reports/read') return new Response(JSON.stringify({ ok: true }));
      return new Response('{}', { status: 404 });
    }));
    render(<AdminBoard />); login('right');
    const box = await screen.findByTestId('admin-reports', {}, { timeout: 5000 });
    await waitFor(() => expect(box.textContent).toContain('상장일이 틀립니다'));
    expect(calls.find(c => c.u === 'https://w.example/reports')!.key).toBe(want);
    expect(within(box).getAllByTestId('report-new')).toHaveLength(1);
    fireEvent.click(within(box).getByRole('button', { name: '모두 읽음' }));
    await waitFor(() => expect(within(box).queryAllByTestId('report-new')).toHaveLength(0));
    expect(calls.some(c => c.u === 'https://w.example/reports/read' && c.m === 'POST' && c.key === want)).toBe(true);
  });
});

describe('추정치 표시', () => {
  it('shows today\'s 1st-place line of the Shiba run and takes it down with the admin key', async () => {
    resetChatEndpoint();
    const pack = await encryptJson(payload, 'right');
    const calls: { u: string; key?: string; m?: string }[] = [];
    const enc = new TextEncoder().encode('right:chat-stats');
    const want = [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc))].map(b => b.toString(16).padStart(2, '0')).join('');
    vi.stubGlobal('fetch', vi.fn(async (u: string, o?: RequestInit) => {
      const key = (o?.headers as Record<string, string> | undefined)?.['x-stats-key'];
      calls.push({ u, key, m: o?.method });
      if (u.endsWith('admin.enc.json')) return new Response(JSON.stringify(pack));
      if (u.endsWith('chat-endpoint.json')) return new Response(JSON.stringify({ url: 'https://w.example' }));
      if (u === 'https://w.example/reports') return new Response(JSON.stringify({ unread: 1, items: [
        { at: '2026-12-22T03:00:00Z', page: '/company/x/', text: '상장일이 틀립니다', contact: 'a@b.c' },
        { at: '2026-12-21T03:00:00Z', page: '/', text: '예전 제보' }] }));
      if (u === 'https://w.example/shiba/run') return new Response(JSON.stringify({ top: 400, total: 3, say: '덤벼라' }));
      if (u === 'https://w.example/shiba/run/say/clear') return new Response(JSON.stringify({ ok: true }));
      if (u === 'https://w.example/reports/read') return new Response(JSON.stringify({ ok: true }));
      return new Response('{}', { status: 404 });
    }));
    render(<AdminBoard />); login('right');
    const box = await screen.findByTestId('admin-say', {}, { timeout: 5000 });
    await waitFor(() => expect(box.textContent).toContain('덤벼라'));
    fireEvent.click(within(box).getByRole('button', { name: '내리기' }));
    await waitFor(() => expect(screen.getByTestId('admin-say').textContent).toContain('내렸습니다'));
    expect(calls.some(c => c.u === 'https://w.example/shiba/run/say/clear' && c.m === 'POST' && !!c.key)).toBe(true);
  });
  it('says which days are Cloudflare estimates in tens, and marks them in the table', async () => {
    const daily = [{ date: '2026-12-22', views: 530, visits: 50 }, { date: '2026-12-23', views: 413, visits: 37, exact: true }];
    const pack = await encryptJson({ ...payload, visitors: { ...payload.visitors, daily } }, 'right');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(pack), { status: 200 })));
    render(<AdminBoard />); login('right');
    await waitFor(() => expect(screen.getByTestId('daily')).toBeTruthy(), { timeout: 5000 });
    expect(screen.getByTestId('est-note').textContent).toBe('12.22까지는 10단위 추정치, 그 뒤는 한 건씩 센 값');
    const rows = within(screen.getByTestId('daily')).getAllByRole('row').slice(1).map(r => r.textContent);
    expect(rows[0]).not.toContain('약'); expect(rows[1]).toContain('약 530');
  }, 15000);
});

it('number cells never break inside a number', () => { expect(readFileSync('src/components/admin.module.css', 'utf-8')).toMatch(/\.table \.r \{ white-space: nowrap; word-break: keep-all; \}/); });

describe('방문자: 서버에서 바로 읽은 실제 숫자', () => {
  it('shows the counted numbers right away instead of the estimates, with no 약', async () => {
    const pack = await encryptJson({ ...payload, visitors: { ...payload.visitors, daily: [{ date: '2026-12-22', views: 530, visits: 50 }] } }, 'right');
    const counted = { daily: [{ date: '2026-12-22', views: 37, visits: 9 }, { date: '2026-12-23', views: 8, visits: 3 }], pages: [{ date: '2026-12-22', name: '/', views: 21 }, { date: '2026-12-23', name: '/', views: 4 }], devices: [{ date: '2026-12-22', name: 'mobile', views: 13 }],
      from: [{ date: '2026-12-22', name: '네이버 검색', views: 4 }, { date: '2026-12-22', name: '카카오톡', views: 2 }, { date: '2026-12-23', name: '네이버 검색', views: 2 }],
      installs: [{ date: '2026-12-22', name: 'android', views: 3 }, { date: '2026-12-22', name: 'ios', views: 1 }, { date: '2026-12-23', name: 'android', views: 2 }] };
    vi.stubGlobal('fetch', vi.fn(async (u: string) => new Response(JSON.stringify(/admin\.enc/.test(u) ? pack : /chat-endpoint/.test(u) ? { url: 'https://w' } : /\/visits$/.test(u) ? counted : { items: [], unread: 0 }), { status: 200 })));
    resetChatEndpoint(); render(<AdminBoard />); login('right');
    await waitFor(() => expect(screen.getByTestId('daily').textContent).toContain('37'), { timeout: 5000 });
    const box = screen.getByTestId('visitors').textContent!;
    expect(box).not.toContain('530'); expect(box).not.toContain('약 '); expect(box).toContain('12.22부터 한 건씩 센 값');
    const rows = within(screen.getByTestId('admin-from')).getAllByRole('row').slice(1).map(r => [...r.children].map(c => c.textContent));
    expect(rows).toEqual([['네이버 검색', '2', '6', '75%'], ['카카오톡', '0', '2', '25%']]);
    expect(screen.getByTestId('installs').textContent).toBe('6홈 화면에 추가한 기기오늘 2, 안드로이드 5, 아이폰 1');
    expect(screen.getByTestId('admin-pages').textContent).toContain('25'); expect(screen.getByTestId('admin-devices').textContent).toContain('13');
  }, 15000);
});

describe('오류 제보 표', () => {
  it('writes the time to the minute on one line and the page by its menu name', async () => {
    const pack = await encryptJson(payload, 'right');
    const items = [{ at: '2026-12-22T07:42:31Z', page: '/ask/', text: '감사합니다' }, { at: '2026-12-22T01:07:05Z', page: '/', text: '강아지', contact: '익명' }];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => new Response(JSON.stringify(/admin\.enc/.test(u) ? pack : /chat-endpoint/.test(u) ? { url: 'https://w' } : { items, unread: 1 }))));
    resetChatEndpoint(); render(<AdminBoard />); login('right');
    await waitFor(() => expect(screen.getByTestId('admin-reports').textContent).toContain('강아지'), { timeout: 5000 });
    const cells = within(screen.getByTestId('admin-reports')).getAllByRole('row').slice(1).map(r => [...r.children].slice(0, 2).map(c => c.textContent));
    expect(cells).toEqual([['12.22 16:42', 'AI에게 묻기'], ['12.22 10:07', '홈']]);
    expect(readFileSync('src/components/admin.module.css', 'utf-8')).toMatch(/\.when\s*\{[^}]*white-space:\s*nowrap/);
  }, 15000);
});

describe('서버가 엉뚱한 답을 줄 때', () => {
  it('the rest of the admin page stays up when the report server replies with something else', async () => {
    const pack = await encryptJson(payload, 'right');
    vi.stubGlobal('fetch', vi.fn(async (u: string) => new Response(JSON.stringify(/admin\.enc/.test(u) ? pack : /chat-endpoint/.test(u) ? { url: 'https://w' } : { odd: 1 }))));
    resetChatEndpoint(); render(<AdminBoard />); login('right');
    await waitFor(() => expect(screen.getByTestId('admin-reports').textContent).toContain('제보를 불러오지 못했습니다'), { timeout: 5000 });
    expect(screen.getByTestId('daily')).toBeTruthy();
  }, 15000);
});
