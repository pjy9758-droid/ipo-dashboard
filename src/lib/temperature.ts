import type { IpoRecord } from './types';
import { returnOf } from './format';
import { plausibleFirstDay } from './yearly';
import { addDays } from './dates';

export interface TempStats { n: number; competition: number; lockup: number | null; firstDay: number }
export interface Temperature { level: 'hot' | 'normal' | 'cold'; recent: TempStats; year: TempStats }

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** 일반 상장 중 오늘 전까지 상장했고 기관경쟁률·첫날 수익률이 있는 곳, 최근 순 */
function done(records: IpoRecord[], today: string) {
  return records.flatMap(r => {
    const fd = returnOf(r, r.prices.firstDayClose), c = r.results.institutionalCompetition;
    return r.listingType === 'general' && r.dates.listing && r.dates.listing < today && c != null && fd != null && plausibleFirstDay(fd)
      ? [{ listing: r.dates.listing, c, lock: r.results.lockupRatio, fd }] : [];
  }).sort((a, b) => b.listing.localeCompare(a.listing));
}
function stats(rows: ReturnType<typeof done>): TempStats {
  const locks = rows.map(x => x.lock).filter((x): x is number => x != null);
  return { n: rows.length, competition: mean(rows.map(x => x.c)), lockup: locks.length ? mean(locks) : null, firstDay: mean(rows.map(x => x.fd)) };
}

/** IPO 온도계: 최근 10곳의 기관경쟁률·확약 비율·첫날 수익률을 최근 1년 평균과 비교. 둘 이상 높고 낮은 게 없으면 뜨거움, 반대면 차가움 */
export function marketTemperature(records: IpoRecord[], today: string): Temperature | null {
  const rows = done(records, today);
  const recentRows = rows.slice(0, 10);
  if (recentRows.length < 5) return null;
  const recent = stats(recentRows), year = stats(rows.filter(x => x.listing >= addDays(today, -365)));
  const moves = [
    recent.competition >= year.competition * 1.1 ? 1 : recent.competition <= year.competition * 0.9 ? -1 : 0,
    recent.lockup == null || year.lockup == null ? 0 : recent.lockup >= year.lockup * 1.1 ? 1 : recent.lockup <= year.lockup * 0.9 ? -1 : 0,
    recent.firstDay - year.firstDay >= 0.1 ? 1 : recent.firstDay - year.firstDay <= -0.1 ? -1 : 0,
  ];
  const up = moves.filter(x => x > 0).length, down = moves.filter(x => x < 0).length;
  return { level: up >= 2 && !down ? 'hot' : down >= 2 && !up ? 'cold' : 'normal', recent, year };
}
