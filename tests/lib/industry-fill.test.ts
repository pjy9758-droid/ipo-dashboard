import { describe, it, expect } from 'vitest';
import { fillIndustry } from '@/lib/industry-fill';
import { rec } from '../helpers/record';

describe('fillIndustry: 업종 이름이 빈 옛 상장사 채우기', () => {
  it('uses its own KIND industry, then the listed-company list, then the usual name of its 3-digit code', () => {
    const rs = [rec({ id: 'a', name: '가', financials: { industry: '기타 식품 제조업' } }), rec({ id: 'b', name: '나' }), rec({ id: 'c', name: '다' }), rec({ id: 'd', name: '라' })];
    const out = fillIndustry(rs, { a: '10790', b: '63120', c: '10799', d: '99999' }, [{ name: '나', industry: '자료처리업' }]);
    expect(out.map(r => r.financials?.industry)).toEqual(['기타 식품 제조업', '자료처리업', '기타 식품 제조업', undefined]);
    expect(out[0]).toBe(rs[0]); expect(out[3]).toBe(rs[3]);
  });
});
