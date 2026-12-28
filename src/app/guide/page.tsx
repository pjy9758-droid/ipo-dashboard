import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { GuideBoard } from '@/components/GuideBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { openYear, todayKst, toKstDate } from '@/lib/dates';

export const metadata = pageMeta('/guide/');

export default function GuidePage() {
  const today = todayKst(), from = `${openYear(today)}-01-01`;
  // 올해 숫자를 세는 데 쓰는 올해 상장한 곳만 보낸다
  const records = loadRecords().filter(r => (r.dates.listing ?? '') >= from);
  return <><SiteNav current="guide" /><GuideBoard asOf={toKstDate(loadMeta().updatedAt)} records={records} today={today} /></>;
}
