import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { StatsBoard } from '@/components/StatsBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { statsRecords } from '@/lib/page-records';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/stats/');

export default function StatsPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="stats" />
      <StatsBoard records={statsRecords(loadRecords(), 'overview')} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} view="overview" />
    </>
  );
}
