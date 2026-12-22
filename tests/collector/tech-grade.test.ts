import { describe, it, expect } from 'vitest';
import { techGrade } from '../../collector/sources/tech-grade';
const pre = '당사는 코스닥시장 상장요건 중 기술성장특례를 적용한 기술성장기업으로서, 한국거래소가 지정하는 ';

describe('기술평가 등급 읽기', () => {
  it('reads grades in order with the agencies named in brackets', () => {
    expect(techGrade(pre + "전문평가기관 2개 기관(나이스디앤비, 한국발명진흥회)으로부터 당사의 자체 기술인 'Laminar Wash 기술'에 대해 평가를 받았으며, 각각 A, BBB 등급을 통보받았습니다.")).toEqual({ g: ['A', 'BBB'], a: ['나이스디앤비', '한국발명진흥회'], o: true });
    expect(techGrade(pre + '전문평가기관(이크레더블, ETRI(한국전자통신연구원))으로부터 "PCIe SSD"에 대한 평가를 의뢰하여 2022년 9월 16일 각각 AA, A등급을 통보받았습니다.')).toEqual({ g: ['AA', 'A'], a: ['이크레더블', '한국전자통신연구원'], o: true });
  });
  it('reads agencies written in the sentence', () => {
    expect(techGrade('2023년 10월 한국거래소가 지정한 2개 전문평가 기관인 한국산업기술평가관리원과 나이스평가정보로부터 각각 A 등급, A 등급을 통보받았습니다.')).toEqual({ g: ['A', 'A'], a: ['한국산업기술평가관리원', '나이스평가정보'], o: true });
    expect(techGrade('한국거래소가 지정하는 전문평가기관인 한국발명진흥회로부터 기술평가를 받아 AA 등급을 통보 받았습니다.')).toEqual({ g: ['AA'], a: ['한국발명진흥회'], o: true });
  });
  it('does not say who gave which grade when the filing does not', () => {
    expect(techGrade('한국거래소가 지정한 2개 전문평가 기관인 한국보건산업진흥원과 이크레더블로부터 1개사에게 A 등급, 다른 1개사에 BBB 등급을 통보받았습니다.')).toEqual({ g: ['A', 'BBB'], a: ['한국보건산업진흥원', '이크레더블'] });
    expect(techGrade(pre + '전문평가기관 2개 기관(나이스평가정보, 이크레더블)으로부터 평가를 받았으며, 2026년 3월 6일 1개 기관으로부터 A등급을, 다른 1개기관으로부터 BBB등급을 통보받았습니다.')).toEqual({ g: ['A', 'BBB'], a: ['나이스평가정보', '이크레더블'] });
  });
  it('one grade from both agencies counts twice', () => {
    expect(techGrade(pre + '전문평가기관 2개 기관(기술보증기금, 나이스평가정보)으로부터 기술에 대한 평가를 받았으며, 2025년 11월 28일 2개 기관으로부터 모두 A등급을 통보 받았습니다.')).toEqual({ g: ['A', 'A'], a: ['기술보증기금', '나이스평가정보'], o: true });
  });
  it('the rule itself ("A등급 이상") is not a grade', () => {
    expect(techGrade('당사는 코스닥시장 상장요건 중 전문평가기관의 기술 등에 대한 평가를 받고 A등급 이상의 평가결과를 취득하여 기술력과 시장성이 인정되는 기업입니다.')).toBeUndefined();
    expect(techGrade('2개의 전문평가기관으로부터 기술평가를 받아 A등급과 BBB등급 이상을 받아야 상장예비심사를 청구할 수 있습니다.')).toBeUndefined();
  });
  it('after a retry, takes the last result, not the failed first one', () => {
    expect(techGrade('당사는 총 2차례 한국거래소가 지정하는 전문평가기관으로부터 기술평가를 받았으며, 최초 평가 시 2개 기관으로부터 A, BB 등급을 통보받았습니다. 당사는 이후 전문평가기관 2개 기관(한국기업데이터, 이크레더블)으로부터 재평가를 받아 각각 A, A 등급을 통보받았습니다.')).toEqual({ g: ['A', 'A'], a: ['한국기업데이터', '이크레더블'], o: true });
    expect(techGrade('최초 기술평가 시 전문평가기관 2개 기관으로부터 A, BB 등급을 통보받았습니다.')).toBeUndefined();
  });
  it('reads grades written after the word 등급, even when the sentence starts with the rule', () => {
    expect(techGrade("기술성장특례 코스닥시장 상장을 위해서는 외부 전문평가기관(2개 기관)으로부터 사전 기술평가를 받아야하며, 당사는 이크레더블 및 한국과학기술정보연구원으로부터 각각 'KRX 기술평가등급 AA, BBB'를 득하였습니다.")).toEqual({ g: ['AA', 'BBB'], a: ['이크레더블', '한국과학기술정보연구원'], o: true });
    expect(techGrade("외부 전문평가기관(2개 기관)으로부터 사전에 기술평가를 받아야 하여 아래 절 차에 따라 한국거래소가 지정한 평가기관인 NICE평가정보와 한국전자통신연구원으로부터 평가를 받고, 'KRX 기술평가등급 A, A'를 득 하였습니다.")).toEqual({ g: ['A', 'A'], a: ['나이스평가정보', '한국전자통신연구원'], o: true });
    expect(techGrade('동사는 기술성 평가에서 두개의 전문기관을 통해 각각 종합등급 A, BBB를 받아 상장예비심사청구요건을 획득하였습니다.')).toEqual({ g: ['A', 'BBB'] });
    expect(techGrade('전문평가 기관인 NICE평가정보와 이크레더블로부터 2개사에게 A 등급을 통보받았습니다.')).toEqual({ g: ['A', 'A'], a: ['나이스평가정보', '이크레더블'], o: true });
    expect(techGrade('한국거래소가 지정하는 전문평가기관으로부터 일정수준 이상의 등급평가를 받은 기업에 한하여(2개 기관으로부터 A등급 & BBB등급 이상) 청구할 수 있습니다.')).toBeUndefined();
  });
  it('two agencies come before one more grade from elsewhere', () => {
    expect(techGrade('전문평가기관 중 2곳을 선정(나이스디앤비, 한국과학기술정보연구원)하여 A, A 등급을 통보 받았습니다. 또한 한국산업기술진흥원으로부터 기술성 평가를 진행하여 AA 등급을 통보 받았습니다. 한국산업기술진흥원의 기술성 평가에서 AA 등급을 받았습니다.')).toEqual({ g: ['A', 'A'], a: ['나이스디앤비', '한국과학기술정보연구원'], o: true });
  });
  it('a single grade only when it is clear that one agency gave it, and not a trial evaluation', () => {
    expect(techGrade('전문평가기관의 기술 등에 대한 평가를 받아 A등급을 취득하여 기술력이 인정되는 기업입니다.')).toBeUndefined();
    expect(techGrade('1개 평가기관으로부터 A등급을 받아 기술평가특례 상장 자격을 부여 받았습니다.')).toEqual({ g: ['A'] });
    expect(techGrade('2022년 1월 예비기술평가 AA 등급 획득 (나이스디앤비) 하였습니다.')).toBeUndefined();
    expect(techGrade('외부기관 평가 4개에서 기술성 평가 결과 모두 A 등급을 획득하였습니다.')).toBeUndefined();
  });
  it('keeps the evidence that stood in the rule clause it drops', () => {
    expect(techGrade('기술성장기업 중 기술 특례를 통해 코스닥시장 상장예비심사를 청구하기 위해서는 전문평가기관 2개 기관으로부터 기술평가를 받아야 하며, 당사는 이크레더블 및 NICE평가정보로부터 각각 AA, A 등급을 득하였습니다.')).toEqual({ g: ['AA', 'A'], a: ['이크레더블', '나이스평가정보'], o: true });
    expect(techGrade("외부 전문평가기관(2개 기관)으로부터 사전에 사업모델평가를 받아야하며, 당사는 기술보증기금과 한국기업데이터로부터 'KRX 사업평가등급 A, A'를 득하였습니다.")).toEqual({ g: ['A', 'A'], a: ['기술보증기금', '한국기업데이터'], o: true });
  });
  it('does not pair agencies when the filing contradicts itself', () => {
    const out = techGrade('전문평가기관 2개 기관(기술보증기금, 한국기술신용평가)으로부터 기술평가를 받아 각각 A, BBB 등급을 통보받았습니다. 당사는 전문평가기관인 한국기술신용평가와 기술보증기금으로부터 기술평가 결과 각각 A등급, BBB등급을 취득하였습니다.')!; expect(out.g).toEqual(['A', 'BBB']); expect([...out.a!].sort()).toEqual(['기술보증기금', '한국기술신용평가']); expect(out.o).toBeUndefined();
  });
  it('credit ratings and other companies are not technology grades', () => {
    expect(techGrade('당사는 나이스평가정보로부터 기업신용평가 BB 등급을 받았습니다.')).toBeUndefined(); expect(techGrade('')).toBeUndefined();
  });
});
