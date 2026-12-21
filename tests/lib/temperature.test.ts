import { describe, it, expect } from 'vitest';
import { marketTemperature } from '@/lib/temperature';
import { rec } from '../helpers/record';

const L = (id: string, listing: string, comp: number, lock: number, close: number) =>
  rec({ id, name: id, listingType: 'general', dates: { listing }, offer: { finalPrice: 10000 }, results: { institutionalCompetition: comp, lockupRatio: lock }, prices: { firstDayClose: close } });
const TODAY = '2026-12-21';

describe('marketTemperature (IPO 온도계)', () => {
  // 1년치: 경쟁률 500, 확약 10%, 첫날 +20% 짜리 20곳(오래된 것) + 최근 10곳
  const old = Array.from({ length: 20 }, (_, i) => L(`o${i}`, `2026-0${1 + (i % 6)}-10`, 500, 0.1, 12000));
  it('hot when recent 10 beat the 1-year average on most measures', () => {
    const hot = Array.from({ length: 10 }, (_, i) => L(`h${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 1000, 0.3, 20000));
    const t = marketTemperature([...old, ...hot], TODAY)!;
    expect(t.level).toBe('hot');
    expect(t.recent.n).toBe(10);
    expect(t.recent.competition).toBeCloseTo(1000);
    expect(t.recent.firstDay).toBeCloseTo(1.0);
    expect(t.year.competition).toBeGreaterThan(500);   // 1년치에 최근 10곳도 들어감
  });
  it('cold when recent 10 are below on most measures', () => {
    const cold = Array.from({ length: 10 }, (_, i) => L(`c${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 100, 0.02, 9000));
    expect(marketTemperature([...old, ...cold], TODAY)!.level).toBe('cold');
  });
  it('normal when about the same', () => {
    const same = Array.from({ length: 10 }, (_, i) => L(`s${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 500, 0.1, 12000));
    expect(marketTemperature([...old, ...same], TODAY)!.level).toBe('normal');
  });
  it('ignores SPACs, today’s listing and companies listing later; null with fewer than 5 listings', () => {
    const recs = [L('a', '2026-12-01', 900, 0.2, 15000), rec({ id: 's', listingType: 'spac', dates: { listing: '2026-12-02' }, results: { institutionalCompetition: 9 } }), L('t', TODAY, 1, 0, 1)];
    expect(marketTemperature(recs, TODAY)).toBeNull();
  });
});

describe('온도 점수와 근거', () => {
  const old = Array.from({ length: 20 }, (_, i) => L(`o${i}`, `2026-0${1 + (i % 6)}-10`, 500, 0.1, 12000));
  it('scores 50 when the recent 10 match the 1-year average, each measure 50', () => {
    const same = Array.from({ length: 10 }, (_, i) => L(`s${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 500, 0.1, 12000));
    const t = marketTemperature([...old, ...same], TODAY)!;
    expect(t.score).toBe(50);
    expect(t.parts.map(p => p.score)).toEqual([50, 50, 50]);
  });
  it('scores each measure against the average (2배면 100, 0이면 0; 첫날은 +50%p면 100) and keeps 0~100', () => {
    const recs = Array.from({ length: 10 }, (_, i) => L(`h${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 5000, 0.3, 30000));
    const t = marketTemperature(recs, TODAY)!;   // 최근 10곳이 1년치 전부라 평균과 같음 → 50
    expect(t.score).toBe(50);
    const mix = [...old, ...Array.from({ length: 10 }, (_, i) => L(`m${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 5000, 0, 9000))];
    const m = marketTemperature(mix, TODAY)!;
    expect(m.parts[0].score).toBeGreaterThan(50);
    expect(m.parts[1].score).toBe(0);
    for (const p of m.parts) { expect(p.score).toBeGreaterThanOrEqual(0); expect(p.score).toBeLessThanOrEqual(100); }
  });
  it('level follows the score: 60 이상 뜨거움, 40 이하 차가움', () => {
    const cold = Array.from({ length: 10 }, (_, i) => L(`c${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 100, 0.02, 9000));
    const t = marketTemperature([...old, ...cold], TODAY)!;
    expect(t.score).toBeLessThanOrEqual(40);
    expect(t.level).toBe('cold');
  });
  it('lists the 10 companies used, newest first, with their numbers', () => {
    const same = Array.from({ length: 10 }, (_, i) => L(`s${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`, 500, 0.1, 12000));
    const t = marketTemperature([...old, ...same], TODAY)!;
    expect(t.companies).toHaveLength(10);
    expect(t.companies[0]).toMatchObject({ id: 's9', name: 's9', listing: '2026-12-10', competition: 500, lockup: 0.1 });
    expect(t.companies[0].firstDay).toBeCloseTo(0.2);
  });
});
