import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { StatsBoard } from '@/components/StatsBoard';
import { loadIndustry, loadMeta, loadRecords, loadThemes } from '@/lib/data';
import { statsRecords } from '@/lib/page-records';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/stats/sectors/');

export default function StatsPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="stats-sectors" />
      <StatsBoard records={statsRecords(loadRecords(), 'sectors')} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} industry={loadIndustry()} themes={loadThemes()} view="sectors" />
    </>
  );
}
