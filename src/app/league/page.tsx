import { SiteNav, BrokerTabs } from '@/components/SiteNav';
import { LeagueBoard } from '@/components/LeagueBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { withoutRelisting } from '@/lib/stats';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '리그테이블 · 주관사 · IPO 현황' };

export default function LeaguePage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="league" />
      <BrokerTabs current="league" />
      <LeagueBoard records={withoutRelisting(loadRecords())} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
