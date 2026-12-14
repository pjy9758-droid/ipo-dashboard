import { SiteNav } from '@/components/SiteNav';
import { BrokerBoard } from '@/components/BrokerBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '주관사 동향 · IPO 현황' };

export default function BrokersPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="brokers" />
      <BrokerBoard records={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
