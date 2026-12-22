import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { CompeteBoard } from '@/components/CompeteBoard';
import { loadIndustry, loadMeta, loadRecords, loadThemes } from '@/lib/data';
import { withoutRelisting } from '@/lib/stats';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/compete/');

export default function CompetePage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="compete" />
      <CompeteBoard records={withoutRelisting(loadRecords())} codes={loadIndustry()} themes={loadThemes()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
