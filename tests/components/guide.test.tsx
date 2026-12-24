// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { GuideBoard } from '@/components/GuideBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const rs = [rec({ id: 'n1', name: '다음달', dates: { subscriptionStart: '2027-01-21', subscriptionEnd: '2027-01-22' }, offer: { priceBandLow: 5000, priceBandHigh: 6000, underwriters: ['가나증권'] } } as never)];
const show = (r = rs) => render(<GuideBoard records={r} today="2026-12-24" />);
describe('공모주 청약 안내', () => {
  it('says what it is in the title and lists coming subscriptions with a link, 미정 where unknown', () => {
    show(); expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('공모주 청약 방법과 일정');
    const row = within(screen.getByTestId('guide-coming')).getByRole('link', { name: '다음달' }).closest('tr')!;
    expect(row.textContent).toContain('27.1.21~22'); expect(row.textContent).toContain('희망 5,000~6,000원'); expect(row.textContent).toContain('미정');
    // 휴대폰은 칸을 숨기는 대신 주관사와 환불일을 이름과 청약일 밑에 적는다
    expect(within(row as HTMLElement).getByTestId('ph-broker').textContent).toBe('가나'); expect(within(row as HTMLElement).getByTestId('ph-refund').textContent).toBe('환불 미정');
  });
  it('says so when nothing is open', () => { show([]); expect(screen.getByTestId('guide-coming').textContent).toContain('지금 잡힌 청약 일정이 없습니다'); });
  it('explains deposit, equal and proportional allotment, one-broker rule and refund, each rule with its source', () => {
    show(); const t = document.body.textContent!;
    for (const x of ['증거금', '균등배정', '비례배정', '중복청약', '환불', '청약금액의 50%', '가장 먼저 접수된 청약']) expect(t, x).toContain(x);
    const src = [...document.querySelectorAll('[data-testid="guide-src"] a')].map(a => a.getAttribute('href')!);
    expect(src.length).toBeGreaterThan(3); for (const u of src) expect(u).toMatch(/^https:\/\//);
  });
  it('links to the allotment calculator on the home page, which has that anchor', () => {
    show(); expect(screen.getByRole('link', { name: /몇 주를 받을지/ }).getAttribute('href')).toBe('/#calc');
    expect(readFileSync('src/components/HomeExtras.tsx', 'utf8')).toMatch(/id="calc"[^>]*data-testid="allot"/);
  });
  it('has no casual tone or middot joins', () => { show(); expect(document.body.textContent).not.toMatch(/에요|해요|·/); });
  it('uses the shared page frame', () => { expect(readFileSync('src/components/guide.module.css', 'utf8')).toMatch(/^\.wrap \{ max-width: 1440px; margin: 0 auto; padding: 48px 48px /m); });
});
