import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { DisclosureSearch } from '@/components/DisclosureSearch';
import { historyCompanies } from '@/lib/disclosures';
import { loadDisclosures, loadDisclosureIndex, loadRecords, loadMeta } from '@/lib/data';

export const metadata = pageMeta('/disclosures/');

export default function DisclosuresPage() {
  const byId = loadDisclosures();
  const names = new Map(loadRecords().map(r => [r.id, r.name]));
  const history = historyCompanies(loadDisclosureIndex(), names);
  const rows = Object.entries(byId).flatMap(([id, ds]) => ds.map(d => ({ ...d, recordId: id, company: names.get(id) ?? id })));
  return (
    <>
      <SiteNav current="disclosures" />
      <DisclosureSearch rows={rows} asOf={loadMeta().updatedAt.slice(0, 10)} companies={Object.keys(byId).length} history={history} />
    </>
  );
}
