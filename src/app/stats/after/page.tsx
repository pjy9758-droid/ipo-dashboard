import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { StatsBoard } from '@/components/StatsBoard';
import { loadIndex, loadIndustry, loadLongPrices, loadMeta, loadRecords, loadThemes } from '@/lib/data';
import { pickIds, statsRecords } from '@/lib/page-records';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/stats/after/');

export default function StatsPage() {
  const meta = loadMeta(), general = loadRecords().filter(r => r.listingType === 'general' && r.dates.listing);   // 딜 성과 분석은 상장한 일반 기업만 센다
  return (
    <>
      <SiteNav current="stats-after" />
      <StatsBoard records={statsRecords(loadRecords(), 'after')} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} index={loadIndex()} long={loadLongPrices()} industry={pickIds(loadIndustry(), general)} themes={pickIds(loadThemes(), general)} view="after" />
    </>
  );
}
