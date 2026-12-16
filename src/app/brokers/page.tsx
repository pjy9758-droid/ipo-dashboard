import { SiteNav, BrokerTabs } from '@/components/SiteNav';
import { BrokerBoard } from '@/components/BrokerBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { withoutRelisting } from '@/lib/stats';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '예비심사 동향 · 주관사 · IPO 현황' };

export default function BrokersPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="brokers" />
      <BrokerTabs current="brokers" />
      <BrokerBoard records={withoutRelisting(loadRecords())} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
