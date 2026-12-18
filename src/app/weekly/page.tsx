import { SiteNav } from '@/components/SiteNav';
import { WeeklyBoard } from '@/components/WeeklyBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '주간 리포트 · ipoipoipo' };

export default function WeeklyPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="weekly" />
      <WeeklyBoard records={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
