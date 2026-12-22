import { describe, it, expect } from 'vitest';
import { trackLabel } from '@/lib/format';
import { rec } from '../helpers/record';

describe('trackLabel', () => {
  it('general listings show their track; other listing types show the type', () => {
    expect(trackLabel(rec({ track: 'tech' }))).toBe('기술특례');
    expect(trackLabel(rec({ track: 'general' }))).toBe('일반');   // 신고서 위험요소를 읽고 특례 제목이 없던 회사
    expect(trackLabel(rec({ track: 'growth' }))).toBe('성장성 추천');
    expect(trackLabel(rec({ listingType: 'spac', track: 'general' }))).toBe('스팩');
    expect(trackLabel(rec({}))).toBeUndefined();
  });
});

describe('valuation method names', () => {
  it('drops the parenthetical note so one method has one name', async () => {
    const { valuationText, canonModel } = await import('@/lib/format');
    expect(canonModel('PER(주가수익비율)')).toBe('PER');
    expect(canonModel(' EV / EBITDA ')).toBe('EV/EBITDA');
    expect(valuationText({ model: 'PER(주가수익비율)', multiple: 12.34 })).toMatchObject({ main: 'PER', sub: '12.3배' });
  });
});

import { gwaWa } from '@/lib/format';
describe('gwaWa (과/와)', () => {
  it('picks 과 after a final consonant and 와 after a vowel', () => {
    expect(gwaWa('디티에스')).toBe('와');
    expect(gwaWa('삼성전자')).toBe('와');
    expect(gwaWa('케이뱅크')).toBe('와');
    expect(gwaWa('엘지씨엔에스')).toBe('와');
    expect(gwaWa('한텍')).toBe('과');
    expect(gwaWa('에이피알')).toBe('과');
  });
  it('falls back to 과(와) when the name ends in a non-Korean letter', () => {
    expect(gwaWa('LG CNS')).toBe('과(와)');
  });
});

import { reasonWithoutName } from '@/lib/format';
describe('reasonWithoutName', () => {
  it('drops a leading "회사명:" the AI repeated', () => {
    expect(reasonWithoutName('엔켐: 이차전지 전해액 제조사', '엔켐')).toBe('이차전지 전해액 제조사');
    expect(reasonWithoutName('엔켐 : 전해액', '엔켐')).toBe('전해액');
    expect(reasonWithoutName('엔켐은 전해액 회사', '엔켐')).toBe('엔켐은 전해액 회사');
    expect(reasonWithoutName('전해액 회사', '엔켐')).toBe('전해액 회사');
  });
});

import { cleanBizSummary } from '@/lib/format';
describe('cleanBizSummary', () => {
  it('hides glossary text and cut-off sentences already stored', () => {
    expect(cleanBizSummary('[주요 용어 설명] 용어 내용 OEM 주문자')).toBe('');
    expect(cleanBizSummary('당사가 영위하고 있는 사업의 이해도를 제고하기 위해 주요 용어 해설표를 아래와 같이 기재합니다.')).toBe('');
    expect(cleanBizSummary('AI 중심으로 재편하는 것. 당사는 제')).toBe('');
    expect(cleanBizSummary('당사는 반도체 장비를 만듭니다.')).toBe('당사는 반도체 장비를 만듭니다.');
    expect(cleanBizSummary(undefined)).toBe('');
  });
});

describe('cleanBizSummary heading prefix', () => {
  it('drops a leading section heading such as "가. 사업의 내용" or "(1) 사업의 개황"', () => {
    expect(cleanBizSummary('가. 사업의 내용 당사는 정밀의료 기업입니다.')).toBe('당사는 정밀의료 기업입니다.');
    expect(cleanBizSummary('(1) 사업의 개황 당사는 항공기 제조 기업입니다.')).toBe('당사는 항공기 제조 기업입니다.');
    expect(cleanBizSummary('가. 개요 당사는 센서 기업입니다.')).toBe('당사는 센서 기업입니다.');
    expect(cleanBizSummary('1) 산업의 특성 반도체 산업은 성장합니다.')).toBe('반도체 산업은 성장합니다.');
  });
});

describe('cleanBizSummary: any leading heading', () => {
  it('starts at the company sentence after numbered headings', () => {
    expect(cleanBizSummary('가. 사업분야 당사가 영위하는 의료기기 산업은 성장합니다.')).toBe('당사가 영위하는 의료기기 산업은 성장합니다.');
    expect(cleanBizSummary('(중략) 나. 종속회사의 사업의 개요 한빛에너지(주)는 냉난방을 공급합니다.')).toBe('한빛에너지(주)는 냉난방을 공급합니다.');
    expect(cleanBizSummary('가. 회사의 현황 (1) 회사의 주요 사업 당사는 보험 플랫폼을 운영합니다.')).toBe('당사는 보험 플랫폼을 운영합니다.');
    expect(cleanBizSummary('가. 기업 소개 (주)와이즈넛은 검색SW를 만듭니다.')).toBe('(주)와이즈넛은 검색SW를 만듭니다.');
    expect(cleanBizSummary('가. 업계의 현황 (1) 산업의 특성 조선 기자재산업은 조선산업과 같습니다.')).toBe('조선 기자재산업은 조선산업과 같습니다.');
    expect(cleanBizSummary('(주)뉴엔에이아이는 AI 분석 전문기업입니다.')).toBe('(주)뉴엔에이아이는 AI 분석 전문기업입니다.');
  });
});

import { bizLine } from '@/lib/format';
describe('bizLine (딜 목록 한 줄 사업 요약은 항상 보이게)', () => {
  it('keeps a clean summary as is', () => {
    expect(bizLine('유니', '당사는 협동로봇을 만듭니다.', '로봇')).toBe('당사는 협동로봇을 만듭니다.');
  });
  it('rescues a sentence cut off mid-way when it starts with the company or 당사', () => {
    expect(bizLine('유바이오로직스', '㈜유바이오로직스는 2010년 3월에 설립되었으며, 서울시 서초구에 본점을 두고 있고, 생물학적 제제를 개발')).toBe('㈜유바이오로직스는 2010년 3월에 설립되었으며, 서울시 서초구에 본점을 두고 있고, 생물학적 제제를 개발…');
  });
  it('falls back to the main products when the summary is a glossary or an industry essay', () => {
    expect(bizLine('에스퓨얼셀', '[표1] 주요 용어 설명 용 어 설 명 가습기 Humidifier', '수소 연료전지')).toBe('주요 제품: 수소 연료전지');
    expect(bizLine('클리오', '가. 업계의 현황 (1) 산업의 특성 (가) 화장품의 정의 화장품이란', undefined)).toBe('');
  });
  it('uses the main products when there is no summary at all', () => {
    expect(bizLine('유캐스트', undefined, 'LTE 및 5G 통신장비')).toBe('주요 제품: LTE 및 5G 통신장비');
  });
});

describe('확정 전 밸류에이션: 신고서의 할인율 범위', () => {
  it('shows the filing’s discount range until the final price is set', async () => {
    const { valuationText } = await import('@/lib/format');
    expect(valuationText({ model: 'PER', multiple: 16.34, perShare: 20688, discount: [12.99, 27.49] })!.sub).toBe('16.3배\n할인 13.0~27.5%');
    expect(valuationText({ model: 'PER', multiple: 16.34, perShare: 20000, discount: [12.99, 27.49] }, 16000)!.sub).toBe('16.3배\n할인 20.0%');
  });
});

describe('bizLine 앞이 잘린 문장', () => {
  it('starts at the company sentence when a cut-off fragment comes first', () => {
    const s = '서 구조적으로 회전하거나 마찰되는 부품이 없어 마모가 발생하지 않으며, 다양한 항법 및 제어 시스템에 적용 당사는 “광학식 자이로스코프”의 핵심 광학 구성품을 제조해서 공급하는 일을 주업으로 하고 있습니다.';
    expect(bizLine('옵토닉스', s)).toBe('당사는 “광학식 자이로스코프”의 핵심 광학 구성품을 제조해서 공급하는 일을 주업으로 하고 있습니다.');
  });
  it('drops section headings before the company sentence', () => {
    expect(bizLine('파워넷', '사업부문별 현황 당사는 전력변환장치인 SMPS의 개발 및 생산을 하고 있습니다.')).toBe('당사는 전력변환장치인 SMPS의 개발 및 생산을 하고 있습니다.');
    expect(bizLine('한주라이트메탈', '회사의 현황 (1) 사업 개요한주라이트메탈㈜는 알루미늄 주물 주조업을 영위하고 있습니다.')).toBe('한주라이트메탈㈜는 알루미늄 주물 주조업을 영위하고 있습니다.');
  });
  it('does not jump to 당사 inside brackets', () => {
    const s = '차체 부품업체(통상적으로 1차 협력업체, 당사는 2차 협력업체)는 부품을 조립하여 완성된 차체를 납품합니다.';
    expect(bizLine('명신산업', s)).toBe(s);
  });
});

describe('bizLine 회사 소개 문장 찾기 더', () => {
  it('finds "주식회사 X(이하 당사)" and a spaced "당 사는"', () => {
    expect(bizLine('엘이티', '현황 주식회사 엘이티(이하 “당사”)는 2001년 9월 6일자 설립한 기업입니다.')).toBe('주식회사 엘이티(이하 “당사”)는 2001년 9월 6일자 설립한 기업입니다.');
    expect(bizLine('엠아이텍', 'jpg 삽입된 스텐트 출처: 엠아이텍 주식회사 엠아이텍(이하 “당사”)의 주 사업분야는 스텐트입니다.')).toBe('주식회사 엠아이텍(이하 “당사”)의 주 사업분야는 스텐트입니다.');
  });
  it('shows main products instead of a cross-reference line', () => {
    expect(bizLine('카페24', '- (가) 회사의 현황 - (4) 신규사업 』을 참고하시기 바랍니다.', '쇼핑몰 플랫폼')).toBe('주요 제품: 쇼핑몰 플랫폼');
  });
});

import { josa } from '@/lib/format';
describe('josa 이름 뒤 조사', () => {
  it('picks the particle by the last syllable', () => {
    expect(josa('다비오', '을/를')).toBe('다비오를');
    expect(josa('씨아이에스케미칼', '을/를')).toBe('씨아이에스케미칼을');
    expect(josa('다비오', '은/는')).toBe('다비오는');
    expect(josa('제논', '은/는')).toBe('제논은');
    expect(josa('제논', '이/가')).toBe('제논이');
  });
  it('writes both when the name does not end in Hangul', () => {
    expect(josa('LS', '을/를')).toBe('LS을(를)');
  });
});

import { appliedDiscount as disc1, valuationText as vt1 } from '@/lib/format';
describe('확정공모가가 있으면 할인율은 하나 (주당 평가가액이 없을 때)', () => {
  const v = { model: 'EV/EBITDA', multiple: 25.27, discount: [17.8, 31] as [number, number] }, band = { priceBandLow: 10000, priceBandHigh: 12000 };
  it('works it out from the filing range at the band ends', () => {
    expect(disc1(12000, v, band)).toBeCloseTo(17.8); expect(disc1(10000, v, band)).toBeCloseTo(31);
    expect(vt1(v, 12000, band)!.sub).toBe('25.3배\n할인 17.8%');
  });
  it('leaves it blank when the band is missing or does not fit the range, and keeps the range before pricing', () => {
    expect(vt1(v, 12000)!.sub).toBe('25.3배');
    expect(disc1(9000, v, { priceBandLow: 5000, priceBandHigh: 12000 })).toBeUndefined();
    expect(vt1(v, undefined, band)!.sub).toBe('25.3배\n할인 17.8~31.0%');
  });
});
