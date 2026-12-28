// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { Sheet } from '@/lib/xlsx';
import { DealsBoard } from '@/components/DealsBoard'; import { RisksBoard } from '@/components/RisksBoard'; import { EstimatesBoard } from '@/components/EstimatesBoard';
import { BrokerBoard } from '@/components/BrokerBoard'; import { LeagueBoard } from '@/components/LeagueBoard'; import { CompeteBoard } from '@/components/CompeteBoard'; import { HoldingsBoard } from '@/components/HoldingsBoard';
import { rec } from '../helpers/record';

const save = vi.hoisted(() => vi.fn(async (_f: string, _s: Sheet[]) => {}));
vi.mock('@/lib/xlsx', async o => ({ ...(await o<typeof import('@/lib/xlsx')>()), saveXlsx: save }));
afterEach(() => { cleanup(); save.mockReset(); window.history.replaceState(null, '', '/'); });

const T = '2026-12-28';
const rs = [rec({ id: 'a', name: '가나다', market: 'KOSDAQ', reviewOutcome: 'approved', preReview: { sponsors: ['KB증권'], result: '심사승인' } as never, dates: { preReviewFiled: '2026-03-02', reviewResult: '2026-05-01', listing: '2026-08-03' }, offer: { underwriters: ['KB증권'], finalPrice: 10000, amountKrw: 1e10, syndicate: [{ name: 'KB증권', role: '대표', amount: 1e10, fee: 3e8 }] as never } })];
const boards: [string, ReactElement][] = [
  ['유사 딜 찾기', <DealsBoard key="1" records={rs} today={T} asOf={T} />], ['투자위험 비교', <RisksBoard key="2" records={rs} risks={{ a: { b: ['경쟁 심화 위험'], c: [], e: [] } }} themes={{}} asOf={T} />],
  ['추정 실적 검증', <EstimatesBoard key="3" records={rs} asOf={T} data={{ a: { rcept: 'r', at: T, statement: '별도', used: [2026], ok: true, est: { '2026': { rev: 100, op: 1, net: 1 } }, actual: { '2026': { rev: 100, op: 1, net: 1, fs: '별도' } } } }} />],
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
