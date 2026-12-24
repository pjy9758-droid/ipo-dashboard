import { yearMeta, pastYears } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { ListingsBoard } from '@/components/ListingsBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const dynamicParams = false;
export function generateStaticParams() { const y = pastYears(loadRecords(), todayKst()); return (y.length ? y : [2016]).map(x => ({ year: String(x) })); }
export async function generateMetadata({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  return yearMeta(Number(year), loadRecords().filter(r => r.dates.listing?.startsWith(year)).length);
}

/** 지난 한 해의 상장 목록. 그 해에 상장했거나 심사·공모를 그만둔 회사만 보낸다 */
export default async function ListingsYearPage({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params, meta = loadMeta(), d = (x?: string) => !!x?.startsWith(year);
  return (
    <>
      <SiteNav current="listings" />
      <ListingsBoard records={loadRecords().filter(r => d(r.dates.listing) || d(r.dates.reviewResult) || d(r.dates.registrationFiled))} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} pageYear={Number(year)} />
    </>
  );
}
