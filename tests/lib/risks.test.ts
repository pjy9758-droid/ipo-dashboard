import { describe, it, expect } from 'vitest';
import { riskCategory, riskBenchmark } from '@/lib/risks';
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
  const rs = [rec({ id: 'a', name: '가로봇' }), rec({ id: 'b', name: '나로봇' }), rec({ id: 'c', name: '다바이오' })];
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
