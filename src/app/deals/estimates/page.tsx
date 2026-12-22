import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { EstimatesBoard } from '@/components/EstimatesBoard';
import { loadMeta, loadRecords, loadEstimates } from '@/lib/data';
import { toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/deals/estimates/');

export default function EstimatesPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="estimates" />
      <EstimatesBoard records={loadRecords()} data={loadEstimates()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
