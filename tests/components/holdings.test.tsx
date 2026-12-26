// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { HoldingsBoard } from '@/components/HoldingsBoard';
import type { Holding } from '@/lib/holdings';

afterEach(cleanup);
const h = (over: Partial<Holding>): Holding =>
  ({ recordId: 'r', company: '유캐스트', listing: '2026-11-30', broker: '유진', kind: 'obligation', shares: 24_000, source: 'https://dart/x', ...over });

describe('HoldingsBoard', () => {
  const rows = [
    h({ kind: 'investment', shares: 76_923, sellableFrom: '2027-05-30' }),
    h({ kind: 'warrant', shares: 40_000, pricePerShare: 19_000, sellableFrom: '2027-02-28', until: '2028-05-30' }),
    h({ company: '코스모로보틱스', listing: '2026-05-11', kind: 'obligation', shares: 62_550, sellableFrom: '2027-05-11' }),
    h({ company: '옛회사', kind: 'unsubscribed', shares: 5, sellableFrom: '2024-01-01' }),
    h({ company: '상장전', listing: undefined, kind: 'obligation', shares: 1_000 }),
  ];
  it('lists visible holdings by the date they can be sold, with D-day', () => {
    render(<HoldingsBoard holdings={rows} today="2026-12-15" asOf="2026-12-15" />);
    const body = screen.getAllByTestId('holding');
    expect(body.map(r => within(r).getByTestId('company').textContent)).toEqual(['유캐스트', '코스모로보틱스', '유캐스트', '상장전']);
    expect(within(body[0]).getByText('신주인수권')).toBeTruthy();
    expect(within(body[0]).getByTestId('when').textContent).toBe('27.2.28D-75');
    expect(within(body[0]).getByText(/28\.5\.30까지 행사/)).toBeTruthy();
  });
  it('a holding already sellable says so; one not listed yet says 상장 전', () => {
    render(<HoldingsBoard holdings={[h({ sellableFrom: '2026-12-01' }), h({ listing: undefined })]} today="2026-12-15" asOf="2026-12-15" />);
    const body = screen.getAllByTestId('holding');
    expect(within(body[0]).getByTestId('when').textContent).toBe('26.12.1매도 가능');
    expect(within(body[1]).getByTestId('when').textContent).toBe('상장 전');
  });
  it('empty data explains why', () => {
    render(<HoldingsBoard holdings={[]} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.getByText(/표시할 물량이 없습니다/)).toBeTruthy();
  });
  it('shows 취득가, 현재가, 수익률 and 평가손익 from the latest price', () => {
    render(<HoldingsBoard holdings={[h({ shares: 1000, pricePerShare: 10_000, sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15"
      prices={{ r: { latest: 15_000, latestDate: '2026-12-12' } }} />);
    const head = screen.getAllByRole('columnheader').map(c => c.textContent);
    for (const t of ['취득가', '현재가', '수익률', '평가손익']) expect(head).toContain(t);
    expect(screen.getByTestId('cost').textContent).toBe('10,000원');
    expect(screen.getByTestId('price').textContent).toContain('15,000원');
    expect(screen.getByTestId('ret').textContent).toBe('+50.0%');
    expect(screen.getByTestId('gain').textContent).toBe('+0.1억');   // 평가손익은 억 단위, 소수점 한 자리 (5,000,000원)
  });

  it('신주인수권 below the exercise price is not shown as a loss', () => {
    render(<HoldingsBoard holdings={[h({ kind: 'warrant', shares: 40_000, pricePerShare: 19_000, sellableFrom: '2027-02-28' })]} today="2026-12-15" asOf="2026-12-15"
      prices={{ r: { latest: 9_300 } }} />);
    expect(screen.getByTestId('ret').textContent).toBe('행사가 미달');
    expect(screen.getByTestId('gain').textContent).toBe('–');
    expect(screen.getByTestId('ret').className).not.toMatch(/down/);
  });
  it('says only quantities confirmable in disclosures are shown', () => {
    render(<HoldingsBoard holdings={[h({ sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15" prices={{}} />);
    expect(screen.getByRole('banner').textContent).toContain('공시에서 확인할 수 있는 물량만');
  });
  it('large gains are written in 억', () => {
    render(<HoldingsBoard holdings={[h({ shares: 111_447, pricePerShare: 19_000, sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15"
      prices={{ r: { latest: 9_300 } }} />);
    expect(screen.getByTestId('gain').textContent).toBe('-10.8억');
  });
  it('small gains are still written in 억', () => {
    render(<HoldingsBoard holdings={[h({ shares: 20_850, pricePerShare: 6_000, sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15"
      prices={{ r: { latest: 5_990 } }} />);
    expect(screen.getByTestId('gain').textContent).toBe('-0.0억');   // -208,500원, 한 자리로 반올림
  });
  it('title is 주관사 보유 물량, with no company-specific wording', () => {
    render(<HoldingsBoard holdings={[h({ sellableFrom: '2027-01-01' })]} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('주관사 보유 물량');
    expect(screen.getByRole('banner').textContent).not.toContain('유진');
  });
  it('shows the broker of each row and filters by broker (co-acquired rows count for each)', () => {
    const rows = [h({ company: 'A사', broker: 'NH', sellableFrom: '2027-01-01' }), h({ company: 'B사', broker: '유진', sellableFrom: '2027-02-01' }),
      h({ company: 'C사', broker: '유진·신영', kind: 'unsubscribed', sellableFrom: '2027-03-01' })];
    render(<HoldingsBoard holdings={rows} today="2026-12-15" asOf="2026-12-15" />);
    const names = () => screen.getAllByTestId('holding').map(r => within(r).getByTestId('company').textContent);
    const pick0 = screen.getByRole('combobox', { name: '주관사' });
    expect(pick0).toHaveProperty('value', '');               // 처음엔 전체
    expect(names()).toEqual(['A사', 'B사', 'C사']);
    expect(within(screen.getAllByTestId('holding')[0]).getByTestId('broker').textContent).toBe('NH');
    const pick = screen.getByRole('combobox', { name: '주관사' });
    expect([...pick.querySelectorAll('option')].map(o => o.textContent)).toEqual(['전체', '신영', '유진', 'NH']);   // 가나다순, 영문은 뒤
    fireEvent.change(pick, { target: { value: '유진' } });
    expect(names()).toEqual(['B사', 'C사']);
  });
});

describe('취득 여부 미확인 물량', () => {
  const H = (company: string, more: object = {}) => ({ recordId: company, company, listing: '2026-03-31', broker: '유진', kind: 'conditional' as const,
    shares: 7_000, sellableFrom: '2026-09-30', source: 'x', ...more });
  it('hides 1% rows not shown to be bought, with a button that shows them', () => {
    render(<HoldingsBoard holdings={[H('산것', { note: '확약 배정 미달로 취득 (실적보고서 기준)' }), H('모름', { unconfirmed: true, note: '취득 여부 미확인 (증권발행실적보고서 전)' })]} today="2026-12-15" asOf="2026-12-15" />);
    expect(screen.queryByText('모름')).toBeNull();
    expect(screen.getByText('산것')).toBeTruthy();
    const box = screen.getByRole('button', { name: '취득 미확인 1건 포함' });
    expect(box.getAttribute('data-check')).toBe('');
    expect(box.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(box);
    expect(screen.getByText('모름')).toBeTruthy();
    expect(box.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('비고 줄바꿈', () => {
  it('puts each note part and anything in parentheses on its own line', () => {
    const h = { recordId: 'r', company: '유캐스트', listing: '2026-11-30', broker: '유진·신영', kind: 'unsubscribed' as const, shares: 111_447, sellableFrom: '2026-11-30',
      note: '유진·신영 공동 인수 (회사별 수량은 공시에 없음) · 실권주가 의무인수분보다 많아 발행 안 함', source: 'x' };
    render(<HoldingsBoard holdings={[h]} today="2026-12-18" asOf="2026-12-18" />);
    const lines = [...screen.getByTestId('memo').querySelectorAll('span')].map(x => x.textContent);
    expect(lines).toEqual(['유진·신영 공동 인수', '(회사별 수량은 공시에 없음)', '실권주가 의무인수분보다 많아 발행 안 함']);
  });
  it('keeps a short tag like (추정) on the line it belongs to', () => {
    const h = { recordId: 'r', company: '유캐스트', listing: '2026-11-30', broker: '유진·신영', kind: 'unsubscribed' as const, shares: 111_447, sellableFrom: '2026-11-30',
      note: '인수 비율로 나누면 유진 약 105,875주, 신영 약 5,572주 (추정) · 실권주가 많아 발행 안 함', source: 'x' };
    render(<HoldingsBoard holdings={[h]} today="2026-12-18" asOf="2026-12-18" />);
    const lines = [...screen.getByTestId('memo').querySelectorAll('span')].map(x => x.textContent);
    expect(lines).toEqual(['인수 비율로 나누면 유진 약 105,875주, 신영 약 5,572주 (추정)', '실권주가 많아 발행 안 함']);
  });
});

describe('머리글 정렬은 그 칸 내용과 같게', () => {
  it('date, company and note headers are left; amounts are right', () => {
    render(<HoldingsBoard holdings={[h({ sellableFrom: "2026-12-20" })]} today="2026-12-15" asOf="2026-12-15" />);
    const th = (n: string) => screen.getByRole('columnheader', { name: n }).getAttribute('data-align');
    expect(['매도 가능일', '회사', '비고'].map(th)).toEqual(['left', 'left', 'left']);
    expect(['수량(주)', '취득가', '현재가', '수익률', '취득금액', '평가손익'].map(th)).toEqual(Array(6).fill('right'));
  });
});

describe('휴대폰: 기업을 누르면 보유분 세부 정보', () => {
  it('tapping a row opens the figures the phone table leaves out, and closes again', () => {
    render(<HoldingsBoard holdings={[h({ shares: 1000, pricePerShare: 10_000, sellableFrom: '2027-01-01' }), h({ recordId: 'n', company: '상장전', listing: undefined })]} today="2026-12-15" asOf="2026-12-15" prices={{ r: { latest: 15_000, latestDate: '2026-12-12' } }} />);
    expect(screen.queryByTestId('holding-more')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '유캐스트 의무인수분 세부 정보' }));
    const t = screen.getByTestId('holding-more').textContent!;
    for (const x of ['주관사유진', '수량1,000주', '취득가10,000원', '취득금액0.1억', '현재가15,000원', '26.12.12', '상장일26.11.30']) expect(t).toContain(x);
    expect(within(screen.getByTestId('holding-more')).getByRole('link', { name: /공시/ }).getAttribute('href')).toBe('https://dart/x');
    fireEvent.click(screen.getAllByTestId('company')[0]); expect(screen.queryByTestId('holding-more')).toBeNull();
    fireEvent.click(screen.getAllByTestId('company')[1]); expect(screen.getByTestId('holding-more').textContent).toContain('현재가상장 전');
  });
});
