import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { HoldingsBoard } from '@/components/HoldingsBoard';
import { loadHoldings, loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/holdings/');

export default function HoldingsPage() {
  const meta = loadMeta();
  const prices = Object.fromEntries(loadRecords().map(r => [r.id, { latest: r.prices.latest, latestDate: r.prices.latestDate, offerPrice: r.offer.finalPrice }]));
  return (
    <>
      <SiteNav current="holdings" />
      <HoldingsBoard holdings={loadHoldings()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} prices={prices} />
    </>
  );
}
