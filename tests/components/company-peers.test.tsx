// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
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
    const deal = within(box).getByTestId('sim-a');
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
    expect(screen.getByTestId('filing-peers').textContent).toBe('미확인');
  });
});

describe('옛 이름 표시', () => {
  it('shows the former name under the company name', () => {
    render(<CompanyDetail record={rec({ id: 'h', name: '하이브', formerNames: ['빅히트'], dates: { listing: '2020-10-15' } } as never)} today="2026-12-22" />);
    expect(screen.getByTestId('former-names').textContent).toBe('옛 이름 빅히트');
  });
});

describe('비슷한 IPO 딜 비교 표', () => {
  const peerA = rec({ id: 'a', name: '가열교', market: 'KOSDAQ', dates: { listing: '2024-05-02' },
    offer: { finalPrice: 10000, valuation: { model: 'PER', multiple: 24.13 } }, prices: { firstDayClose: 15000, latest: 8000, latestDate: '2026-12-15' },
    results: { institutionalCompetition: 812.3, retailCompetition: 1200.5 } });
  const peerB = rec({ id: 'b', name: '나적자', dates: { listing: '2023-01-02' }, offer: { finalPrice: 5000, valuation: { model: 'EV/EBITDA' } }, prices: { firstDayClose: 6000, latest: 5000 } });
  const p: AiPeers = { rcept: '1', at: '2026-12-20', model: 'm', method: '', multiple: '', criteria: '', peers: [], excluded: [], similar: [
    { id: 'a', name: '가열교', reason: '같은 열교환기' }, { id: 'b', name: '나적자', reason: '같은 소재' }] } as unknown as AiPeers;
  const nowFin = { a: { year: 2025, revenue: 40000, netIncome: 2000, operatingIncome: 3000, da: 1000, netDebt: 1000, shares: 10_000_000 },
    b: { year: 2025, revenue: 10000, netIncome: -500, operatingIncome: -200, shares: 4_000_000 } };
  it('puts the offer multiple, subscription rates, returns and current multiples in separate columns', () => {
    render(<CompanyDetail record={rec({ id: 't', name: '대상' })} today="2026-12-22" peers={p} similarRecords={[peerA, peerB]} nowFin={nowFin} />);
    const t = screen.getByTestId('similar-table');
    // 제목은 표 머리의 빈자리(회사와 공모가 배수 위)에 들어간다
    expect([...t.querySelectorAll('thead tr')].map(r => [...r.children].map(c => c.textContent))).toEqual([
      ['비슷한 IPO 딜 (AI 추천 26.12.20) 유사 딜에서 비교', '청약 경쟁률', '공모가 대비 수익률', '현재가 기준'], ['회사', '공모가 배수', '기관', '일반', '첫날', '현재', 'PSR', 'PER', 'EV/EBITDA']]);
    expect(within(t).getByRole('link', { name: '유사 딜에서 비교' }).getAttribute('href')).toMatch(/^\/deals\/?\?like=t$/);
    const row = within(t).getByTestId('sim-a');
    const cell = (k: string) => within(row).getByTestId(k).textContent;
    expect(cell('sim-val')).toBe('PER 24.1배');
    expect(cell('sim-comp')).toBe('812.3:1'); expect(cell('sim-comp2')).toBe('1,200.5:1');
    expect(cell('sim-ret')).toBe('+50.0%'); expect(cell('sim-ret2')).toBe('-20.0%');
    // 시가총액 800억: PSR 2.0, PER 40.0, EV/EBITDA (800+10)/40 = 20.3
    expect(cell('sim-psr')).toBe('2.0배'); expect(cell('sim-per')).toBe('40.0배'); expect(cell('sim-ev')).toBe('20.3배');
    const rowB = within(t).getByTestId('sim-b');
    expect(within(rowB).getByTestId('sim-val').textContent).toBe('EV/EBITDA 배수 미확인');
    expect(within(rowB).getByTestId('sim-per').textContent).toBe('적자');
    expect(t.textContent).toContain('2025년 사업보고서');
  });
});

describe('비교회사 칸 여백', () => {
  it('the similar-deal table stands clearly apart from the text above, and the peer names line up with it', async () => {
    const css = (await import('node:fs')).readFileSync('src/components/company.module.css', 'utf-8');
    expect(Number(css.match(/\.ai \.simScroll \{ margin-top: (\d+)px/)![1])).toBeGreaterThanOrEqual(32);
    expect(css).toMatch(/\.ai ul\.peerList \{ margin: \d+px 0 \d+px;/);   // 왼쪽 들여쓰기 없음
  });
});

describe('유통물량의 자리', () => {
  it('comes right under the similar deals, before the other company facts', () => {
    const src = readFileSync('src/components/CompanyDetail.tsx', 'utf8');
    const peers = src.indexOf('<PeersBox id='), float = src.indexOf('<FloatBox entry='), facts = src.indexOf('&& facts}', peers);
    expect(peers).toBeGreaterThan(0); expect(float).toBeGreaterThan(peers); expect(float).toBeLessThan(facts);
    expect(src.slice(src.indexOf('\n', peers), float)).not.toMatch(/<section|<[A-Z]\w+ /);
  });
});

describe('빨간 줄은 한눈 요약에만', () => {
  it('the comparison box drops the bar and its indent, the summary keeps it', () => {
    const src = readFileSync('src/components/CompanyDetail.tsx', 'utf8'), css = readFileSync('src/components/company.module.css', 'utf8');
    expect(src).toMatch(/className=\{`\$\{s\.ai\} \$\{s\.noBar\}`\} data-testid="ai-peers"/); expect(src).toMatch(/className=\{s\.ai\} data-testid="ai-brief"/);
    expect(css).toMatch(/\.ai\.noBar \{[^}]*border-left: 0;[^}]*padding: 0;/);
  });
});
