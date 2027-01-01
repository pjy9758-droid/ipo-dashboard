import { describe, expect, it } from 'vitest';
import { parseSummaryFinancials } from '../../collector/sources/dart-terms';

const tr = (...c: string[]) => `<TR>${c.map(x => `<TD>${x}</TD>`).join('')}</TR>`, table = (...r: string[]) => `<TABLE>${r.join('')}</TABLE>`;
const peer = '<TITLE>Ⅳ. 인수인의 의견</TITLE><P>(단위 : 백만달러)</P>' + table(tr('구분', '2016년'), tr('자산총계', '27,899'), tr('부채총계', '27,615'), tr('자본총계', '284'), tr('매출액', '9,390'));
const sec = (body: string) => `${peer}<TITLE ATOC="Y">1. 요약재무정보</TITLE>${body}<TITLE>2. 연결재무제표</TITLE>${peer}`;

describe('요약재무정보', () => {
  it('앞에 나오는 비교회사나 거래처의 표가 아니라 회사의 요약재무정보를 읽는다 (유티아이: 코닝 표를 읽음)', () => {
    const doc = sec('<P>가. 요약연결재무정보</P>' + table(tr('(단위 : 원)')) + table(tr('과 목', '제8(당) 2분기&cr;(2017년)', '제7기&cr;(2016년)'), tr('[유동자산]', '27,991,371,987', '20,037,195,081'), tr('자산총계', '54,685,021,255', '48,698,630,893'), tr('[유동부채]', '19,412,878,900', '22,037,690,952'), tr('부채총계', '24,276,128,900', '30,305,182,525'), tr('[자본금]', '2,229,632,500', '2,128,982,500'), tr('자본총계', '30,408,892,355', '18,393,448,368'), tr('', '2017.01.01.~&cr;2017.06.30', '2016.01.01.~&cr;2016.12.31'), tr('매출액', '27,102,631,472', '38,881,708,000'), tr('영업이익(손실)', '(1,000,000,000)', '5,000,000,000')));
    expect(parseSummaryFinancials(doc, { interim: true })).toEqual([
      { year: 2017, interim: true, currentAssets: 27991, assets: 54685, currentLiabilities: 19413, liabilities: 24276, capital: 2230, equity: 30409, revenue: 27103, operatingIncome: -1000 },
      { year: 2016, currentAssets: 20037, assets: 48699, currentLiabilities: 22038, liabilities: 30305, capital: 2129, equity: 18393, revenue: 38882, operatingIncome: 5000 }]);
    expect(parseSummaryFinancials(doc)?.map(x => x.year)).toEqual([2016]);
  });
  it('한 칸에 여러 줄을 적은 표는 줄을 맞춰 읽고, 줄 수가 다르면 첫 줄만 읽는다 (에코프로비엠)', () => {
    const doc = sec('<P>(단위 : 백만원)</P>' + table(tr('<P>사업연도</P><P>구분</P>', '<P>2017년</P><P>(제2기)</P>'), tr('<P>자산총계</P><P>유동자산</P><P>비유동자산</P>', '<P>296,291</P><P>117,783</P><P>178,508</P>'), tr('<P>부채총계</P><P>유동부채</P><P>비유동부채</P>', '181,058&cr;128,359&cr;52,699'), tr('<P>자본총계</P><P>자본금</P><P>기타포괄손익</P><P>누계액</P>', '<P>115,233</P><P>7,750</P><P>21</P>'), tr('<P>매출액</P><P>영업이익</P><P>당기순이익</P>', '<P>290,000</P><P>22,000</P><P>(1,500)</P>')));
    expect(parseSummaryFinancials(doc)).toEqual([{ year: 2017, assets: 296291, currentAssets: 117783, liabilities: 181058, currentLiabilities: 128359, equity: 115233, revenue: 290000, operatingIncome: 22000, netIncome: -1500 }]);
  });
  it('기수와 날짜가 두 줄로 나뉜 머리, 분기말은 중간 실적으로 본다 (에이피알)', () => {
    const doc = sec('<P>(단위 : 백만원)</P>' + table(tr('과 목', '제10 기', '제9 기'), tr('2023년 9월말', '2022년 12월말'), tr('자산총계', '248,039', '183,131'), tr('부채총계', '79,364', '90,000'), tr('자본총계', '168,675', '93,131'), tr('매출액', '371,800', '397,700')));
    expect(parseSummaryFinancials(doc, { interim: true })?.map(x => [x.year, !!x.interim, x.assets])).toEqual([[2023, true, 248039], [2022, false, 183131]]);
  });
  it('자산이 부채와 자본의 합과 다른 해는 버린다', () => expect(parseSummaryFinancials(sec('<P>(단위 : 백만원)</P>' + table(tr('구분', '2023년', '2022년'), tr('자산총계', '100,000', '90,000'), tr('부채총계', '40,000', '30,000'), tr('자본총계', '50,000', '60,000'), tr('매출액', '1,000', '900'))))?.map(x => x.year)).toEqual([2022]));
  it('단위가 없거나 모르는 단위면 읽지 않는다', () => expect(parseSummaryFinancials(sec('<P>(단위 : 천USD)</P>' + table(tr('구분', '2023년'), tr('자산총계', '100,000'), tr('부채총계', '40,000'), tr('자본총계', '60,000'), tr('매출액', '1,000'))))).toBeUndefined());
});
