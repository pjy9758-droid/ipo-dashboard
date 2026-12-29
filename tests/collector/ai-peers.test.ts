import { describe, it, expect } from 'vitest';
import { peerPool, poolText, checkPeers, peersSchema, type PeersOutput } from '../../collector/sources/ai-peers';
import type { ListedCorp } from '../../collector/sources/corp-list';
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
  it('writes one line per listed company, marking recent IPOs with their id, and adds IPOs missing from the list', () => {
    const corps: ListedCorp[] = [
      { name: '가열교', market: 'KOSDAQ', code: '1', industry: '기계', products: '열교환기', listed: '2024-05-02' },
      { name: '한텍', market: 'KOSDAQ', code: '2', industry: '기계', products: '열교환기, 압력용기', listed: '2016-01-01' },
    ];
    expect(poolText(peerPool(recs, info, T), corps)).toBe(
      '가열교 | 코스닥 | 기계 | 열교환기 | IPO 2024 id=a | 공랭식 열교환기 제조\n'
      + '한텍 | 코스닥 | 기계 | 열교환기, 압력용기\n'
      + '마합병 | - | - | - | IPO 2025 id=e');
  });
});

describe('checkPeers', () => {
  const pool = peerPool(recs, info, T);
  const src = '유사회사로 SNT에너지, 비에이치아이, 한텍을 선정하였습니다. 평균 PER 16.14배';
  const out: PeersOutput = {
    disclosed: { method: 'PER', multiple: '16.14배', criteria: '열교환기 매출 비중', criteria_evidence: '유사회사로 SNT에너지', peers: [{ name: 'SNT에너지', evidence: 'SNT에너지, 비에이치아이' }, { name: '없는회사', evidence: '없는 구절' }], excluded: [] },
    profile: { products: '열교환기', customers: '플랜트 EPC', revenue_model: '수주', export_share: '97%' },
    similar: [{ id: 'a', reason: '같은 열교환기' }, { id: 'zz', reason: '없는 id' }, { id: 't', reason: '자기 자신' }, { id: 'a', reason: '중복' }],
    listed: [{ name: '한텍', reason: '같은 열교환기' }, { name: '없는상장사', reason: 'x' }, { name: '대상', reason: '자기 자신' }, { name: '한텍', reason: '중복' }],
  };
  const corps: ListedCorp[] = [{ name: '한텍', market: 'KOSDAQ', code: '2', industry: '기계', products: '열교환기', listed: '2016-01-01' }, { name: '대상', market: 'KOSDAQ', code: '3', industry: '기계', products: 'x', listed: '2026-12-30' }];
  it('marks each disclosed quote as found or not, and keeps only real, other, unique pool ids (max 5)', () => {
    const c = checkPeers(out, pool, src, 't', corps, '대상');
    expect(c.disclosed.criteriaOk).toBe(true);
    expect(c.disclosed.peers.map(p => p.ok)).toEqual([true, false]);
    expect(c.similar).toEqual([{ id: 'a', name: '가열교', reason: '같은 열교환기' }]);
    expect(c.dropped).toEqual(['zz', 't', 'a']);
    expect(c.listed).toEqual([{ name: '한텍', market: 'KOSDAQ', industry: '기계', reason: '같은 열교환기' }]);
  });
});

describe('peersSchema', () => {
  it('asks for disclosed peers, a business profile and similar deals', () => {
    const s = peersSchema() as { properties: Record<string, unknown>; required: string[] };
    expect(s.required).toEqual(['disclosed', 'profile', 'listed', 'similar']);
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
      listed: [{ name: '한텍', market: 'KOSDAQ' as const, industry: '기계', reason: '같은 열교환기' }],
    };
    expect(toPeers(checked, 'R1', '2026-12-20', 'claude-opus-5-5')).toEqual({
      rcept: 'R1', at: '2026-12-20', model: 'claude-opus-5-5', method: 'PER', multiple: '16.14배',
      peers: ['SNT에너지'], excluded: [{ name: '한텍2', reason: '적자' }], similar: [{ id: 'a', name: '가열교', reason: '같은 열교환기' }],
      listed: [{ name: '한텍', market: 'KOSDAQ', industry: '기계', reason: '같은 열교환기' }],
    });
  });
});

import { peersTargets } from '../../collector/sources/ai-peers';
describe('peersTargets', () => {
  const rs = [
    rec({ id: 'n1', name: '새공모', listingType: 'general', dates: { registrationFiled: '2026-12-01' } }),
    rec({ id: 'o1', name: '작년상장', listingType: 'general', dates: { registrationFiled: '2025-03-01', listing: '2025-04-01' } }),
    rec({ id: 'old', name: '옛날', listingType: 'general', dates: { registrationFiled: '2023-03-01', listing: '2023-04-01' } }),
    rec({ id: 'sp', name: '스팩', listingType: 'spac', dates: { registrationFiled: '2026-11-01' } }),
    rec({ id: 'done', name: '이미함', listingType: 'general', dates: { registrationFiled: '2026-10-01' } }),
    rec({ id: 'nodoc', name: '문서없음', listingType: 'general', dates: { registrationFiled: '2026-09-01' } }),
  ];
  const doc = (r: { id: string }) => (r.id === 'nodoc' ? undefined : `R-${r.id}`);
  it('picks general offerings filed or listed since the start date, newest first, skipping ones done on the same filing', () => {
    expect(peersTargets(rs, { done: { rcept: 'R-done' } }, doc, 10, '2025-01-01').map(x => x.r.id)).toEqual(['n1', 'o1']);
  });
  it('redoes a company when a newer filing exists, and respects the limit', () => {
    expect(peersTargets(rs, { done: { rcept: 'R-a' } }, doc, 2, '2025-01-01').map(x => x.r.id)).toEqual(['n1', 'done']);
  });
  it('마지막 신고서로 읽은 회사를 처음 신고서로 되돌리지 않는다 (2026-12-29)', () => {
    const no = () => '20260601000001';
    expect(peersTargets([rs[4]], { done: { rcept: '20260801000001' } }, no, 10, '2025-01-01')).toEqual([]);
    expect(peersTargets([rs[4]], { done: { rcept: '20260501000001' } }, no, 10, '2025-01-01')).toHaveLength(1);
  });
});

import { disclosedSchema, mergeDisclosed, tidyName, tidyText } from '../../collector/sources/ai-peers';
describe('비교회사만 마지막 신고서로 다시 읽기', () => {
  const prev = { rcept: '1', at: '2026-12-21', model: 'm', method: 'PER', multiple: '21.25배', criteria: '옛 기준', peers: ['가', '나'], excluded: [], similar: [{ id: 'x', name: '엑스', reason: 'r' }], listed: [] };
  const src = '최종 비교회사 가 선정 기준은 매출 평균 PER 14.86배';
  const out = (peers: { name: string; evidence: string }[]) => ({ method: 'PER 방식', multiple: '14.86배', criteria: '새 기준', criteria_evidence: '선정 기준은 매출', peers, excluded: [{ name: '나', reason: '적자' }] });
  it('평가 내용만 바꾸고, AI가 고른 비슷한 회사는 그대로 둔다', () => {
    const r = mergeDisclosed(prev, out([{ name: '가', evidence: '비교회사 가' }]), src, '2', '2026-12-29', 'n')!;
    expect(r).toMatchObject({ rcept: '2', at: '2026-12-29', method: 'PER 방식', multiple: '14.86배', criteria: '새 기준', peers: ['가'], excluded: [{ name: '나', reason: '적자' }], similar: prev.similar });
  });
  it('원문에서 확인되는 비교회사가 하나도 없거나 배수가 비면 옛 값을 버리지 않는다', () => {
    expect(mergeDisclosed(prev, out([{ name: '다', evidence: '없는 구절' }]), src, '2', 'd', 'n')).toBeNull();
    expect(mergeDisclosed(prev, { ...out([{ name: '가', evidence: '비교회사 가' }]), multiple: '' }, src, '2', 'd', 'n')).toBeNull();
  });
  it('회사 이름은 다른 화면과 같게, 작업용 문장은 빼고 저장한다', () => {
    expect(tidyName('한국항공우주산업㈜', ['한국항공우주'])).toBe('한국항공우주'); expect(tidyName('(주)넥스틴')).toBe('넥스틴'); expect(tidyName('주식회사 와이즈넛', ['와이즈넛'])).toBe('와이즈넛'); expect(tidyName('Global Unichip Corp.', ['Global Unichip Corp'])).toBe('Global Unichip Corp');
    expect(tidyName('㈜아스트, 하이즈항공㈜')).toBe('아스트, 하이즈항공');
    expect(tidyText('평균 PER은 30.87배이다(LTM 기준). 비교회사별 PER 수치는 발췌문에 없다. 주식수는 8,925,821주이다.')).toBe('평균 PER은 30.87배이다(LTM 기준). 주식수는 8,925,821주이다.');
    expect(tidyText('PER 40.96배를 적용한다(비교회사별 PER은 발췌문에 기재되지 않음). 순이익은 4,995백만원이다.')).toBe('PER 40.96배를 적용한다. 순이익은 4,995백만원이다.');
  });
  it('묻는 칸은 신고서에 적힌 것뿐이다', () => { expect(Object.keys((disclosedSchema() as { properties: object }).properties)).toEqual(['method', 'multiple', 'criteria', 'criteria_evidence', 'peers', 'excluded']); });
});
