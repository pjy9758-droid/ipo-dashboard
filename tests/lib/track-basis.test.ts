import { describe, it, expect } from 'vitest';
import { trackBasis } from '@/lib/track-basis';

describe('trackBasis: 신고서가 스스로 밝힌 트랙과 그 문장', () => {
  const t = (s: string) => trackBasis(s)?.t;
  it('reads each track from a sentence about the company itself, and keeps the sentence', () => {
    expect(trackBasis('위험이 있습니다. 당사는 코스닥시장 상장요건 중 기술성장특례를 적용 받아 상장예비심사 승인을 득하였습니다. 이에')).toEqual({ t: 'tech', q: '당사는 코스닥시장 상장요건 중 기술성장특례를 적용 받아 상장예비심사 승인을 득하였습니다.' });
    expect(t("당사는 코스닥시장 상장요건 중 기술성장기업 중 '성장성추천' 적용 기업으로 상장예비심사 승인을 득하였습니다.")).toBe('growth');
    expect(t('당사는 코스닥시장 상장요건 중 상장주선인이 성장성을 평가하여 추천한 중소기업에 해당하는 기술성장기업의 적용 을 받아 상장예비심사 승인을 득하였습니다.')).toBe('growth');
    expect(t('당사는 코스닥시장 상장요건 중 기술성장특례(사업모델기업)를 적용 받아 상장예비심사 승인을 득하였습니다.')).toBe('bizmodel');
    expect(t('당사는 「코스닥시장 상장규정」 제6조 제1항 제6호 나목에 의한 이익미실현 요건에 충족하는 기업으로, 경영성과 요건을 면제 받았습니다.')).toBe('unprofitable');
  });
  it('a company that says it is not one is 일반, with that sentence', () => {
    expect(trackBasis('당사는 기술성장기업에 해당하지 않습니다. ')).toEqual({ t: 'general', q: '당사는 기술성장기업에 해당하지 않습니다.' });
    expect(t('동사의 상장예비심사 신청은 기술평가를 기반으로 하며, 별도의 사업모델기업 특례에는 해당하지 않습니다. 당사는 코스닥시장 상장요건 중 기술성장특례를 적용한 기술성장기업입니다.')).toBe('tech');
  });
  it('rules, other companies and passing mentions are not evidence', () => {
    expect(trackBasis('회사가 해당 이익미실현 기업의 상장예비심사청구일부터 3년 이내에 다른 이익미실현 기업의 상장을 주관한 실적이 있고. 기술성장기업의 상장을 위하여 주식을 인수하는 경우입니다. 당사는 새로운 사업모델을 개발하고 있습니다.')).toBeUndefined();
  });
  it('other listings used for the discount, and requirement tables, are not evidence', () => {
    for (const q of ['동사의 할인율 결정 시 2021년 이후 상장한 기술성장기업의 추정 실적 할인율을 감안하여 25.0%로 적용하였습니다.', '당사의 주당 희망 공모가액 산정시 2023년 이후 코스닥시장에 신규상장한 일반기업 및 기술성장기업들의 할인율을 적용하였습니다.',
      '동사와 동일한 제조업에 속하며 2025년 11월 기술성장기업 특례로 코스닥시장에 상장하였습니다.', '당사 충족 현황 혁신기술기업 사업모델기업 주식 분산(택일) ① 소액주주 500명 이상 요건을 충족합니다.', '동사의 할인율은 기술특례 및 이익미실현 트랙을 통해 상장한 기업들을 참고하여 적용하였습니다.']) expect(trackBasis(q), q).toBeUndefined();
    expect(t('당사는 코스닥시장 상장규정 제2조 제31항에 의한 기술성장기업으로, 추정 EBITDA를 할인하여 희망공모가액을 산정하였습니다.')).toBe('tech');
  });
  it('reads the plainer ways of saying it, and the 특례상장 유형 table', () => {
    expect(t('당사는 코스닥시장 상장규정 제2조 제31항에 의한 기술특례를 통한 코스닥시장 상장을 준비중으로 2020년 추정당기순이익 기준으로 산출하였습니다.')).toBe('tech');
    expect(trackBasis('할인율은 신규상장한 일반기업 및 동사와 같은 기술성장기업의 할인율을 종합적으로 고려하여 산정하였습니다.')).toEqual({ t: 'tech', q: '동사와 같은 기술성장기업의 할인율을 종합적으로 고려하여 산정하였습니다.' });
    expect(trackBasis('특례상장 유형 특례상장 적용법규 해당사항 없음 해당사항 없음 이익미실현 트랙 코스닥시장 상장규정 2. 회사의 연혁. 당사는 해당사항 없습니다.')).toEqual({ t: 'unprofitable', q: '특례상장 유형 칸에 ‘이익미실현 트랙’으로 적음' });
    expect(trackBasis('특례상장 유형 특례상장 적용법규 해당사항 없음 해당사항 없음 2. 회사의 연혁.')).toBeUndefined();
  });
  it('starts at the 당사 nearest to the track word, and skips lock-up and table sentences', () => {
    expect(trackBasis('동사의 지분율은 55.90%로 유지될 것으로 예상됨. 경영의 안정적 유지 여부 동사는 기술성장기업 또는 이익미실현기업에 해당되지 않음.')).toEqual({ t: 'general', q: '동사는 기술성장기업 또는 이익미실현기업에 해당되지 않음.' });
    expect(trackBasis('특례상장 유형 특례상장 적용법규 해당사항 없음 기술성장기업의 코스닥시장 특례상장 적용.')!.q).toBe('특례상장 유형 칸에 ‘기술성장기업’으로 적음');
    expect(trackBasis('당사의 최대주주가 보유한 주식은 기술성장기업으로 상장일로부터 1년간 의무보유 설정됩니다. 당사는 상장 후 여러 해 동안 관리종목 지정이 유예되는 기술성장기업으로서 상장예비심사를 청구하였습니다.')!.q).toContain('관리종목 지정이 유예되는');
  });
  it('the legal phrase 성장성을 평가하여 추천한 also covers 사업모델기업: the name in brackets decides', () => {
    expect(trackBasis('당사는 코스닥시장 상장요건 중 상장주선인이 성장성을 평가하여 추천한 중소기업에 해당하는 기술성장기업(사업모델기업)의 적용을 받아 상장예비심사 승인을 득하였습니다.')!.t).toBe('bizmodel');
    expect(trackBasis('당사는 코스닥시장 상장요건 중 상장주선인이 성장성을 평가하여 추천한 중소기업에 해당하는 기술성장기업의 적용을 받아 상장예비심사 승인을 득하였습니다. 당사는 상장요건 중 기술성장기업(사업모델기업)의 적용을 받아 상장예비심사 승인을 득하였습니다.')!.t).toBe('bizmodel');
    expect(trackBasis('당사는 코스닥시장 상장요건 중 상장주선인이 성장성을 평가하여 추천한 중소기업에 해당하는 기술성장기업(성장성 특례상장)의 적용을 받아 상장예비심사 승인을 득하였습니다.')!.t).toBe('growth');
  });
  it('a sentence that only points to the rules below loses to one that says why', () => {
    expect(trackBasis('당사가 적용받는 이익미실현기업 상장요건 관련 규정은 아래와 같습니다. 당사는 최근 사업연도 당기순손실을 기록하여 상장규정의 경영성과 요건 중 이익미실현기업의 상장에 관한 나목의 요건을 충족하고 있어 금번 공모를 진행하게 되었습니다.')!.q).toContain('당기순손실');
  });
  it('starts at the subject of the clause that names the track', () => {
    expect(trackBasis('당사의 수익성은 악화될 수 있으며, 또한 당사는 이익미실현기업으로서 유예기간이 적용됩니다.')!.q).toBe('당사는 이익미실현기업으로서 유예기간이 적용됩니다.');
    expect(trackBasis('동사의 지분율은 유지될 것으로 예상됨. 기술성장기업의 경우 수익실현 시점까지 유지 여부 동사는 기술성장기업에 해당되지 않음.')!.q).toBe('동사는 기술성장기업에 해당되지 않음.');
    expect(trackBasis('당사는 전문평가기관으로부터 당사의 기술 등에 대한 평가를 받아 기술성장기업(기술특례상장)으로서 승인을 득하였습니다.')!.q).toMatch(/^당사는 전문평가기관/);
  });
  it('a long sentence stops at the end of the clause that names the track', () => {
    const q = trackBasis(`당사는 상장규정에 의하여 상장되는 기술성장기업으로서, ${'관리종목 지정 요건이 유예되며 '.repeat(20)}적용됩니다.`)!.q;
    expect(q).toBe('당사는 상장규정에 의하여 상장되는 기술성장기업으로서 (이하 생략)');
  });
  it('knows more ways of saying no', () => {
    expect(t('당사는 기술성평가를 통한 기술특례 상장기업이 아님에도 불구하고, 세포치료제 사업부의 예상 당기순이익을 적용하였습니다.')).toBe('general');
    expect(t('당사는 외국기업으로서 기술성장기업의 요건으로 코스닥 상장을 하지 않습니다.')).toBe('general');
  });
  it('a direct statement beats a passing one: tech grade listing that once says 성장성 특례상장', () => {
    expect(t('당사는 코스닥시장 상장요건 중 전문평가기관의 기술 등에 대한 평가를 받아 기술성장기업(기술 특례상장)으로서 상장예비심사 승인을 득하였습니다. 당사 또한 기술성장기업(성장성 특례상장)으로서 완화된 외형요건을 적용받았습니다.')).toBe('tech');
  });
});

describe('특례상장 유형 칸만 있는 신고서', () => {
  it('reads the box whose header has no 적용법규 column (제일엠앤에스)', () => {
    const b = '차. 회사의 주권상장(또는 등록ㆍ지정)여부 및 특례상장에 관한 사항 주권상장(또는 등록,지정) 현황 주권상장(또는 등록,지정) 일자 특례상장 유형 - - 이익미실현기업의코스닥시장 상장 2. 회사의 연혁';
    expect(trackBasis(b)).toEqual({ t: 'unprofitable', q: '특례상장 유형 칸에 ‘이익미실현기업’으로 적음' });
  });
});
