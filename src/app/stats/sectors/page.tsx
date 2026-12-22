import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { StatsBoard } from '@/components/StatsBoard';
import { loadIndex, loadIndustry, loadLongPrices, loadMeta, loadRecords, loadThemes } from '@/lib/data';
import { withoutRelisting } from '@/lib/stats';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/stats/sectors/');

export default function StatsPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="stats-sectors" />
      <StatsBoard records={withoutRelisting(loadRecords())} allRecords={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} index={loadIndex()} industry={loadIndustry()} themes={loadThemes()} long={loadLongPrices()} view="sectors" />
    </>
  );
}
