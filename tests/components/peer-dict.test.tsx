// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { PeerDictBoard } from '@/components/PeerDictBoard';
import { SiteNav } from '@/components/SiteNav';
import type { AiPeers } from '@/lib/ai-peers';
import { rec } from '../helpers/record';

afterEach(cleanup);
const P = (o: Partial<AiPeers>): AiPeers => ({ rcept: 'R', at: '2026-12-20', model: 'm', method: '', multiple: '', peers: [], excluded: [], similar: [], ...o });
const recs = [
  rec({ id: 'x', name: '인터엑스', dates: { registrationFiled: '2026-11-01' }, offer: { valuation: { model: 'PER', multiple: 18.99 } } }),
  rec({ id: 'z', name: '제논', dates: { registrationFiled: '2026-11-20' }, offer: { valuation: { model: 'PER', multiple: 40.96 } } }),
  rec({ id: 'k', name: '케이뱅크', dates: { registrationFiled: '2026-01-10' }, offer: { valuation: { model: 'PBR', multiple: 1.8 } } }),
];
const peers = {
  x: P({ peers: ['와이즈넛', '엠아이큐브솔루션'], excluded: [{ name: '노타', reason: '사업 유사성 조건②를 충족하지 못한다' }] }),
  z: P({ peers: ['와이즈넛'], excluded: [{ name: '이씨에스', reason: '3월 결산법인' }] }),
  k: P({ peers: ['카카오뱅크'] }),
};
const rows = () => screen.getAllByTestId('peer-row').map(r => r.querySelector('[data-testid="peer-name"]')!.textContent);

describe('비교회사 사전', () => {
  it('lists comparables by how often filings used them, with the multiple range and the offerings', () => {
    render(<PeerDictBoard peers={peers} records={recs} asOf="2026-12-20" />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('비교회사');
    expect(screen.getByTestId('peers-wip').textContent).toContain('업데이트 중');
    expect(rows()).toEqual(['와이즈넛', '엠아이큐브솔루션', '카카오뱅크']);
    const top = screen.getAllByTestId('peer-row')[0];
    expect(top.textContent).toContain('2건');
    expect(top.textContent).toContain('PER 18.99~40.96배');
    expect(within(top).getByRole('link', { name: '제논' }).getAttribute('href')).toMatch(/\/company\/z\/?$/);
  });
  it('searches by comparable or offering name, and filters by valuation method', () => {
    render(<PeerDictBoard peers={peers} records={recs} asOf="2026-12-20" />);
    fireEvent.change(screen.getByLabelText('비교회사·공모회사 검색'), { target: { value: '제논' } });
    expect(rows()).toEqual(['와이즈넛']);
    fireEvent.change(screen.getByLabelText('비교회사·공모회사 검색'), { target: { value: '' } });
    fireEvent.click(within(screen.getByRole('group', { name: '평가 방법' })).getByRole('button', { name: 'PBR' }));
    expect(rows()).toEqual(['카카오뱅크']);
  });
  it('groups the excluded candidates by reason', () => {
    render(<PeerDictBoard peers={peers} records={recs} asOf="2026-12-20" />);
    const ex = screen.getByTestId('excluded');
    expect(within(ex).getAllByTestId('reason-group').map(g => g.querySelector('summary')!.textContent)).toEqual(['결산월 다름 1건', '사업이 다름 1건']);
    expect(ex.textContent).toContain('노타');
  });
  it('is the second tab under 유사 딜', () => {
    render(<SiteNav current="peers" />);
    const sub = screen.getByTestId('nav-sub');
    expect([...sub.querySelectorAll('a')].map(a => a.textContent)).toEqual(['유사 딜', '비교회사 사전']);
    expect(within(sub).getByRole('link', { name: '비교회사 사전' }).getAttribute('href')).toMatch(/^\/peers\/?$/);
  });
});
