import { describe, it, expect } from 'vitest';
import { riskCategory, riskBenchmark, trackFromText } from '@/lib/risks';
import { rec } from '../helpers/record';

describe('riskCategory', () => {
  it('puts common risk titles into plain categories', () => {
    expect(riskCategory('국내외 경기 변동에 따른 불확실성 관련 위험')).toBe('경기·전방산업');
    expect(riskCategory('전방시장 성장 둔화에 따른 위험')).toBe('경기·전방산업');
    expect(riskCategory('시장 내 경쟁심화에 따른 위험')).toBe('경쟁 심화');
    expect(riskCategory('특정 거래처 매출 편중에 따른 위험')).toBe('매출처 편중');
    expect(riskCategory('주요 원재료 가격변동 관련 위험')).toBe('원재료·공급망');
    expect(riskCategory('생산 공장 설립을 위한 추가 자금 조달 관련 위험')).toBe('자금 조달·공모자금');
    expect(riskCategory('지적재산권 관련 위험')).toBe('지식재산권');
    expect(riskCategory('기술성장특례 적용 기업에 따른 이익 미실현 관련 위험')).toBe('기술특례·이익 미실현');
    expect(riskCategory('사업계획에 근거한 추정손익 미달성 위험')).toBe('수익성·추정 실적');
    expect(riskCategory('관리종목 지정 및 상장폐지 위험')).toBe('관리종목·상장폐지');
    expect(riskCategory('매출채권 회수 지연 및 손상 관련 위험')).toBe('매출채권·재고');
    expect(riskCategory('핵심연구인력 유출 관련 위험')).toBe('핵심 인력');
    expect(riskCategory('내부 정보관리 미흡 위험')).toBe('내부통제·공시');
    expect(riskCategory('환율 변동에 따른 위험')).toBe('환율');
    expect(riskCategory('특이한 무엇 위험')).toBe('그 밖의 위험');
  });
});

describe('riskBenchmark', () => {
  const rs = [rec({ id: 'a', name: '가로봇', dates: { listing: '2026-02-01' } }), rec({ id: 'b', name: '나로봇', dates: { listing: '2025-02-01' } }), rec({ id: 'c', name: '다바이오' })];
  const risks = {
    a: { b: ['시장 내 경쟁심화에 따른 위험', '환율 변동에 따른 위험'], c: ['핵심연구인력 유출 관련 위험'], e: ['상장 이후 유통물량 출회 관련 위험'] },
    b: { b: ['산업 내 경쟁 심화에 따른 위험'], c: [], e: [] },
    c: { none: true as const },
  };
  it('ranks categories by the share of companies that wrote them, with example titles', () => {
    const out = riskBenchmark(rs, risks);
    expect(out.companies).toBe(2);   // 위험요소를 읽은 회사만
    expect(out.rows[0]).toMatchObject({ category: '경쟁 심화', count: 2, share: 1 });
    expect(out.rows[0].examples.map(e => e.name)).toEqual(['가로봇', '나로봇']);
    expect(out.rows.find(r => r.category === '핵심 인력')).toMatchObject({ count: 1, share: 0.5 });
  });
  it('leaves out the boilerplate 기타위험 section', () => {
    expect(riskBenchmark(rs, risks).rows.some(r => r.examples.some(e => e.title.includes('유통물량')))).toBe(false);
  });
});

import { riskKey, themeTitles } from '@/lib/risks';

describe('riskBenchmark 예시는 정한 날 뒤 상장사, 공통 문구 제외', () => {
  const rs = [
    rec({ id: 'o', name: '옛회사', dates: { listing: '2023-05-01' } }),
    rec({ id: 'n1', name: '새회사일', dates: { listing: '2025-03-01' } }),
    rec({ id: 'n2', name: '새회사이', dates: { listing: '2026-06-01' } }),
    rec({ id: 'n3', name: '새회사삼', dates: { listing: '2026-09-01' } }),
  ];
  const risks = {
    o: { b: ['고유한 경쟁 심화 위험 옛날'], c: [], e: [] },
    n1: { b: ['시장 내 경쟁 심화에 따른 위험', '경쟁사 저가 공세로 인한 점유율 하락 위험'], c: [], e: [] },
    n2: { b: ['시장 내 경쟁심화 관련 위험'], c: [], e: [] },
    n3: { b: ['시장 내 경쟁 심화 위험'], c: [], e: [] },
  };
  it('takes examples only from listings since the given day, newest first', () => {
    expect(riskBenchmark(rs, risks, '2022-01-01').rows.find(r => r.category === '경쟁 심화')!.examples.map(e => e.name)).toEqual(['새회사일', '옛회사']);
    const row = riskBenchmark(rs, risks, '2025-01-01').rows.find(r => r.category === '경쟁 심화')!;
    expect(row.count).toBe(4);
    expect(row.examples.some(e => e.name === '옛회사')).toBe(false);
  });
  it('drops a title that three or more companies wrote the same way', () => {
    const row = riskBenchmark(rs, risks, '2025-01-01').rows.find(r => r.category === '경쟁 심화')!;
    expect(row.examples.map(e => e.title)).toEqual(['경쟁사 저가 공세로 인한 점유율 하락 위험']);
  });
});

describe('riskKey', () => {
  it('ignores spacing and the 관련/에 따른 위험 ending', () => {
    expect(riskKey('시장 내 경쟁 심화에 따른 위험')).toBe(riskKey('시장내 경쟁심화 관련 위험'));
    expect(riskKey('시장 내 경쟁 심화 위험')).toBe(riskKey('시장 내 경쟁심화로 인한 위험'));
  });
});

describe('themeTitles (테마 회사들이 쓴 제목, 많이 쓴 순)', () => {
  const rs = [rec({ id: 'a', name: '가' }), rec({ id: 'b', name: '나' }), rec({ id: 'c', name: '다' })];
  const risks = {
    a: { b: ['배터리 수요 둔화 위험', '원재료 가격 변동 위험'], c: [], e: ['유통물량 위험'] },
    b: { b: ['배터리 수요 둔화에 따른 위험'], c: ['원재료 가격 변동 관련 위험'], e: [] },
    c: { b: ['배터리 수요 둔화 관련 위험'], c: [], e: [] },
  };
  it('groups the same title, counts companies, most used first, without 기타위험', () => {
    const t = themeTitles(rs, risks);
    expect(t[0]).toMatchObject({ count: 3, category: '경기·전방산업' });
    expect(t[0].companies.map(c => c.name)).toEqual(['가', '나', '다']);
    expect(t[1].count).toBe(2);
    expect(t.some(x => x.title.includes('유통물량'))).toBe(false);
  });
  it('leaves out titles only one company wrote', () => {
    expect(themeTitles([rs[0]], risks)).toEqual([]);
  });
});

import { trackFromRisks, applyRiskTracks } from '@/lib/risks';

describe('trackFromRisks (위험요소 제목으로 특례 상장 가리기)', () => {
  const h = (...e: string[]) => ({ b: [], c: [], e });
  it('finds the special listing track from 기타위험 titles', () => {
    expect(trackFromRisks(h('기술성장기업(기술특례상장) 상장요건 적용 위험'))).toBe('tech');
    expect(trackFromRisks(h('기술성장특례 적용 기업에 따른 이익 미실현 관련 위험'))).toBe('tech');
    expect(trackFromRisks(h('기술성장기업(혁신기술기업) 상장요건 적용 위험'))).toBe('tech');
    expect(trackFromRisks(h('이익미실현기업 상장 관련 위험'))).toBe('unprofitable');
    expect(trackFromRisks(h('성장성 추천 특례 상장 관련 위험'))).toBe('growth');
    expect(trackFromRisks(h('사업모델 특례 상장 관련 위험'))).toBe('bizmodel');
  });
  it('gives nothing when no title mentions a special track', () => {
    expect(trackFromRisks(h('상장 이후 유통물량 출회 관련 위험'))).toBeUndefined();
  });
});

import type { TrackBases } from '@/lib/track-basis';
import { trackReason } from '@/lib/risks';
describe('trackReason: 상세페이지에 보여 줄 근거', () => {
  const h = { b: [], c: [], e: ['기술성장기업 특례 적용에 따른 관리종목 지정 위험'] };
  it('quotes the filing, else the risk title, else says no such sentence was found', () => {
    expect(trackReason('tech', { t: 'tech', q: '당사는 기술성장특례를 적용받았습니다.' }, h)).toEqual({ by: '증권신고서', q: '당사는 기술성장특례를 적용받았습니다.' });
    expect(trackReason('tech', { none: true }, h)).toEqual({ by: '증권신고서 투자위험 제목', q: '기술성장기업 특례 적용에 따른 관리종목 지정 위험' });
    expect(trackReason('general', { none: true }, undefined)).toEqual({ by: '증권신고서', q: '특례 상장을 적용받는다는 문장 없음' });
    expect(trackReason('tech', { t: 'growth', q: '다른 트랙 문장' }, undefined)).toBeUndefined();
    expect(trackReason('general', undefined, undefined)).toBeUndefined();
  });
});

describe('applyRiskTracks', () => {
  const R = { t: { b: [], c: [], e: ['기술성장기업 특례 적용에 따른 관리종목 지정 위험'] }, g: { b: [], c: [], e: ['유통물량 위험'] } };
  it('a 기술특례 risk title overrides a guessed 일반', () => {
    const [x] = applyRiskTracks([rec({ id: 't', track: 'general' })], R);
    expect(x.track).toBe('tech');
  });
  it('일반 stays only when the risk titles were read and show no special track', () => {
    const [g, u] = applyRiskTracks([rec({ id: 'g', track: 'general' }), rec({ id: 'u', track: 'general' })], R);
    expect(g.track).toBe('general');
    expect(u.track).toBeUndefined();   // 위험요소를 못 읽은 회사의 '일반'은 짐작이라 지운다
  });
  it('a filing read in full with neither a sentence nor a risk title is 일반, whatever the first guess was', () => {
    expect(applyRiskTracks([rec({ id: 'x', track: 'tech' }), rec({ id: 'y' })], {}, { x: { none: true }, y: { none: true } }).map(r => r.track)).toEqual(['general', 'general']);
  });
  it('코스닥 special tracks do not apply to a 코스피 listing', () => {
    expect(applyRiskTracks([rec({ id: 'k', market: 'KOSPI', track: 'general' })], {}, { k: { t: 'tech', q: '당사는 코스닥시장 …' } })[0].track).toBe('general');
  });
  it('the sentence in which the filing names its own track beats the risk titles', () => {
    const f = (b: TrackBases) => applyRiskTracks([rec({ id: 'g', track: 'tech' })], R, b)[0].track;
    expect(f({ g: { t: 'growth', q: '당사는 …' } })).toBe('growth'); expect(f({ g: { none: true } })).toBe('general'); expect(f({})).toBe('tech');
  });
  it('keeps a special track found in the filing even without risk titles', () => {
    expect(applyRiskTracks([rec({ id: 'x', track: 'tech' })], R)[0].track).toBe('tech');
  });
});

describe('trackFromRisks: 본문에서 찾은 특례 문구', () => {
  it('falls back to the track word found in the section text', () => {
    expect(trackFromRisks({ b: ['당사는 의약품을 생산하고 있습니다.'], c: [], e: [], k: 'tech' })).toBe('tech');
  });
  it('titles win over the text word', () => {
    expect(trackFromRisks({ b: ['이익미실현기업 상장 관련 위험'], c: [], e: [], k: 'tech' })).toBe('unprofitable');
  });
});


describe('trackFromText는 회사 자신을 가리킬 때만', () => {
  it('ignores the listing-rule wording that any filing quotes', () => {
    expect(trackFromText('「코스닥시장 상장규정」제26조제7항제1호에 따른 기술성장기업의 상장을 위하여 주식을 인수하는 경우 수요예측을 거쳐야 합니다.')).toBeUndefined();
    expect(trackFromText('기술성장기업은 관리종목 지정 기준이 완화됩니다. 당사는 일반 기업으로 상장합니다.')).toBeUndefined();
  });
  it('reads the company calling itself a 기술성장기업', () => {
    expect(trackFromText('당사는 코스닥시장 상장규정 제2조 제31항에 의한 기술성장기업으로, 최근 사업연도 당기순손실을 시현하였습니다.')).toBe('tech');
    expect(trackFromText('당사는 기술성장기업으로서 일반 코스닥 상장기업에 비하여 완화된 기준을 적용 받습니다.')).toBe('tech');
  });
});
