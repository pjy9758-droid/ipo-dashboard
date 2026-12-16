import { SiteNav } from '@/components/SiteNav';
import { DealsBoard } from '@/components/DealsBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '유사 딜 · IPO 현황' };

export default function DealsPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="deals" />
      <DealsBoard records={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
