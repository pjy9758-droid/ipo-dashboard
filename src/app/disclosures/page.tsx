import { SiteNav } from '@/components/SiteNav';
import { DisclosureSearch } from '@/components/DisclosureSearch';
import { loadDisclosures, loadRecords, loadMeta } from '@/lib/data';

export const metadata = { title: 'DART 공시 · IPO 현황' };

export default function DisclosuresPage() {
  const byId = loadDisclosures();
  const names = new Map(loadRecords().map(r => [r.id, r.name]));
  const rows = Object.entries(byId).flatMap(([id, ds]) => ds.map(d => ({ ...d, recordId: id, company: names.get(id) ?? id })));
  return (
    <>
      <SiteNav current="disclosures" />
      <DisclosureSearch rows={rows} asOf={loadMeta().updatedAt.slice(0, 10)} companies={Object.keys(byId).length} />
    </>
  );
}
