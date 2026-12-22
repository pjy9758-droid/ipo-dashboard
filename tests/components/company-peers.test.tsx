// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { CompanyDetail } from '@/components/CompanyDetail';
import { rec } from '../helpers/record';
import type { AiPeers } from '@/lib/ai-peers';

afterEach(cleanup);
const r = rec({ id: 't', name: '대상', dates: { registrationFiled: '2026-12-01' } });
const peerRec = rec({ id: 'a', name: '가열교', market: 'KOSDAQ', dates: { listing: '2024-05-02' }, offer: { finalPrice: 10000, valuation: { model: 'PER', multiple: 24.13, discount: [26.7, 38.9] } }, prices: { firstDayClose: 15000 }, results: { institutionalCompetition: 812.3 } });
const peers: AiPeers = { rcept: 'R1', at: '2026-12-20', model: 'm', method: 'PER', multiple: '16.14배', criteria: '열교환기 매출 비중 50% 이상',
  peers: ['SNT에너지', '비에이치아이'], excluded: [{ name: '두산에너빌리티', reason: '사업 규모 차이' }], similar: [{ id: 'a', name: '가열교', reason: '같은 열교환기 수주형' }],
  listed: [{ name: '한텍', market: 'KOSDAQ', industry: '일반 목적용 기계 제조업', reason: '열교환기·압력용기 수주 제조' }] };

describe('유사기업 on the company page', () => {
  it('shows the filing peers as written and the AI-picked similar IPO deals with their results', () => {
    render(<CompanyDetail record={r} today="2026-12-20" peers={peers} similarRecords={[peerRec]} />);
    const box = screen.getByTestId('ai-peers');
    const fp = screen.getByTestId('filing-peers');            // 공모 정보 표 안의 '비교회사' 칸
    expect(box.contains(fp)).toBe(false);
    expect(fp.previousElementSibling?.textContent).toBe('비교회사');
    expect(fp.textContent).toBe('SNT에너지, 비에이치아이');
    expect(box.textContent).toContain('PER 16.14배');
    expect(box.textContent).toContain('열교환기 매출 비중 50% 이상');
    expect(box.textContent).not.toContain('두산에너빌리티');          // 기준에서 빠진 후보는 보이지 않음
    expect(box.textContent).not.toContain('빠진 후보');
    const deal = within(box).getByTestId('similar-deal');
    expect(within(deal).getByRole('link', { name: '가열교' }).getAttribute('href')).toMatch(/\/company\/a\/?$/);
    expect(deal.textContent).toContain('같은 열교환기 수주형');
    expect(deal.textContent).toContain('+50.0%');
    expect(deal.textContent).toContain('812.3:1');
    expect(deal.textContent).toContain('PER 24.1배');   // 그 딜이 공모가를 정한 평가 배수
    expect(box.textContent).toContain('AI 추천');
    expect(within(box).getByRole('link', { name: '유사 딜에서 비교' }).getAttribute('href')).toMatch(/^\/deals\/?\?like=t$/);
    // AI가 고른 '비슷한 상장사'는 보이지 않는다. 비교회사는 주관사가 신고서에 쓴 회사만
    expect(within(box).queryByTestId('similar-listed')).toBeNull();
    expect(box.textContent).not.toContain('비슷한 상장사');
    expect(within(box).getAllByTestId('filing-peer').map(e => e.textContent)).toEqual(['SNT에너지', '비에이치아이']);
    expect(within(box).getByRole('heading', { level: 2 }).textContent).toContain('비교회사');
  });
  it('shows nothing without peer data', () => {
    render(<CompanyDetail record={r} today="2026-12-20" />);
    expect(screen.queryByTestId('ai-peers')).toBeNull();
    expect(screen.getByTestId('filing-peers').textContent).toBe('—');
  });
});

describe('옛 이름 표시', () => {
  it('shows the former name under the company name', () => {
    render(<CompanyDetail record={rec({ id: 'h', name: '하이브', formerNames: ['빅히트'], dates: { listing: '2020-10-15' } } as never)} today="2026-12-22" />);
    expect(screen.getByTestId('former-names').textContent).toBe('옛 이름 빅히트');
  });
});
