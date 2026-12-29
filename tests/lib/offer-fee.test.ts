import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadRecords } from '@/lib/data';
import { applyFees, applySyndicates, feeTotal, type SyndicateFile } from '@/lib/offer-fee';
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

describe('발행실적보고서에서 옮긴 인수단 (사용자 요청, 2026-12-30: 과거 23곳의 인수인이 비어 순위에서 빠져 있었다)', () => {
  const file: SyndicateFile = JSON.parse(readFileSync('data/syndicates.json', 'utf8')).byId;
  it('인수단이 빈 회사만 채우고, 이미 있는 곳은 건드리지 않는다', () => {
    const a = rec({ id: 'a', name: 'a', offer: { underwriters: [] } as never }), b = rec({ id: 'b', name: 'b', offer: { underwriters: [], syndicate: [{ name: '신영증권', role: '대표', amount: 5 }] } as never });
    const f = { a: { no: '1', list: [['삼성증권', '대표', 10, 100]] }, b: { no: '2', list: [['KB증권', '대표', 1, 1]] } } as SyndicateFile, [x, y] = applySyndicates([a, b], f);
    expect(x.offer.syndicate).toEqual([{ name: '삼성증권', role: '대표', shares: 10, amount: 100 }]); expect(y).toBe(b);
  });
  it('공모한 회사(일반, 스팩, 리츠) 가운데 인수인이 빈 곳이 없고, 옮긴 금액은 공모금액과 맞으며, 역할과 접수번호가 있다', () => {
    const rs = loadRecords(), by = new Map(rs.map(r => [r.id, r])); expect(Object.keys(file)).toHaveLength(66);
    for (const [id, v] of Object.entries(file)) { const r = by.get(id)!; expect(r.name).toBeTruthy(); expect(v.no).toMatch(/^\d{14}$/); expect(v.list.every(m => /^(대표|공동|인수)$/.test(m[1]))).toBe(true);
      expect(Math.abs(v.list.reduce((a, m) => a + m[3], 0) / r.offer.amountKrw! - 1), r.name).toBeLessThan(.001); expect(r.offer.syndicate!.map(m => m.name)).toEqual(v.list.map(m => m[0])); }
    expect(rs.filter(r => ['general', 'spac', 'reit'].includes(r.listingType) && r.dates.listing && r.dates.listing >= '2016' && r.dates.listing <= '2026-12-29' && r.offer.amountKrw && !r.offer.syndicate?.length).map(r => r.name)).toEqual([]);
  });
  it('오렌지라이프는 삼성 3,593억, 모간스탠리 3,593억, 골드만삭스 2,211억', () => {
    const r = loadRecords().find(x => x.id === 'n02a90320-20170323')!; expect(r.offer.syndicate!.slice(0, 3).map(m => [m.role, Math.round(m.amount! / 1e8)])).toEqual([['대표', 3593], ['대표', 3593], ['공동', 2211]]); expect(feeTotal(r)).toBe(11_055_000_000);
  });
  it('스팩은 수수료까지, 롯데리츠는 한투·노무라·홍콩상하이가 1,075억씩', () => {
    const rs = loadRecords(), f = (n: string) => rs.find(x => x.name === n)!.offer.syndicate!; expect(f('엔에이치스팩20호').map(m => [m.role, m.amount, m.fee])).toEqual([['대표', 40_000_000_000, 800_000_000]]);
    expect(f('롯데리츠').slice(0, 3).map(m => [m.role, Math.round(m.amount! / 1e8)])).toEqual([['대표', 1075], ['대표', 1075], ['대표', 1075]]); expect(f('롯데리츠')[0].fee).toBeUndefined();
  });
});
