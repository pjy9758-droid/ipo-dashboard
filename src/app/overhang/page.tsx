import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { OverhangBoard } from '@/components/OverhangBoard';
import { loadHoldings, loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/overhang/');

export default function OverhangPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="overhang" />
      <OverhangBoard records={loadRecords()} holdings={loadHoldings()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
