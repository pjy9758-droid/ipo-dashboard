import { SiteNav } from '@/components/SiteNav';
import { BrokerBoard } from '@/components/BrokerBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { withoutRelisting } from '@/lib/stats';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '심사 청구 순위 · 주관사 · ipoipoipo' };

export default function BrokersPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="brokers" />
      <BrokerBoard records={withoutRelisting(loadRecords())} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
