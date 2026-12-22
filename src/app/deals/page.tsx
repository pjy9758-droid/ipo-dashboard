import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { DealsBoard } from '@/components/DealsBoard';
import { loadMeta, loadRecords, loadThemeInfo, loadAiPeers, loadTechGrades, loadIndustry, loadCorpList } from '@/lib/data';
import { sectorOf } from '@/lib/sector';
import { fillIndustry } from '@/lib/industry-fill';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/deals/');

export default function DealsPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="deals" />
      <DealsBoard records={fillIndustry(loadRecords(), loadIndustry(), loadCorpList())} sectors={Object.fromEntries(Object.entries(loadIndustry()).map(([id, c]) => [id, sectorOf(c)]))} themes={loadThemeInfo()} peers={loadAiPeers()} grades={loadTechGrades()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
