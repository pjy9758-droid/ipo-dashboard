// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { IssuesBox } from '@/components/IssuesBox';
import { CompanyDetail } from '@/components/CompanyDetail';
import { rec } from '../helpers/record';

afterEach(cleanup);
const x = { no: '20260101000001', list: [{ t: '모회사가 상장사라 중복상장', a: '모회사가 주주간담회를 열어 의견을 들음', d: true }, { t: '특수관계 회사와의 거래', a: '거래를 끝내고 폐업하기로 함', d: false }] };
describe('상장 과정의 이슈와 조치', () => {
  it('pairs each issue with what the company did, says whether it was done or promised, and links the filing', () => {
    render(<IssuesBox {...x} />); const t = screen.getByTestId('issues').textContent!;
    for (const w of ['상장 과정의 이슈와 조치', '중복상장', '주주간담회', '마침', '약속']) expect(t).toContain(w);
    expect(t).toContain('26.1.1'); expect(t).not.toMatch(/에요|해요|·|해결/);
    expect(screen.getByRole('link', { name: /신고서/ }).getAttribute('href')).toBe('https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260101000001');
  });
  it('the company page shows it only when there is something', () => {
    const r = rec({ id: 'a', name: '가' });
    render(<CompanyDetail record={r} today="2026-12-25" issues={x} />); expect(screen.getByTestId('issues')).toBeTruthy(); cleanup();
    render(<CompanyDetail record={r} today="2026-12-25" issues={{ no: '1', list: [] }} />); expect(screen.queryByTestId('issues')).toBeNull(); cleanup();
    render(<CompanyDetail record={r} today="2026-12-25" />); expect(screen.queryByTestId('issues')).toBeNull();
  });
});
