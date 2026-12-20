import { describe, it, expect } from 'vitest';
import { peerDictionary, exclusionReasons, reasonKind } from '@/lib/peer-dict';
import type { AiPeers } from '@/lib/ai-peers';
import { rec } from '../helpers/record';

const P = (o: Partial<AiPeers>): AiPeers => ({ rcept: 'R', at: '2026-12-20', model: 'm', method: '', multiple: '', peers: [], excluded: [], similar: [], ...o });
const recs = [
  rec({ id: 'x', name: '인터엑스', dates: { registrationFiled: '2026-11-01', listing: '2026-12-21' }, offer: { valuation: { model: 'PER', multiple: 18.99 } } }),
  rec({ id: 'z', name: '제논', dates: { registrationFiled: '2026-11-20' }, offer: { valuation: { model: 'PER', multiple: 40.96 } } }),
  rec({ id: 'k', name: '케이뱅크', dates: { registrationFiled: '2026-01-10', listing: '2026-03-05' }, offer: { valuation: { model: 'PBR', multiple: 1.8 } } }),
];
const peers = {
  x: P({ peers: ['와이즈넛', '엠아이큐브솔루션'], excluded: [{ name: '노타', reason: '사업 유사성 조건②를 충족하지 못한다' }, { name: '엑셈', reason: '2025년 영업손실로 재무 유사성 미충족' }] }),
  z: P({ peers: ['와이즈넛', 'Brains Technology, Inc.'], excluded: [{ name: '이씨에스', reason: '3월 결산법인' }] }),
  k: P({ peers: ['카카오뱅크'], method: 'PBR', multiple: '1.8배' }),
  gone: P({ peers: ['어딘가'] }),   // ipo.json에 없는 회사는 건너뛴다
};

describe('peerDictionary', () => {
  const d = peerDictionary(peers, recs);
  it('lists each comparable once, most used first, with every offering that used it (newest first)', () => {
    expect(d.map(e => e.name)).toEqual(['와이즈넛', '엠아이큐브솔루션', '카카오뱅크', 'Brains Technology, Inc.']);   // 같은 횟수면 한글 이름 먼저
    expect(d[0]).toEqual({ name: '와이즈넛', count: 2, foreign: false, methods: ['PER'], low: 18.99, high: 40.96,
      uses: [{ id: 'z', company: '제논', date: '2026-11-20', method: 'PER', multiple: 40.96 }, { id: 'x', company: '인터엑스', date: '2026-11-01', method: 'PER', multiple: 18.99 }] });
  });
  it('marks foreign comparables', () => {
    expect(d.find(e => e.name.startsWith('Brains'))!.foreign).toBe(true);
  });
});

describe('exclusionReasons', () => {
  it('sorts each excluded candidate into a reason group, biggest group first', () => {
    expect(reasonKind('2025년 영업손실로 재무 유사성 미충족')).toBe('적자·재무 기준');
    expect(reasonKind('3월 결산법인')).toBe('결산월 다름');
    expect(reasonKind('사업 유사성 조건②를 충족하지 못한다')).toBe('사업이 다름');
    expect(reasonKind('중국계 기업으로 자본시장 환경이 다름')).toBe('해외 기업');
    expect(reasonKind('무언가')).toBe('기타');
    const g = exclusionReasons(peers, recs);
    expect(g.map(x => [x.kind, x.items.length])).toEqual([['결산월 다름', 1], ['사업이 다름', 1], ['적자·재무 기준', 1]]);
    expect(g[1].items[0]).toEqual({ id: 'x', company: '인터엑스', name: '노타', reason: '사업 유사성 조건②를 충족하지 못한다' });
  });
});
