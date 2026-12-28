import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { SubscriptionBoard } from '@/components/SubscriptionBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { addDays, todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/subscriptions/');

export default function SubscriptionsPage() {
  const today = todayKst(), from = `${addDays(today, -365).slice(0, 7)}-01`;   // 지난 1년과 앞으로 잡힌 청약만 보낸다
  const records = loadRecords().filter(r => (r.dates.subscriptionStart ?? '') >= from).map(({ id, name, market, listingType, reviewOutcome, offerWithdrawn, dates, offer }) => ({
    id, name, market, listingType, reviewOutcome, offerWithdrawn, results: {}, prices: {}, links: {},
    dates: { subscriptionStart: dates.subscriptionStart, subscriptionEnd: dates.subscriptionEnd, refund: dates.refund, payment: dates.payment, listing: dates.listing },
    offer: { finalPrice: offer.finalPrice, priceBandLow: offer.priceBandLow, priceBandHigh: offer.priceBandHigh, underwriters: offer.underwriters, syndicate: offer.syndicate },
  }));
  return <><SiteNav current="subscriptions" /><SubscriptionBoard asOf={toKstDate(loadMeta().updatedAt)} records={records} today={today} /></>;
}
