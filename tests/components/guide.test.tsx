// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { GuideBoard } from '@/components/GuideBoard';
import { rec } from '../helpers/record';

afterEach(cleanup);
const rs = [rec({ id: 'n1', name: '다음달', dates: { subscriptionStart: '2027-01-21', subscriptionEnd: '2027-01-22' }, offer: { priceBandLow: 5000, priceBandHigh: 6000, underwriters: ['가나증권'] } } as never)];
const show = (r = rs) => render(<GuideBoard records={r} today="2026-12-24" />);
describe('공모주 청약 안내', () => {
  it('is about how to subscribe only: the schedule is on 청약 한눈에 보기 and the calendar, not repeated here', () => {
    show(); expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('공모주 청약 방법');
    expect(document.querySelector('table')).toBeNull(); expect(document.body.textContent).not.toMatch(/다음달|앞으로 청약할|끝난 청약/);
    expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['공모주 청약 순서', '균등배정과 비례배정', '꼭 알아둘 점']);
  });
  it('sends people to the page with the company names, since there are none here', () => { show(); expect(screen.getByRole('link', { name: '청약 한눈에 보기' }).getAttribute('href')).toMatch(/^\/subscriptions\/?$/); });
  it('explains deposit, equal and proportional allotment, one-broker rule and refund, each rule with its source', () => {
    show(); const t = document.body.textContent!;
    for (const x of ['증거금', '균등배정', '비례배정', '중복청약', '환불', '청약금액의 50%', '가장 먼저 접수된 청약']) expect(t, x).toContain(x);
    expect(document.querySelector('[data-testid="guide-src"]')).toBeNull(); expect(document.body.textContent).not.toContain('출처');
  });
  it('links to the allotment calculator on the home page, which has that anchor', () => {
    show(); expect(screen.getByRole('link', { name: /몇 주를 받을지/ }).getAttribute('href')).toBe('/#calc');
    expect(readFileSync('src/components/HomeExtras.tsx', 'utf8')).toMatch(/id="calc"[^>]*data-testid="allot"/);
  });
  it('has no casual tone or middot joins', () => { show(); expect(document.body.textContent).not.toMatch(/에요|해요|·/); });
  it('uses the shared page frame', () => { expect(readFileSync('src/components/guide.module.css', 'utf8')).toMatch(/^\.wrap \{ max-width: 1440px; margin: 0 auto; padding: 48px 48px /m); });
});
