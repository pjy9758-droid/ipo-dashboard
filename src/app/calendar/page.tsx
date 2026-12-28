import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { CalendarBoard } from '@/components/CalendarBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/calendar/');

export default function CalendarPage() {
  return (
    <>
      <SiteNav current="calendar" />
      <CalendarBoard asOf={toKstDate(loadMeta().updatedAt)} records={loadRecords()} today={todayKst()} />
    </>
  );
}
