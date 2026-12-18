import { describe, it, expect } from 'vitest';
import { sectorOf, SECTORS } from '@/lib/sector';

describe('sectorOf (표준산업분류 코드 → 섹터)', () => {
  it.each([
    ['21210', '바이오·헬스케어'],   // 완제 의약품
    ['27112', '바이오·헬스케어'],   // 의료용 기기
    ['70113', '바이오·헬스케어'],   // 의학·약학 연구개발
    ['26111', '반도체'],            // 메모리 반도체
    ['29271', '반도체'],            // 반도체 제조용 기계
    ['28202', '2차전지'],           // 축전지
    ['20423', '소비재·유통'],       // 화장품
    ['20119', '화학·소재'],
    ['26429', '전자·전기장비'],
    ['28123', '전자·전기장비'],
    ['58221', 'IT·소프트웨어'],     // 시스템 소프트웨어
    ['58211', 'IT·소프트웨어'],     // 게임 소프트웨어
    ['62010', 'IT·소프트웨어'],
    ['29299', '기계·운송장비'],
    ['31311', '기계·운송장비'],     // 항공기
    ['59111', '콘텐츠·미디어'],
    ['64992', '금융'],
    ['41221', '기타'],
  ])('%s → %s', (code, sector) => expect(sectorOf(code)).toBe(sector));
  it('no code → undefined; every result is a listed sector', () => {
    expect(sectorOf(undefined)).toBeUndefined();
    expect(SECTORS).toContain(sectorOf('10101'));
  });
});

import { sectorStats } from '@/lib/sector';
import { rec } from '../helpers/record';

describe('sectorStats', () => {
  const L = (id: string, listing: string, p: Parameters<typeof rec>[0] = {}) =>
    rec({ id, name: id, dates: { listing }, ...p, offer: { finalPrice: 10_000, priceBandLow: 8_000, priceBandHigh: 10_000, amountKrw: 100e8, ...p.offer } });
  const rs = [
    L('bio1', '2026-02-01', { results: { institutionalCompetition: 900 }, prices: { firstDayClose: 20_000, latest: 8_000 } }),
    L('bio2', '2025-05-01', { results: { institutionalCompetition: 100 }, prices: { firstDayClose: 10_000, latest: 12_000 } }),
    L('chip', '2026-03-01', { results: { institutionalCompetition: 500 }, prices: { firstDayClose: 15_000, latest: 20_000 } }),
    L('none', '2026-04-01'),
    L('merge', '2026-05-01', { listingType: 'spac_merger' }),
  ];
  const codes = { bio1: '21210', bio2: '70113', chip: '26111', merge: '58221' };
  it('groups by sector, biggest count first; 미분류 for companies without a code', () => {
    const all = sectorStats(rs, codes, null, '2026-12-15');
    expect(all.map(x => [x.sector, x.count])).toEqual([['바이오·헬스케어', 2], ['반도체', 1], ['IT·소프트웨어', 1], ['미분류', 1]]);
    const bio = all[0];
    expect(bio.amount).toBe(200e8);
    expect(bio.medianInst).toBe(500);
    expect(bio.avgFirstDay).toBeCloseTo((1 + 0) / 2);
    expect(bio.avgCurrent).toBeCloseTo((-0.2 + 0.2) / 2);
    expect(bio.companies.map(c => c.id)).toEqual(['bio1', 'bio2']);
  });
  it('a year narrows it to listings of that year; SPAC mergers count but have no pricing', () => {
    const y = sectorStats(rs, codes, 2026, '2026-12-15');
    expect(y.find(x => x.sector === '바이오·헬스케어')!.count).toBe(1);
    expect(y.find(x => x.sector === 'IT·소프트웨어')).toMatchObject({ count: 1, medianInst: null, avgFirstDay: null });
  });
});

import { themeStats } from '@/lib/sector';

describe('themeStats (테마별 상장)', () => {
  const T = '2026-12-18';
  const rs = [
    rec({ id: 'a', name: 'a', dates: { listing: '2025-03-02' }, offer: { amountKrw: 100e8 } }),
    rec({ id: 'b', name: 'b', dates: { listing: '2026-04-02' }, offer: { amountKrw: 50e8 } }),
    rec({ id: 'c', name: 'c', dates: { listing: '2026-05-02' }, offer: { amountKrw: 10e8 } }),
  ];
  const themes = { a: ['휴머노이드', '협동로봇'], b: ['협동로봇'] };
  it('counts a company under each of its themes, most listings first, with the theme group', () => {
    const t = themeStats(rs, themes, null, T);
    expect(t.rows.map(r => [r.theme, r.count])).toEqual([['협동로봇', 2], ['휴머노이드', 1]]);
    expect(t.rows[0].group).toBe('로봇');
    expect(t.rows[0].amount).toBe(150e8);
    expect(t.rows[0].companies.map(c => c.id)).toEqual(['b', 'a']);
    expect(t).toMatchObject({ covered: 2, listed: 3 });
  });
  it('follows the chosen year', () => {
    expect(themeStats(rs, themes, 2026, T).rows.map(r => r.theme)).toEqual(['협동로봇']);
  });
});
