import { describe, it, expect } from 'vitest';
import { aiExcerpts, evidenceFound, costUsd, briefSchema } from '../../collector/sources/ai-brief';

const TOC = '목차 1. 사업의 개요 ..... 12 2. 주요 제품 ..... 14 III. 투자위험요소 ..... 30 IV. 인수인의 의견 ..... 40 ';
const AMEND = '정정신고서 정정 사항 항목 정정 전 정정 후 공모희망가액 18,000원~20,000원 15,000원~18,000원 수요예측일 2026.12.08 2027.01.15 ';
const BODY = '대표이사 등의 확인 ... III. 투자위험요소 1. 사업위험 가. 고객 집중 위험 당사 매출의 61%가 상위 2개 고객사에서 발생합니다. 나. 경쟁 위험 위험 위험 위험 '
  + 'IV. 인수인의 의견 공모가격 산정 비교회사 4개사의 PER 32.1배를 적용하고 할인율 28.0%를 적용했습니다. '
  + 'II. 사업의 내용 1. 사업의 개요 당사는 산업용 협동로봇을 제조합니다. 2. 주요 제품 협동로봇 A 3. 원재료';

describe('aiExcerpts', () => {
  const ex = aiExcerpts(TOC + AMEND + BODY);
  it('takes the correction table before the confirmed body', () => {
    expect(ex.amendment).toContain('정정 전');
    expect(ex.amendment).toContain('15,000원~18,000원');
    expect(ex.amendment).not.toContain('협동로봇');
  });
  it('takes the business section past the table of contents', () => {
    expect(ex.business).toContain('산업용 협동로봇을 제조합니다');
  });
  it('takes the risk section, not the contents line', () => {
    expect(ex.risk).toContain('상위 2개 고객사');
  });
  it('takes the pricing section with comparable companies', () => {
    expect(ex.valuation).toContain('PER 32.1배');
  });
  it('has no correction table for a first filing', () => {
    expect(aiExcerpts(TOC + BODY).amendment).toBeUndefined();
  });
});

describe('evidenceFound', () => {
  it('matches a quote despite spacing differences', () => {
    expect(evidenceFound('매출의  61%가 상위 2개\n고객사', BODY)).toBe(true);
  });
  it('rejects a quote that is not in the source', () => {
    expect(evidenceFound('매출의 90%가 해외', BODY)).toBe(false);
  });
  it('rejects an empty quote', () => {
    expect(evidenceFound('', BODY)).toBe(false);
  });
});

describe('costUsd', () => {
  it('prices Opus 5.5 at $4 in, $20 out, $0.20 cache read per million', () => {
    expect(costUsd({ input_tokens: 1_000_000, output_tokens: 100_000, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(4 + 2 + 0.2, 6);
  });
});

describe('briefSchema', () => {
  it('limits themes to the given list and closes every object', () => {
    const s = briefSchema(['로봇', '2차전지']) as any;
    expect(s.properties.themes.items.enum).toEqual(['로봇', '2차전지']);
    expect(s.additionalProperties).toBe(false);
    expect(s.properties.risks.items.additionalProperties).toBe(false);
    expect(s.required).toEqual(Object.keys(s.properties));
  });
});

import { briefDoc, briefTargets, toBrief } from '../../collector/sources/ai-brief';
import { rec } from '../helpers/record';

describe('briefDoc', () => {
  it('reads the latest amended filing, else the first filing', () => {
    const list = [{ rceptNo: '3', title: '[기재정정]증권신고서(지분증권)' }, { rceptNo: '2', title: '[발행조건확정]증권신고서(지분증권)' },
      { rceptNo: '1', title: '[기재정정]증권신고서(지분증권)' }];
    expect(briefDoc(list, '0')).toBe('3');
    expect(briefDoc([{ rceptNo: '9', title: '투자설명서' }], '0')).toBe('0');
    expect(briefDoc(undefined, '0')).toBe('0');
  });
});

describe('briefTargets', () => {
  const T = '2026-12-19';
  const a = rec({ id: 'a', name: '가', listingType: 'general', dates: { registrationFiled: '2026-12-01' } });
  const b = rec({ id: 'b', name: '나', listingType: 'general', dates: { registrationFiled: '2026-11-01' } });
  const old = rec({ id: 'o', name: '옛', listingType: 'general', dates: { registrationFiled: '2026-06-01' } });
  const spac = rec({ id: 's', name: '스', listingType: 'spac', dates: { registrationFiled: '2026-12-10' } });
  const doc = (r: { id: string }) => (r.id === 'b' ? 'B2' : `${r.id.toUpperCase()}1`);
  it('picks recent general offerings, newest first, skipping old ones and SPACs', () => {
    expect(briefTargets([b, old, spac, a], {}, T, doc, 10).map(x => x.r.id)).toEqual(['a', 'b']);
  });
  it('skips a company already summarised from the same filing, redoes it after a new amendment', () => {
    expect(briefTargets([a, b], { a: { rcept: 'A1' }, b: { rcept: 'B1' } }, T, doc, 10).map(x => [x.r.id, x.rcept])).toEqual([['b', 'B2']]);
  });
  it('stops at the limit', () => {
    expect(briefTargets([a, b], {}, T, doc, 1)).toHaveLength(1);
  });
});

describe('toBrief', () => {
  const out = { summary: '협동로봇을 만든다.', summary_evidence: '협동로봇', valuation_note: 'PER 32.1배', valuation_evidence: 'PER 32.1배',
    risks: [{ title: '고객 집중', detail: '61%', evidence: '상위 2개 고객사' }, { title: '지어냄', detail: '?', evidence: '해외 매출 90%' }],
    themes: ['로봇'], theme_reason: '주력', amendment: { changed: false, items: [], note: '' } };
  it('keeps what the page shows and marks each risk by whether its quote is in the filing', () => {
    const b = toBrief(out, BODY, '2026', '2026-12-19', 'claude-opus-5-5');
    expect(b).toMatchObject({ rcept: '2026', at: '2026-12-19', summary: '협동로봇을 만든다.', themes: ['로봇'], summaryOk: true, valuationOk: true });
    expect(b.risks.map(x => x.ok)).toEqual([true, false]);
    expect(b).not.toHaveProperty('summary_evidence');
  });
});

describe('aiExcerpts valuation length', () => {
  it('reads a longer pricing section when asked (peer table sits far down)', () => {
    const doc = '공모가격 산정 비교회사 PER 할인율 ' + '가'.repeat(20000) + ' 최종 비교회사 와이즈넛 비아이매트릭스';
    expect(aiExcerpts(doc).valuation).not.toContain('와이즈넛');
    expect(aiExcerpts(doc, { valMax: 40000 }).valuation).toContain('와이즈넛');
  });
});
