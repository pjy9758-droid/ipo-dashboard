import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { RisksBoard } from '@/components/RisksBoard';
import { loadMeta, loadRecords, loadThemeInfo, loadRisks } from '@/lib/data';
import { toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/deals/risks/');

export default function RisksPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="risks" />
      <RisksBoard records={loadRecords().filter(r => r.listingType === 'general')} risks={loadRisks()} themes={loadThemeInfo()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
