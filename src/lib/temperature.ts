import type { IpoRecord } from './types';
import { returnOf } from './format';
import { plausibleFirstDay } from './yearly';
import { addDays } from './dates';

export interface TempStats { n: number; competition: number; lockup: number | null; firstDay: number }
export interface TempPart { key: 'competition' | 'lockup' | 'firstDay'; score: number }
export interface TempCompany { id: string; name: string; listing: string; competition: number; lockup: number | null; firstDay: number }
export interface Temperature { level: 'hot' | 'normal' | 'cold'; score: number; parts: TempPart[]; recent: TempStats; year: TempStats; companies: TempCompany[] }

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** 일반 상장 중 오늘 전까지 상장했고 기관경쟁률·첫날 수익률이 있는 곳, 최근 순 */
function done(records: IpoRecord[], today: string) {
  return records.flatMap(r => {
    const fd = returnOf(r, r.prices.firstDayClose), c = r.results.institutionalCompetition;
    return r.listingType === 'general' && r.dates.listing && r.dates.listing < today && c != null && fd != null && plausibleFirstDay(fd)
      ? [{ id: r.id, name: r.name, listing: r.dates.listing, c, lock: r.results.lockupRatio, fd }] : [];
  }).sort((a, b) => b.listing.localeCompare(a.listing, 'ko'));
}
function stats(rows: ReturnType<typeof done>): TempStats {
  const locks = rows.map(x => x.lock).filter((x): x is number => x != null);
  return { n: rows.length, competition: mean(rows.map(x => x.c)), lockup: locks.length ? mean(locks) : null, firstDay: mean(rows.map(x => x.fd)) };
}

const clamp = (x: number) => Math.max(0, Math.min(100, Math.round(x)));
/** 평균과 같으면 50, 평균의 2배면 100, 0이면 0 */
const ratioScore = (x: number, avg: number) => clamp(avg > 0 ? 50 * x / avg : 50);

/** IPO 온도계: 최근 10곳의 기관경쟁률·확약 비율·첫날 수익률을 최근 1년 평균과 비교해 0~100점.
 *  지표마다 평균과 같으면 50점(경쟁률·확약은 평균의 2배면 100점, 첫날 수익률은 평균보다 +50%p면 100점), 세 점수의 평균.
 *  60점 이상 뜨거움, 40점 이하 차가움 */
export function marketTemperature(records: IpoRecord[], today: string): Temperature | null {
  const rows = done(records, today);
  const recentRows = rows.slice(0, 10);
  if (recentRows.length < 5) return null;
  const recent = stats(recentRows), year = stats(rows.filter(x => x.listing >= addDays(today, -365)));
  const parts: TempPart[] = [{ key: 'competition', score: ratioScore(recent.competition, year.competition) }];
  if (recent.lockup != null && year.lockup != null) parts.push({ key: 'lockup', score: ratioScore(recent.lockup, year.lockup) });
  parts.push({ key: 'firstDay', score: clamp(50 + 100 * (recent.firstDay - year.firstDay)) });
  const score = Math.round(parts.reduce((a, p) => a + p.score, 0) / parts.length);
  return {
    level: score >= 60 ? 'hot' : score <= 40 ? 'cold' : 'normal', score, parts, recent, year,
    companies: recentRows.map(x => ({ id: x.id, name: x.name, listing: x.listing, competition: x.c, lockup: x.lock ?? null, firstDay: x.fd })),
  };
}
