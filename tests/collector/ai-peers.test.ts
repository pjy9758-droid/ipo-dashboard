import { describe, it, expect } from 'vitest';
import { peerPool, poolText, checkPeers, peersSchema, type PeersOutput } from '../../collector/sources/ai-peers';
import { rec } from '../helpers/record';

const T = '2026-12-20';
const recs = [
  rec({ id: 'a', name: '가열교', listingType: 'general', dates: { listing: '2024-05-02' }, financials: { industry: '일반 목적용 기계 제조업' } as never }),
  rec({ id: 'b', name: '나스팩', listingType: 'spac', dates: { listing: '2024-06-02' } }),
  rec({ id: 'c', name: '다옛날', listingType: 'general', dates: { listing: '2019-03-02' } }),
  rec({ id: 'd', name: '라예정', listingType: 'general', dates: { listing: '2027-01-10' } }),
  rec({ id: 'e', name: '마합병', listingType: 'spac_merger', dates: { listing: '2025-02-02' } }),
  rec({ id: 't', name: '대상', listingType: 'general', dates: { registrationFiled: '2026-12-01' } }),
];
const info = { a: { s: '공랭식 열교환기 제조', t: ['플랜트'] } };

describe('peerPool (유사 딜 후보)', () => {
  it('keeps general and SPAC-merger listings from 2021 up to today, newest first', () => {
    const p = peerPool(recs, info, T);
    expect(p.map(x => x.id)).toEqual(['e', 'a']);
    expect(p[1]).toEqual({ id: 'a', name: '가열교', year: 2024, industry: '일반 목적용 기계 제조업', biz: '공랭식 열교환기 제조' });
  });
  it('writes one line per company for the prompt', () => {
    expect(poolText(peerPool(recs, info, T))).toBe('e | 마합병 | 2025 | - | -\na | 가열교 | 2024 | 일반 목적용 기계 제조업 | 공랭식 열교환기 제조');
  });
});

describe('checkPeers', () => {
  const pool = peerPool(recs, info, T);
  const src = '유사회사로 SNT에너지, 비에이치아이, 한텍을 선정하였습니다. 평균 PER 16.14배';
  const out: PeersOutput = {
    disclosed: { method: 'PER', multiple: '16.14배', criteria: '열교환기 매출 비중', criteria_evidence: '유사회사로 SNT에너지', peers: [{ name: 'SNT에너지', evidence: 'SNT에너지, 비에이치아이' }, { name: '없는회사', evidence: '없는 구절' }], excluded: [] },
    profile: { products: '열교환기', customers: '플랜트 EPC', revenue_model: '수주', export_share: '97%' },
    similar: [{ id: 'a', reason: '같은 열교환기' }, { id: 'zz', reason: '없는 id' }, { id: 't', reason: '자기 자신' }, { id: 'a', reason: '중복' }],
  };
  it('marks each disclosed quote as found or not, and keeps only real, other, unique pool ids (max 5)', () => {
    const c = checkPeers(out, pool, src, 't');
    expect(c.disclosed.criteriaOk).toBe(true);
    expect(c.disclosed.peers.map(p => p.ok)).toEqual([true, false]);
    expect(c.similar).toEqual([{ id: 'a', name: '가열교', reason: '같은 열교환기' }]);
    expect(c.dropped).toEqual(['zz', 't', 'a']);
  });
});

describe('peersSchema', () => {
  it('asks for disclosed peers, a business profile and similar deals', () => {
    const s = peersSchema() as { properties: Record<string, unknown>; required: string[] };
    expect(s.required).toEqual(['disclosed', 'profile', 'similar']);
  });
});

import { toPeers } from '../../collector/sources/ai-peers';
describe('toPeers (사이트에 저장할 모양)', () => {
  it('keeps only quotes found in the filing, drops empty criteria, and keeps the checked similar deals', () => {
    const checked = {
      disclosed: { method: 'PER', multiple: '16.14배', criteria: '열교환기 매출', criteria_evidence: 'x', criteriaOk: false,
        peers: [{ name: 'SNT에너지', ok: true }, { name: '가짜', ok: false }], excluded: [{ name: '한텍2', reason: '적자' }] },
      profile: { products: '', customers: '', revenue_model: '', export_share: '' },
      similar: [{ id: 'a', name: '가열교', reason: '같은 열교환기' }], dropped: [],
    };
    expect(toPeers(checked, 'R1', '2026-12-20', 'claude-opus-5-5')).toEqual({
      rcept: 'R1', at: '2026-12-20', model: 'claude-opus-5-5', method: 'PER', multiple: '16.14배',
      peers: ['SNT에너지'], excluded: [{ name: '한텍2', reason: '적자' }], similar: [{ id: 'a', name: '가열교', reason: '같은 열교환기' }],
    });
  });
});
