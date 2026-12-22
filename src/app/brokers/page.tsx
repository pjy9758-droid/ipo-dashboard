import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { BrokerBoard } from '@/components/BrokerBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/brokers/');

export default function BrokersPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="brokers" />
      <BrokerBoard records={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
