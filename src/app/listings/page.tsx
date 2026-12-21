import { SiteNav } from '@/components/SiteNav';
import { ListingsBoard } from '@/components/ListingsBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '상장기업 리스트 · ipoipoipo' };

export default function ListingsPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="listings" />
      <ListingsBoard records={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
