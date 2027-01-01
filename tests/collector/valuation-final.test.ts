import { describe, expect, it } from 'vitest';
import { readValuation, updateValuations } from '../../collector/sources/valuation-final';
import { applyValuations } from '../../src/lib/valuation-final';
import { rec } from '../helpers/record';

const row = (...c: string[]) => `<TR>${c.map(x => `<TD>${x}</TD>`).join('')}</TR>`, table = (...r: string[]) => `<TABLE>${r.join('')}</TABLE>`;
const sum = (p: string, d: string) => table(row('주당 평가가액', `${p}원`), row('평가액 대비 할인율', d), row('희망공모가액 밴드', '5,400원 ~ 6,600원'));
describe('확정 신고서의 평가가액, 할인율, 적용 배수', () => {
  it('희망가로 다시 셈한 할인율이 함께 적힌 평가가액만 읽는다 (프로티아: 희망가를 내리며 12,069원이 7,797원으로 바뀜)', () => {
    expect(readValuation(sum('12,069', '37.9% ~ 25.4%') + sum('7,797', '30.7% ~ 15.4%'), 5400, 6600)).toEqual({ p: 7797, d: [15.4, 30.7] });
    expect(readValuation(sum('12,069', '37.9% ~ 25.4%'), 5400, 6600)).toBeUndefined();
  });
  it('정정 전후가 모두 희망가와 맞으면 뒤에 적힌 것을 쓴다 (채비)', () => {
    const t = (p: string, d: string) => table(row('주당 평가가액', `${p}원`), row('평가액 대비 할인율', d));
    expect(readValuation(t('20,124', '24.0% ~ 38.9%') + t('20,498', '25.4% ~ 40.0%'), 12300, 15300)).toEqual({ p: 20498, d: [25.4, 40] });
  });
  it('할인율은 평가가액 바로 뒤에 적힌 것만 본다: 다른 상장사의 할인율 표와 우연히 맞는 숫자를 쓰지 않는다 (데스틴파워)', () => {
    const doc = table(row('주당 평가가액', '13,742 원'), row('평가액 대비 할인율', '41.78% ~ 19.95%')) + table(row('주당 평가가액', '15,378 원')) + `<P>${'가'.repeat(300)}</P>` + table(row('다른 회사', '28.47%', '47.98%'));
    expect(readValuation(doc, 8000, 11000)).toEqual({ p: 13742, d: [19.95, 41.78] });
  });
  it('확정 공모가까지 적힌 산출표를 먼저 쓴다 (도우인시스, 케이엔에스). 그런 표가 둘이면 쓰던 값을 지킨다 (포스뱅크의 참고 표)', () => {
    const t = (p: string, d: string, f: string) => table(row('주당 평가가액', `${p}원`), row('평가액 대비 할인율', d), row('희망공모가액 밴드', '29,000원 ~ 32,000원'), row('확정 주당 공모가액', f));
    expect(readValuation(t('38,922', '25.49% ~ 17.78%', '32,000원 주2)') + t('38,185', '24.05% ~ 16.20%', '미정'), 29000, 32000, {}, 32000)).toEqual({ p: 38922, d: [17.78, 25.49] });
    const two = t('38,185', '24.05% ~ 16.20%', '32,000원') + t('38,922', '25.49% ~ 17.78%', '32,000원'); expect(readValuation(two, 29000, 32000, { perShare: 38185 }, 32000)?.p).toBe(38185); expect(readValuation(two, 29000, 32000, {}, 32000)?.p).toBe(38922);
  });
  it('정정 전 표 바로 뒤에 확정 표가 붙어 있어도 섞지 않는다 (채비). 확정가가 없으면 희망가까지 적힌 표가 먼저다 (뉴트리)', () => {
    const t = (p: string, d: string, f: string) => table(row('주당 평가가액', `${p}원`), row('할인율', d), row('희망공모가액 밴드', '12,300원 ~ 15,300원'), row('확정 주당 공모가액', f));
    expect(readValuation(t('20,124', '24.0% ~ 38.9%', '미정') + t('20,498', '25.4% ~ 40.0%', '12,300원'), 12300, 15300, { perShare: 20124 }, 12300)).toEqual({ p: 20498, d: [25.4, 40] });
    expect(readValuation(t('20,124', '24.0% ~ 38.9%', '-') + '<P>주당 평가가액은 20,498원으로 25.4%~40.0% 할인</P>', 12300, 15300)?.p).toBe(20124);
  });
  it("'평가가치 산출' 뒤의 희망가를 평가가액으로 보지 않는다 (압타바이오)", () => {
    const t = (p: string, d: string, f: string) => table(row('주당 평가가액(원)', p, 'PER에 의한 평가가치 산출'), row('주당 공모희망가액(원)', '21,000 ~ 25,000원'), row('할인율', d), row('확정 주당 공모가액(원)', f));
    expect(readValuation(t('34,624', '27.8%~39.3%', '30,000원') + '<P>주당 평가가액은 35,374원이며 할인율 29.3%~40.6%를 적용</P>', 21000, 25000, {}, 30000)).toEqual({ p: 34624, d: [27.8, 39.3] });
  });
  it('확정 표가 확정가의 할인율 하나만 적었으면 그 평가가액을 쓰고, 희망가의 할인율은 셈한다 (고바이오랩, 디티에스)', () => {
    const doc = table(row('주당 평가가액', '31,945원'), row('할인율', '28.00% ~ 43.65%'), row('공모희망가액 밴드', '18,000원 ~ 23,000원'), row('확정 주당 공모가액', '미정')) + table(row('주당 평가가액', '32,739 원'), row('할인율', '54.18%'), row('공모희망가액 밴드', '18,000원 ~ 23,000원'), row('확정 주당 공모가액', '15,000원'));
    expect(readValuation(doc, 18000, 23000, {}, 15000)).toEqual({ p: 32739, d: [29.75, 45.02] });
  });
  it("'최종 확정 예정' 뒤에 우연히 온 희망가를 확정가로 보지 않는다 (채비)", () => {
    const calc = (p: string, d: string, rest: string) => table(row('주당 평가가액', p, d), row(rest));
    expect(readValuation(calc('20,124', '24.0% ~ 38.9%', '수요예측 이후 최종 확정 예정') + table(row('밴드', '12,300원 ~ 15,300원')) + calc('20,498', '25.4% ~ 40.0%', '확정 주당 공모가액 12,300원'), 12300, 15300, { perShare: 20124 }, 12300)?.p).toBe(20498);
  });
  it('적용 배수는 평가가액을 셈한 표의 것을 쓴다: 글 다른 곳에 쓰던 배수가 있어도 표와 다르면 고친다 (에스디바이오센서)', () => {
    const doc = table(row('적용 PER', '10.68 배', 'B'), row('주당 평가가액', '87,635원')) + table(row('당기순이익', '615,636백만원'), row('적용 PER', '14.64 배', 'B'), row('적용주식수 (주1)', '104,477,353주', 'D'), row('주당 평가가액', '86,244원', 'E = C / D')) + table(row('주당 평가가액', '86,244원'), row('할인율', '47.8% ~ 39.7%'), row('희망공모가액 밴드', '45,000원 ~ 52,000원'));
    expect(readValuation(doc, 45000, 52000, { model: 'PER', multiple: 10.68 })).toEqual({ p: 86244, d: [39.7, 47.8], m: 14.64 }); expect(readValuation(doc, 45000, 52000, { model: 'PER', multiple: 14.64 })?.m).toBeUndefined();
  });
  it('신고서가 스스로 적은 할인율은 다시 셈한 값과 조금 달라도 그대로 쓴다 (푸드나무). 너무 다르면 쓰지 않는다', () => {
    const t = (d: string) => table(row('상대가치 주당 평가가액', '26,616원'), row('평가액 대비 할인율', d), row('공모희망가액 밴드', '18,700원 ~ 22,700원'));
    expect(readValuation(t('29.7% ~ 17.3%'), 18700, 22700)).toEqual({ p: 26616, d: [17.3, 29.7] }); expect(readValuation(t('49.7% ~ 37.3%'), 18700, 22700)).toBeUndefined();
  });
  it('끊어 쓴 숫자도 읽고, 쓰던 배수가 글에 없을 때만 적용 배수를 새로 읽는다', () => {
    const doc = table(row('적용 PER 배수', '22.3 배', 'E')) + table(row('주당 평가가액', '42, 500원'), row('할인율', '21 .2% ~ 29.9%'));
    expect(readValuation(doc, 29800, 33500, { model: 'PER', multiple: 24.5 })).toEqual({ p: 42500, d: [21.2, 29.9], m: 22.3 }); expect(readValuation(doc, 29800, 33500, { model: 'PER', multiple: 22.3 })).toEqual({ p: 42500, d: [21.2, 29.9] });
  });
  it('읽어 둔 값을 밸류에이션에 덮어쓴다. 평가 방법을 모르는 곳에는 쓰지 않는다', () => {
    const r = (v?: object) => rec({ id: 'a', offer: { underwriters: [], valuation: v } } as never), f = { a: { no: '1', p: 7797, d: [15.4, 30.7] as [number, number], m: 16.45 } };
    expect(applyValuations([r({ model: 'PER', multiple: 18.65, perShare: 12069, discount: [25.4, 37.9] })], f)[0].offer.valuation).toEqual({ model: 'PER', multiple: 16.45, perShare: 7797, discount: [15.4, 30.7] });
    expect(applyValuations([r()], f)[0].offer.valuation).toBeUndefined();
  });
  it('공모 중이거나 막 끝난 회사만, 새 신고서가 나왔을 때 읽는다', async () => {
    const r = (id: string, d: string) => rec({ id, listingType: 'general', dates: { registrationFiled: '2026-01-01', demandForecastStart: d }, offer: { underwriters: [], priceBandLow: 5400, priceBandHigh: 6600, valuation: { model: 'PER' } } } as never), got: string[] = [];
    const out = await updateValuations([r('a', '2026-12-28'), r('b', '2026-12-28'), r('old', '2026-03-01')], { b: { no: '9' } }, () => ['9'], async n => { got.push(n); return sum('7,797', '30.7% ~ 15.4%'); }, '2027-01-01');
    expect(got).toEqual(['9']); expect(out).toEqual({ a: { no: '9', p: 7797, d: [15.4, 30.7] }, b: { no: '9' } });
  });
});
