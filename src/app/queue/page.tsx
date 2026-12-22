import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { QueueBoard } from '@/components/QueueBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/queue/');

export default function QueuePage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="queue" />
      <QueueBoard records={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
