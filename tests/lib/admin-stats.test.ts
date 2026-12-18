import { describe, it, expect } from 'vitest';
import { adminStats } from '@/lib/admin-stats';
import { rec } from '../helpers/record';

const L = (id: string, listing: string, extra: object = {}) => rec({ id, name: id, listingType: 'general', dates: { listing }, ...extra });

describe('adminStats', () => {
  const rs = [
    L('a', '2026-03-02', { offer: { finalPrice: 10000, underwriters: ['유진'] }, results: { institutionalCompetition: 900 } }),
    L('b', '2025-05-02'),
    rec({ id: 's', name: 's', listingType: 'spac', dates: { listing: '2026-01-05' } }),
    rec({ id: 'p', name: 'p', listingType: 'general', dates: { preReviewFiled: '2026-11-01' } }),
  ];
  const st = adminStats(rs, { themes: { a: ['AI'] }, industry: { a: '62', b: '21' }, disclosures: { b: { through: '2026-12-01', n: 40 } } }, '2026-12-18');

  it('counts records by kind', () => {
    expect(st.total).toBe(4);
    expect(st.listed).toBe(2);   // 일반·스팩합병 상장만
  });
  it('shows how full each field is among listed companies', () => {
    const c = Object.fromEntries(st.coverage.map(x => [x.label, `${x.filled}/${x.total}`]));
    expect(c['확정공모가']).toBe('1/2');
    expect(c['기관경쟁률']).toBe('1/2');
    expect(c['업종 코드']).toBe('2/2');
    expect(c['테마']).toBe('1/2');
    expect(c['공시 10년치']).toBe('1/2');
  });
  it('lists recent listings missing two or more key fields, newest first', () => {
    expect(st.gaps.map(g => g.id)).toEqual(['a', 'b']);
    expect(st.gaps[0].missing).not.toContain('확정공모가');
    expect(st.gaps[1].missing).toContain('확정공모가');
  });
});
