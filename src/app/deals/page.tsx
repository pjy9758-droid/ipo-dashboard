import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { DealsBoard } from '@/components/DealsBoard';
import { loadMeta, loadRecords, loadThemeInfo, loadAiPeers, loadTechGrades } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/deals/');

export default function DealsPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="deals" />
      <DealsBoard records={loadRecords()} themes={loadThemeInfo()} peers={loadAiPeers()} grades={loadTechGrades()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
