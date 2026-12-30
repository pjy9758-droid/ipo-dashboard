// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { Sheet } from '@/lib/xlsx';
import { RatioBoard } from '@/components/RatioBoard'; import { DealsBoard } from '@/components/DealsBoard'; import { RisksBoard } from '@/components/RisksBoard'; import { EstimatesBoard } from '@/components/EstimatesBoard';
import { BrokerBoard } from '@/components/BrokerBoard'; import { LeagueBoard } from '@/components/LeagueBoard'; import { CompeteBoard } from '@/components/CompeteBoard'; import { HoldingsBoard } from '@/components/HoldingsBoard';
import { Dashboard } from '@/components/Dashboard'; import { ListingsBoard } from '@/components/ListingsBoard'; import { CalendarBoard } from '@/components/CalendarBoard'; import { SubscriptionBoard } from '@/components/SubscriptionBoard'; import { WeeklyBoard } from '@/components/WeeklyBoard';
import { QueueBoard } from '@/components/QueueBoard'; import { OverhangBoard } from '@/components/OverhangBoard'; import { DisclosureSearch } from '@/components/DisclosureSearch'; import { StatsBoard } from '@/components/StatsBoard'; import { PolicyBoard } from '@/components/PolicyBoard';
import { GuideBoard } from '@/components/GuideBoard'; import { CompanyDetail } from '@/components/CompanyDetail'; import { AskBoard } from '@/components/AskBoard';
import { readFileSync, readdirSync } from 'node:fs';
import { rec } from '../helpers/record';

const save = vi.hoisted(() => vi.fn(async (_f: string, _s: Sheet[]) => {}));
vi.mock('@/lib/xlsx', async o => ({ ...(await o<typeof import('@/lib/xlsx')>()), saveXlsx: save }));
afterEach(() => { cleanup(); save.mockReset(); window.history.replaceState(null, '', '/'); });

const T = '2026-12-28';
const rs = [rec({ id: 'a', name: '가나다', market: 'KOSDAQ', reviewOutcome: 'approved', preReview: { sponsors: ['KB증권'], result: '심사승인' } as never, dates: { preReviewFiled: '2026-03-02', reviewResult: '2026-05-01', listing: '2026-08-03' }, offer: { underwriters: ['KB증권'], finalPrice: 10000, amountKrw: 1e10, syndicate: [{ name: 'KB증권', role: '대표', amount: 1e10, fee: 3e8 }] as never } })];
const boards: [string, ReactElement][] = [
  ['유사 딜 찾기', <DealsBoard key="1" records={rs} today={T} asOf={T} />], ['투자위험 비교', <RisksBoard key="2" records={rs} risks={{ a: { b: ['경쟁 심화 위험'], c: [], e: [] } }} themes={{}} asOf={T} />],
  ['추정 실적 검증', <EstimatesBoard key="3" records={rs} asOf={T} data={{ a: { rcept: 'r', at: T, statement: '별도', used: [2026], ok: true, est: { '2026': { rev: 100, op: 1, net: 1 } }, actual: { '2026': { rev: 100, op: 1, net: 1, fs: '별도' } } } }} />],
  ['공모 구조', <RatioBoard key="3b" rows={[{ id: 'a', name: '가나다', market: 'KOSDAQ', listing: '2026-08-03', amount: 1e10, fresh: 1e10, old: 0, ratio: .2, cap: 5e10, lead: ['NH'], free: .2, fee: 1 }]} today={T} asOf={T} />],
  ['심사 청구 순위', <BrokerBoard key="4" records={rs} today={T} asOf={T} />], ['리그테이블', <LeagueBoard key="5" records={rs} today={T} asOf={T} />],
  ['업종별 강점', <CompeteBoard key="6" records={rs} codes={{}} themes={{ a: ['로봇'] }} today={T} asOf={T} />],
  ['보유 물량', <HoldingsBoard key="7" today={T} asOf={T} holdings={[{ recordId: 'a', company: '가나다', broker: 'KB', kind: 'obligation', shares: 10, listing: '2026-08-03', sellableFrom: '2027-02-03', source: 'u' }]} />],
];
describe('실무 화면은 엑셀로 받을 수 있다', () => {
  for (const [title, el] of boards) it(title, async () => {
    render(el); fireEvent.click(screen.getByRole('button', { name: '엑셀로 받기' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [file, sheets] = save.mock.calls[0]; expect(file).toBe(`ipoipoipo ${title} 261228`);
    expect(JSON.stringify(sheets)).toContain('가나다'); expect(sheets.at(-1)!.name).toBe('안내');
    for (const x of sheets) for (const r of x.rows) expect(r, x.name).toHaveLength(x.cols.length);
    expect(new Set(sheets.map(x => x.name)).size).toBe(sheets.length);
    await waitFor(() => expect(screen.getByRole('button', { name: '엑셀로 받기' })).toBeTruthy());
  });
  it('만들다 실패하면 다시 받을 수 있다', async () => {
    save.mockRejectedValueOnce(new Error('x')); render(boards[0][1]); fireEvent.click(screen.getByRole('button', { name: '엑셀로 받기' }));
    expect(await screen.findByRole('button', { name: '실패, 다시 받기' })).toBeTruthy();
  });
});

describe('인쇄하기와 엑셀로 받기는 제목 줄 오른쪽에 나란히 (사용자 요청, 2026-12-28)', () => {
  it('한 묶음 안에 인쇄하기, 엑셀로 받기 순서로 있고, 누르면 인쇄한다', () => {
    const print = vi.fn(); vi.stubGlobal('print', print); render(boards[0][1]); const a = screen.getByRole('button', { name: '인쇄하기' }); expect(a.nextElementSibling).toBe(screen.getByRole('button', { name: '엑셀로 받기' }));
    fireEvent.click(a); expect(print).toHaveBeenCalled(); vi.unstubAllGlobals();
  });
});

describe('모든 화면에 인쇄하기와 엑셀로 받기 (사용자 요청, 2026-12-28)', () => {
  const live = [...rs, rec({ id: 'b', name: '라마바', market: 'KOSDAQ', dates: { preReviewFiled: '2026-11-02' } }), rec({ id: 'c', name: '사아자', market: 'KOSPI', reviewOutcome: 'approved', dates: { preReviewFiled: '2026-09-02', reviewResult: '2026-11-01', registrationFiled: '2026-12-01', subscriptionStart: '2026-12-29', subscriptionEnd: '2026-12-30', listing: '2027-01-08' }, offer: { underwriters: ['KB증권'], priceBandLow: 9000, priceBandHigh: 11000 } })];
  const meta = { updatedAt: `${T}T01:00:00Z`, sources: { dart: { ok: true, count: 1 }, kind: { ok: true, count: 1 } } };
  const issue = { id: 'x', date: '2026-08-03', agency: '금융위원회', status: '시행' as const, title: '가나다 제도', points: ['쟁점'], impact: '영향', targets: ['발행사' as const], sources: [{ label: '원문', url: 'https://a.b' }] };
  const all: [string, ReactElement][] = [
    ['상장기업', <ListingsBoard key="l" records={live} today={T} asOf={T} />], ['공모 캘린더', <CalendarBoard key="c" records={live} today={T} asOf={T} />], ['청약 한눈에 보기', <SubscriptionBoard key="s" records={live} today={T} asOf={T} />],
    ['주간 리포트', <WeeklyBoard key="w" records={live} today={T} asOf={T} />], ['심사 대기', <QueueBoard key="q" records={live} today={T} asOf={T} />], ['오버행', <OverhangBoard key="o" records={live} today={T} asOf={T} holdings={[{ recordId: 'a', company: '가나다', broker: 'KB', kind: 'obligation', shares: 10, listing: '2026-08-03', sellableFrom: '2027-01-03', source: 'u' }]} />],
    ['공시 검색', <DisclosureSearch key="d" asOf={T} companies={1} rows={[{ recordId: 'a', company: '가나다', rceptNo: '20261201000001', date: '2026-12-01', title: '증권신고서' }]} />], ['정책·규제', <PolicyBoard key="p" issues={[issue]} news={[]} asOf={T} />], ['공모주 청약 방법', <GuideBoard key="g" records={live} today={T} asOf={T} />],
    ['가나다', <CompanyDetail key="co" record={rs[0]} today={T} asOf={T} />], ...(['overview', 'pricing', 'after', 'sectors', 'review'] as const).map((v): [string, ReactElement] => [{ overview: '통계 연도별', pricing: '통계 수요예측', after: '통계 주가 성과', sectors: '통계 업종·테마', review: '통계 예비심사' }[v], <StatsBoard key={v} records={live} today={T} asOf={T} view={v} />]),
  ];
  for (const [title, el] of all) it(title, async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${T}T03:00:00Z`) }); render(el); const b = screen.getAllByRole('button', { name: '엑셀로 받기' }); expect(screen.getAllByRole('button', { name: '인쇄하기' }).length).toBeGreaterThan(0); fireEvent.click(b[0]);
    await waitFor(() => expect(save).toHaveBeenCalled()); vi.useRealTimers();
    const [file, sheets] = save.mock.calls[0]; expect(file).toBe(`ipoipoipo ${title.replace(/·/g, ' ')} 261228`); expect(sheets.at(-1)!.name).toBe('안내'); expect(sheets.slice(0, -1).some(x => x.rows.length > 0)).toBe(true);
    for (const x of sheets) for (const r of x.rows) expect(r, x.name).toHaveLength(x.cols.length);
    expect(new Set(sheets.map(x => x.name)).size).toBe(sheets.length);
  });
  it('AI에게 묻기는 답이 나온 뒤에 받을 수 있다', () => { vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false }))); render(<AskBoard filings={1} asOf={T} />); expect((screen.getByRole('button', { name: '엑셀로 받기' }) as HTMLButtonElement).disabled).toBe(true); vi.unstubAllGlobals(); });
  it('메인에는 두 단추를 두지 않는다 (사용자 요청, 2026-12-28)', () => { render(<Dashboard records={live} meta={meta} today={T} />); for (const n of ['인쇄하기', '엑셀로 받기']) expect(screen.queryAllByRole('button', { name: n })).toEqual([]); });
  it('빠진 화면이 없다', () => { for (const f of readdirSync('src/components').filter(f => /Board\.tsx$|^(CompanyDetail|DisclosureSearch)\.tsx$/.test(f) && f !== 'AdminBoard.tsx')) expect(readFileSync(`src/components/${f}`, 'utf8'), f).toContain('<XlsxButton'); });
});
