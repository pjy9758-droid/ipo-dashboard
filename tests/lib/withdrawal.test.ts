import { describe, expect, it } from 'vitest';
import { withdrawWhy } from '@/lib/withdrawal';
import { parseWithdrawal, missingWithdrawals, withdrawalsIn } from '../../collector/sources/withdrawal';
import { reviewRows } from '@/lib/listings';
import { loadRecords } from '@/lib/data';
import type { IpoRecord } from '@/lib/types';

const tail = ' 등 제반 여건을 고려하여 대표주관회사의 동의 하에 잔여 일정을 취소하고 철회신고서를 제출합니다. 수요예측에 참여한 기관투자자에게 주식을 배정하지 아니한 상태이며, 투자자 보호상 문제가 없습니다.';
const doc = (why: string) => `<DOCUMENT><P>철회관련 증권신고서 제출일 : [최초제출] 2026년 10월 21일&cr;</P><P>철회신고서 제출사유 :</P><P>${why}</P></DOCUMENT>`;
describe('공모 철회 이유 (철회신고서의 제출사유)', () => {
  it('제출사유의 첫 문장만 읽고, 뒤의 투자자 보호 문구는 뺀다', () => {
    expect(parseWithdrawal(doc('당사는 수요예측을 실시하였으나, 회사의 가치를 적절히 평가받기 어려운 측면' + tail))).toBe('당사는 수요예측을 실시하였으나, 회사의 가치를 적절히 평가받기 어려운 측면 등 제반 여건을 고려하여 대표주관회사의 동의 하에 잔여 일정을 취소하고 철회신고서를 제출합니다.');
    expect(parseWithdrawal(doc('회사는 공모일정 등 제반 여건을 고려하여 잔여 일정을 취소하고 철회신고서를 제출합니다자본시장과 금융투자업에 관한 법률'))).toBe('회사는 공모일정 등 제반 여건을 고려하여 잔여 일정을 취소하고 철회신고서를 제출합니다.');
    expect(parseWithdrawal('<P>다른 문서</P>')).toBeUndefined();
  });
  it('핵심만 짧게 옮기고, 모르는 문구는 원문을 그대로 쓴다', () => {
    const w = (t: string) => withdrawWhy(t);
    expect(w('회사는 최종 공모가 확정을 위한 수요예측을 실시하였으나 회사의 가치를 적절히 평가 받기 어려운 측면' + tail)).toEqual({ after: '수요예측 뒤', why: '기업가치를 적절히 평가받기 어려움' });
    expect(w('회사는 보통주 공모를 위해 수요예측을 실시하였으나, 대내외 금융 시장 환경의 불확실성 등으로 인해 회사의 가치를 적정하게 평가받기 어려운 상황' + tail).why).toBe('금융시장 불확실성으로 기업가치를 적절히 평가받기 어려움');
    expect(w('수요예측을 실시하였으나, 산출한 발행가액과의 괴리로 공모가액을 확정하지 못함에 따라 금번 공모를 추후로 연기').why).toBe('공모가를 확정하지 못함');
    expect(w('상장예비심사결과 효력이 불인정되어 잔여 일정을 취소하고')).toEqual({ why: '상장예비심사 승인 효력이 인정되지 않음' });
    expect(w('당사는 시장여건 및 공모일정 등 제반여건을 종합적으로 고려하여').why).toBe('시장 여건과 공모 일정 고려');
    expect(w('회사는 최근 공모 시장의 제반 여건 및 투자자 보호 사항 등을 고려하여').why).toBe('시장 여건과 투자자 보호 고려');
    expect(w('수요예측을 실시하였으나 투자자 보호사항 등을 고려하여 금번 공모를 추후 연기').why).toBe('투자자 보호 고려');
    expect(w('당사는 투자자 보호 등 제반여건을 고려하여 공모일정 재검토를 위해').why).toBe('투자자 보호를 위해 공모 일정 재검토');
    expect(w('회사는 공모일정 등 제반 여건을 고려하여').why).toBe('공모 일정 등 여건 고려');
    expect(w('대표이사 사임으로 철회합니다.').why).toBe('대표이사 사임으로 철회합니다.');
  });
  const r = (o: object) => ({ id: 'a', name: '철회사', market: 'KOSDAQ', listingType: 'general', corpCode: '1', offerWithdrawn: true, dates: { registrationFiled: '2022-12-28' }, offer: { underwriters: [] }, results: {}, prices: {}, links: {}, ...o }) as unknown as IpoRecord;
  it('아직 이유를 안 읽었거나, 읽은 뒤에 신고서를 새로 낸 곳만 찾는다', () => {
    const one = [{ date: '2023-03-17', no: '1', text: '가' }]; expect(missingWithdrawals([r({}), r({ id: 'b' }), r({ id: 'c', offerWithdrawn: undefined }), r({ id: 'd', dates: { registrationFiled: '2023-05-01' } })], { b: one, d: one }).map(x => x.id)).toEqual(['a', 'd']);
  });
  it('공시 목록에서 철회신고서만 새것부터 고른다', () => {
    expect(withdrawalsIn([{ report_nm: '철회신고서', rcept_no: '2', rcept_dt: '20230317' }, { report_nm: '증권신고서(지분증권)', rcept_no: '3', rcept_dt: '20230401' }, { report_nm: '철회신고서', rcept_no: '4', rcept_dt: '20230501' }])).toEqual([{ no: '4', date: '2023-05-01' }, { no: '2', date: '2023-03-17' }]);
  });
  it('철회 목록은 신고서를 낸 해가 아니라 철회한 해로 센다', () => {
    const f = { year: 2023, markets: [], types: [], q: '' } as never, x = r({ withdrawals: [{ date: '2023-03-17', no: '1', text: '가' }] }); expect(reviewRows([x], f, '2026-12-30').map(v => v.date)).toEqual(['2023-03-17']); expect(reviewRows([x], { ...(f as object), year: 2022 } as never, '2026-12-30')).toEqual([]);
  });
  it('저장된 공모 철회 회사는 모두 이유가 있다', () => {
    const all = loadRecords().filter(v => v.offerWithdrawn && v.dates.registrationFiled! < '2026-12-30'); expect(all.length).toBeGreaterThanOrEqual(14); expect(all.filter(v => !v.withdrawals?.length).map(v => v.name)).toEqual([]);
    expect(all.flatMap(v => v.withdrawals!).filter(v => withdrawWhy(v.text).why === v.text)).toEqual([]);
    expect(loadRecords().find(v => v.name === '두산밥캣')!.withdrawals![0].date).toBe('2016-10-10');
  });
});
