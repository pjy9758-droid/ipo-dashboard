import { describe, it, expect } from 'vitest';
import { readHistory } from '../../collector/sources/history';

const tr = (...c: string[]) => `<TR>\n${c.map(x => `<TD WIDTH="1">${x}</TD>`).join('\n')}</TR>\n`;
const doc = (body: string) => `<P>1. 회사의 개요</P> 회사의 연혁은 아래와 같습니다. <TITLE>2. 회사의 연혁</TITLE> ${body} <TITLE>3. 자본금 변동사항</TITLE> ${tr('2024.01', '공장 준공 (다른 장)')}`;

describe('readHistory: 신고서의 회사 연혁에서 주요 사건만', () => {
  it('keeps founding, plants, investments, mergers and renames; leaves out certificates, awards, issues and officers', () => {
    const x = doc(`<P>가. 회사의 본점소재지 및 그 변경</P> ${tr('2011.07.20', '경북 포항시 공장 1층')} ${tr('2012.01.02', '경북 포항시 공장 2층')}<P>아. 그 밖에 경영활동과 관련된 중요한 사항의 발생내용</P>
      ${tr('일자', '내용')}${tr('2011.07', '㈜케밍 회사설립')}${tr('2011.07', '기업부설연구소 설립 인증')}${tr('2013년 12월', '사명변경 (㈜케밍→㈜프로그린테크)')}${tr('2017-12-01', 'Series A 투자유치 (55억원)')}${tr('2018.03', '신주인수권부사채 발행')}${tr('2018.05', '우리사주조합 설립')}${tr('2019.11', '포항공장 준공')}${tr('2020.1.3', '액면분할')}`);
    expect(readHistory(x)).toEqual([['2011.07', '㈜케밍 회사설립'], ['2013.12', '사명변경 (㈜케밍→㈜프로그린테크)'], ['2017.12', 'Series A 투자유치 (55억원)'], ['2019.11', '포항공장 준공']]);
  });
  it('a merged date cell covers the rows under it, a year cell joins the month cell, and one cell can hold several lines', () => {
    const x = doc(`<P>가. 회사의 주요 연혁</P>${tr('2020.03', '군산공장 준공')}${tr('미국 법인 설립')}${tr('2021년', '3월', '㈜을 인수')}${tr('5월', '일본 자회사 설립')}${tr('2022.01', '<P>- 제2공장 가동</P><P>- ISO 9001 인증</P><P>- 신제품 갑 출시</P>')}`);
    expect(readHistory(x)).toEqual([['2020.03', '군산공장 준공'], ['2020.03', '미국 법인 설립'], ['2021.03', '㈜을 인수'], ['2021.05', '일본 자회사 설립'], ['2022.01', '제2공장 가동'], ['2022.01', '신제품 갑 출시']]);
  });
  it('drops the listing review itself, and the numbering before an event', () => {
    expect(readHistory(doc(`<P>가. 회사의 연혁</P>${tr('2020.03', '1) 갑 공장 준공')}${tr('2021.03', '② 을사 인수')}${tr('2021.05', '미국 법인 설립')}${tr('2024.11', '한국거래소 IPO 심사청구서 승인')}`)).map(e => e[1])).toEqual(['갑 공장 준공', '을사 인수', '미국 법인 설립']);
  });
  it('fewer than three major events is not a history', () => { expect(readHistory(doc(`<P>가. 회사의 연혁</P>${tr('2020.03', '회사 설립')}${tr('2021.03', '공장 준공')}${tr('2021.05', '수상')}`))).toEqual([]); });
  it('does not read due-diligence notes that mention the history', () => {
    expect(readHistory(`회사의 연혁 등에 관한 질의, 응답 ${tr('2015.08', '공장 설립 현황 청취')}${tr('2015.09', '자회사 인수 질의')}${tr('2015.10', '제품 출시 질의')}`)).toEqual([]);
  });
});
