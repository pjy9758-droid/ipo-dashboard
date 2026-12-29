import { describe, it, expect } from 'vitest';
import { applyFees, feeTotal } from '@/lib/offer-fee';
import { readFees, updateFees } from '../../collector/sources/offer-fee';
import { rec } from '../helpers/record';

const row = (...xs: string[]) => `<TR>${xs.map(x => `<TD>${x}</TD>`).join('')}</TR>`;
const table = (...rows: string[][]) => `<TABLE>${row('인수인', '증권의 종류', '인수수량', '인수금액', '인수대가', '인수방법')}${rows.map(r => row(...r)).join('')}</TABLE><P>청약기일</P>`;
const hd = ['대표', 'NH투자증권', '보통주', '975,000', '15,112,500,000', '856,123,125', '총액인수'], co = ['공동', '한화투자증권', '보통주', '325,000', '5,037,500,000', '285,374,375', '총액인수'];
describe('최종 투자설명서의 인수인 표에서 인수대가 읽기', () => {
  it('정정 전 표가 함께 있어도 확정 공모금액과 맞는 표를 쓴다 (페스카로)', () => {
    const old = table(['대표', 'NH투자증권', '보통주', '975,000', '12,187,500,000', '564,890,625', '총액인수']);
    expect(readFees(old + table(hd, co), 20_150_000_000)).toEqual({ list: [[975000, 15112500000, 856123125], [325000, 5037500000, 285374375]], final: true });
    expect(readFees(old, 20_150_000_000)).toEqual({ list: [[975000, 12187500000, 564890625]], final: false }); expect(readFees('<P>표 없음</P>', 1e9)).toBeUndefined();
  });
  it('새 공시부터 읽어 확정 표가 나오면 멈추고, 읽은 곳은 다시 읽지 않는다', async () => {
    const asked: string[] = [], r = rec({ id: 'a', name: 'a', dates: { listing: '2025-12-10' }, offer: { amountKrw: 20_150_000_000, finalPrice: 15500, underwriters: [] } as never });
    const doc = async (n: string) => { asked.push(n); return n === '2' ? table(hd, co) : n === '3' ? table(hd) : ''; };
    const out = await updateFees([r], {}, () => ['3', '2', '1'], doc, '2026-12-29', 5); expect(asked).toEqual(['3', '2']); expect(out.a).toMatchObject({ no: '2' });
    await updateFees([r], out, () => ['3', '2', '1'], doc, '2026-12-29', 5); expect(asked).toHaveLength(2);
  });
});
describe('인수단 금액과 수수료는 확정 공모가 기준', () => {
  const one = (syndicate: object[], fee?: object, amountKrw = 21_000_000_000) => applyFees([rec({ id: 'a', name: 'a', listingType: 'general', dates: { listing: '2025-02-25' }, offer: { amountKrw, finalPrice: 21000, underwriters: [], syndicate } as never })], (fee ? { a: fee } : {}) as never)[0];
  const syn = [{ name: '신영증권', role: '대표', shares: 1_000_000, amount: 18_000_000_000, fee: 741_600_000 }];
  it('투자설명서의 확정 표가 있으면 그 값', () => {
    const r = one(syn, { no: '1', list: [[1_000_000, 21_000_000_000, 1_000_000_000]] }); expect(r.offer.syndicate).toEqual([{ name: '신영증권', role: '대표', shares: 1_000_000, amount: 21_000_000_000, fee: 1_000_000_000 }]); expect(feeTotal(r)).toBe(1_000_000_000);
  });
  it('희망가 표만 있으면 수수료율을 확정 공모금액에 곱하고, 딱 떨어지는 최소 수수료는 그대로', () => {
    expect(feeTotal(one(syn))).toBe(865_200_000); expect(feeTotal(one([{ ...syn[0], fee: 300_000_000 }]))).toBe(300_000_000);
  });
  it('인수단 자료가 비어 있어도 투자설명서 표가 있으면 합계는 안다', () => { const r = one(undefined as never, { no: '1', list: [[1, 21_000_000_000, 630_000_000]] }); expect(r.offer.syndicate).toBeUndefined(); expect(feeTotal(r)).toBe(630_000_000); });
  it('원문 숫자가 틀려 말이 안 되는 수수료율은 비우고, 한 곳이라도 모르면 합계도 비운다', () => {
    expect(feeTotal(one([{ ...syn[0], amount: 21000 }]))).toBeNull(); expect(feeTotal(one([syn[0], { name: 'B' }]))).toBeNull();
  });
});

describe('인수단 자료가 빈 회사 (2026-12-29: 인제니아테라퓨틱스 600억이 삼성 순위에서 빠져 있었다)', () => {
  const co = (underwriters: string[]) => rec({ id: 'x', name: 'x', listingType: 'general', dates: { listing: '2026-08-18' }, offer: { underwriters, finalPrice: 12000, amountKrw: 60_000_000_000 } } as never);
  it('투자설명서의 인수인이 한 곳이고 주관사도 한 곳이면 그 회사가 전부 인수한 것이다', () => { expect(applyFees([co(['삼성증권(주)'])], { x: { list: [[5_000_000, 60_000_000_000, 4_134_000_000]], no: '1' } })[0].offer.syndicate).toEqual([{ name: '삼성증권(주)', role: '대표', shares: 5_000_000, amount: 60_000_000_000, fee: 4_134_000_000 }]); });
  it('인수인이 여럿이면 누구 몫인지 몰라 채우지 않는다', () => { expect(applyFees([co(['삼성증권(주)'])], { x: { list: [[2_500_000, 30_000_000_000, 1_000_000_000], [2_500_000, 30_000_000_000, 1_000_000_000]], no: '1' } })[0].offer.syndicate).toBeUndefined(); });
});
