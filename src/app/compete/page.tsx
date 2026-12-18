import { SiteNav, BrokerTabs } from '@/components/SiteNav';
import { CompeteBoard } from '@/components/CompeteBoard';
import { loadIndustry, loadMeta, loadRecords, loadThemes } from '@/lib/data';
import { withoutRelisting } from '@/lib/stats';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '경쟁력 · 주관사 · IPO 현황' };

export default function CompetePage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="compete" />
      <BrokerTabs current="compete" />
      <CompeteBoard records={withoutRelisting(loadRecords())} codes={loadIndustry()} themes={loadThemes()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
