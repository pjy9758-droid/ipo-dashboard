import { SiteNav } from '@/components/SiteNav';
import { CalendarBoard } from '@/components/CalendarBoard';
import { loadRecords } from '@/lib/data';
import { todayKst } from '@/lib/dates';

export const metadata = { title: '공모 캘린더 · ipoipoipo' };

export default function CalendarPage() {
  return (
    <>
      <SiteNav current="calendar" />
      <CalendarBoard records={loadRecords()} today={todayKst()} />
    </>
  );
}
