import { describe, it, expect } from 'vitest';
import { BIZ_V, businessExcerpt, checkBiz, updateBiz } from '../../collector/sources/business-detail';
import { rec } from '../helpers/record';

const body = (co: string) => `1. 사업의 개요 ${co}는 냉장 샐러드와 젤리를 만들어 대형마트에 공급하고 있습니다. ${'식품 시장은 커지고 있습니다. '.repeat(10)} 2. 주요 제품 및 서비스 샐러드 매출 비중 59.47%, 젤리 21.3% 입니다. 3. 원재료 및 생산설비 양배추`;
describe('businessExcerpt: 사업의 개요와 주요 제품만', () => {
  it('skips the table of contents and stops before raw materials', () => {
    const t = businessExcerpt(`1. 사업의 개요 12 2. 주요 제품 및 서비스 20 3. 원재료 30 ${body('당사')}`)!;
    expect(t).toContain('대형마트'); expect(t).toContain('59.47%'); expect(t).not.toContain('양배추');
  });
  it('in a merger filing it reads the operating company, not the SPAC', () => {
    const spac = `1. 사업의 개요 당사는 기업인수목적회사로서 다른 회사와의 합병을 유일한 사업목적으로 합니다. ${'합병 '.repeat(60)} 2. 주요 제품 및 서비스 해당사항 없음 3. 원재료 없음 `;
    expect(businessExcerpt(spac + body('피합병회사'))).toContain('샐러드'); expect(businessExcerpt(spac)).toBeUndefined();
  });
  it('a long overview does not push the product section out', () => {
    expect(businessExcerpt(body('당사').replace('2. 주요', `${'설명 '.repeat(20000)} 2. 주요`))).toContain('59.47%');
  });
});
describe('checkBiz: 원문에 없는 말과 숫자는 버린다', () => {
  const src = body('당사'), ok = { keyword: '냉장 샐러드', detail: '샐러드를 만들어 대형마트에 공급한다.', share: '59.47%', quote: '샐러드 매출 비중 59.47%' };
  it('keeps an item only with a real quote and numbers found in the filing; a wrong share is dropped alone', () => {
    expect(checkBiz([ok, { ...ok, quote: '세계 1위 샐러드 회사입니다' }, { ...ok, detail: '공장 37곳에서 만든다.' }, { ...ok, share: '80%' }], src)).toEqual([{ k: ok.keyword, d: ok.detail, s: '59.47%' }, { k: ok.keyword, d: ok.detail }]);
  });
});
describe('매출 비중의 합이 100%를 넘으면', () => {
  it('shares measured on different bases are all left out, the businesses stay', () => {
    const src = '샐러드 매출 비중 60.0% 이고 젤리 매출 비중 55.5% 입니다', x = (keyword: string, share: string, quote: string) => ({ keyword, detail: '만든다.', share, quote });
    expect(checkBiz([x('샐러드', '60.0%', '샐러드 매출 비중 60.0%'), x('젤리', '55.5%', '젤리 매출 비중 55.5%')], src)).toEqual([{ k: '샐러드', d: '만든다.' }, { k: '젤리', d: '만든다.' }]);
  });
});
describe('updateBiz', () => {
  const g = (id: string, listing: string, x = {}) => rec({ id, name: id, dates: { listing }, ...x });
  const docs = { doc: (r: { id: string }) => (r.id === 'x' ? undefined : `no-${r.id}`), text: async () => body('당사') };
  const ask = async () => ({ items: [{ keyword: '젤리', detail: '젤리를 만든다.', share: '', quote: '냉장 샐러드와 젤리를 만들어' }], usd: 0.1 });
  const prev = { v: BIZ_V, byId: { z: { no: 'no-z', at: '2026-12-01', list: [] }, y: { no: 'old', at: '2026-12-01', list: [] } } };
  it('reads 2025 and later, newest first, skips SPACs, companies without a filing and filings already read; a new correction is read again', async () => {
    const asked: string[] = [];
    const out = await updateBiz([g('a', '2025-02-01'), g('b', '2026-05-01'), g('old', '2024-12-31'), g('s', '2026-01-01', { listingType: 'spac' }), g('x', '2026-01-01'), g('z', '2026-01-01'), g('y', '2025-01-01')], prev, docs, async r => { asked.push(r.id); return ask(); }, { limit: 9, usd: 9, today: '2026-12-26', lanes: 1 });
    expect(asked).toEqual(['b', 'a', 'y']); expect(out.byId.a).toEqual({ no: 'no-a', at: '2026-12-26', list: [{ k: '젤리', d: '젤리를 만든다.' }] }); expect(out.byId.y.no).toBe('no-y'); expect(out.made).toBe(3);
  });
  it('stops at the cost cap and at the limit; a failure is left for next time', async () => {
    const many = ['a', 'b', 'c', 'd'].map(i => g(i, '2026-01-01')), none = { v: BIZ_V, byId: {} };
    expect((await updateBiz(many, none, docs, ask, { limit: 9, usd: 0.15, today: 't', lanes: 1 })).made).toBe(2);
    expect((await updateBiz(many, none, docs, ask, { limit: 1, usd: 9, today: 't', lanes: 3 })).made).toBe(1);
    expect((await updateBiz(many, none, docs, async () => { throw new Error('x'); }, { limit: 9, usd: 9, today: 't', lanes: 2 })).byId).toEqual({});
  });
});
