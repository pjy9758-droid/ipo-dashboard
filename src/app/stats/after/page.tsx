import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { StatsBoard } from '@/components/StatsBoard';
import { loadIndex, loadLongPrices, loadMeta, loadRecords } from '@/lib/data';
import { statsRecords } from '@/lib/page-records';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/stats/after/');

export default function StatsPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="stats-after" />
      <StatsBoard records={statsRecords(loadRecords(), 'after')} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} index={loadIndex()} long={loadLongPrices()} view="after" />
    </>
  );
}
