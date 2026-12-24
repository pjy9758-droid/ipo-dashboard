import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { GuideBoard } from '@/components/GuideBoard';
import { loadRecords } from '@/lib/data';
import { addDays, openYear, todayKst } from '@/lib/dates';

export const metadata = pageMeta('/guide/');

export default function GuidePage() {
  const today = todayKst(), from = [`${openYear(today)}-01-01`, addDays(today, -40)].sort()[0];
  // 올해 상장했거나 청약을 앞둔 곳만 보낸다
  const records = loadRecords().filter(r => (r.dates.listing ?? '') >= from || (r.dates.subscriptionEnd ?? '') >= from);
  return <><SiteNav current="guide" /><GuideBoard records={records} today={today} /></>;
}
