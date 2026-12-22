import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { WeeklyBoard } from '@/components/WeeklyBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/weekly/');

export default function WeeklyPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="weekly" />
      <WeeklyBoard records={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
