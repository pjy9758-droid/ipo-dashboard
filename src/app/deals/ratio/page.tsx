import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { RatioBoard } from '@/components/RatioBoard';
import { loadFloat, loadOfferSplit, loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';
import { offerSplits } from '@/lib/offer-split';

export const metadata = pageMeta('/deals/ratio/');

export default function RatioPage() {
  const meta = loadMeta(), today = todayKst();
  return (
    <>
      <SiteNav current="ratio" />
      <RatioBoard rows={offerSplits(loadRecords(), loadFloat(), today, loadOfferSplit())} today={today} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
