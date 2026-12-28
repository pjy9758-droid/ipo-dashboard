import { describe, it, expect } from 'vitest';
import { fillFirstDay, readSplit, updateSplits } from '../../collector/sources/offer-split';
import { rec } from '../helpers/record';

describe('투자설명서에서 신주모집·구주매출 주식수 읽기', () => {
  it('정정 전후가 함께 적혀 있어도 실제 공모주식수와 맞는 쪽만 쓴다', () => {
    const t = '<P>정정 전 금번 ㈜프롬바이오의 코스닥시장 상장공모는 신주모집 2,450,000주(공모주식의 81.7%)와 구주매출 550,000주(공모주식의 18.3%)의 일반공모 방식에 의합니다.</P><P>정정 후 금번 ㈜프롬바이오의 코스닥시장 상장공모는 신주모집 1.960,000주 (공모주식의 81.7%)와 구주매출 440,000주 (공모주식의 18.3%)의 일반공모 방식에 의합니다.</P>';
    expect(readSplit([t], 2_400_000)).toEqual({ f: 1_960_000, o: 440_000 }); expect(readSplit([t], 3_000_000)).toEqual({ f: 2_450_000, o: 550_000 }); expect(readSplit([t], 2_700_000)).toBeUndefined();
  });
  it('띄어쓰기로 끊긴 숫자와 글자, "구주" 없이 적은 매출, 신주만·구주만인 공모', () => {
    expect(readSplit(['금번 (주)지누스의 유가증권시장 상장공모는 신주모집 1, 757,609주 ( 72.73 %), 구주매출 659,091주 ( 27.27 %)의 일반 공모 방식에 의합니다.'], 2_416_700)).toEqual({ f: 1_757_609, o: 659_091 });
    expect(readSplit(['금번 에 스디바이오센서㈜의 유가증권시장 상장공모는 신주모 집 9,953,600 주 , 구주매출 4,976,800 주 의 일반공모 방식에 의합니다.'], 14_930_404)).toEqual({ f: 9_953_600, o: 4_976_800 });
    expect(readSplit(['금번 ㈜싸이버원의 코스닥시장 상장공모는 신주모집 600,000주 (공모주식수의 44.1%), 매출 761,000주(공모주식수의 55.9%)의 일반공모 방식에 의합니다.'], 1_361_053)).toEqual({ f: 600_000, o: 761_000 });
    expect(readSplit(['금번 채비 주식회사의 코스닥시장 상장공모는 신주모집 9,000,000주(공모주식의 100.0%)의 일반공모 방식에 의합니다.'], 9_000_000)).toEqual({ f: 9_000_000, o: 0 });
    expect(readSplit(['금번 ㈜이뮨온시아의 코스닥시장 상장공모는 구주매출 9,140,482주(공모주식의 100.0%)의 일반공모 방식에 의합니다.'], 9_140_482)).toEqual({ f: 0, o: 9_140_482 });
    expect(readSplit(['금번 ㈜팬젠의 코스닥시장 상장공모는 신주모집 일반공모 방식에 의합니다. 일 반 모 집 1,650,000주(100.0%)'], 1_650_000)).toEqual({ f: 1_650_000, o: 0 });
  });
  it('"100% 신주모집으로 진행"이라고 적은 신고서는 모두 신주다', () => {
    expect(readSplit(['다. 매출의 방법 등 금번 ㈜토모큐브의 코스닥시장 상장을 위한 공모는 100% 신주모집으로 진행되므로 해당사항이 없습니다. 모집 주식수 2,000,000주'], 2_000_000)).toEqual({ f: 2_000_000, o: 0 });
  });
  it('상장 첫날 상장주식수는 거래소 시세표에서 이름으로 찾아 한 번만 적는다', async () => {
    const asked: string[] = [], r = (id: string, listing: string) => rec({ id, name: id, market: 'KOSDAQ', dates: { listing }, offer: { amountKrw: 1, finalPrice: 1000 } as never });
    const day = async (m: string, d: string): Promise<Record<string, number>> => { asked.push(`${m} ${d}`); return d === '2026-12-24' ? { 제논: 13_896_900, 다른곳: 5 } : {}; };
    const file = { 제논: { f: 1, o: 0, no: '1' }, 데스틴파워: { f: 1, o: 0, t: 7, no: '2' }, 오늘: { none: true as const, no: '3' }, 옛날: { f: 1, o: 0, no: '4' } };
    const out = await fillFirstDay([r('제논', '2026-12-24'), r('데스틴파워', '2026-12-22'), r('오늘', '2026-12-28'), r('옛날', '2026-01-02')], file, day, '2026-12-28');
    expect(asked).toEqual(['KOSDAQ 2026-12-24', 'KOSDAQ 2026-12-28']); expect(out).toMatchObject({ 제논: { t: 13_896_900 }, 데스틴파워: { t: 7 }, 옛날: { no: '4' } }); expect(out.오늘).toEqual({ none: true, no: '3' });
  });
  it('"모집·매출하는 물량" 같은 말을 구주매출로 읽지 않고, 답이 둘이면 비운다', () => {
    expect(readSplit(['금번 가나의 상장공모는 모집·매출 1,000,000주의 일반공모 방식에 의합니다.'], 1_000_000)).toBeUndefined();
    expect(readSplit(['금번 가나의 상장공모는 신주모집 600,000주, 구주매출 400,000주의 일반공모 방식에 의합니다. 금번 가나의 상장공모는 신주모집 700,000주, 구주매출 300,000주의 일반공모 방식에 의합니다.'], 1_000_000)).toBeUndefined();
  });
  it('상장한 곳만 최근부터 읽고, 못 읽은 공시는 새 공시가 나올 때만 다시 읽는다', async () => {
    const asked: string[] = [], r = (id: string, listing: string) => rec({ id, name: id, dates: { listing }, offer: { amountKrw: 9_000_000_000, finalPrice: 1000 } as never });
    const doc = async (n: string) => { asked.push(n); return n === 'n가' ? '금번 가의 상장공모는 신주모집 9,000,000주의 일반공모 방식에 의합니다.' : '없음'; };
    const rs = [r('나', '2026-01-02'), r('가', '2026-12-01'), r('예정', '2027-01-02'), r('앎', '2026-12-20')], prev = { 앎: { f: 1, o: 0, no: 'x' } };
    const a = await updateSplits(rs, prev, x => [`n${x.id}`], doc, '2026-12-28', 5); expect(asked).toEqual(['n가', 'n나']); expect(a).toEqual({ 앎: { f: 1, o: 0, no: 'x' }, 가: { f: 9_000_000, o: 0, no: 'n가' }, 나: { none: true, no: 'n나' } });
    await updateSplits(rs, a, x => [`n${x.id}`], doc, '2026-12-28', 5); expect(asked).toHaveLength(2);
  });
});
