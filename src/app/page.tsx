import { pageMeta } from '@/lib/seo';
import { recentChanges } from '@/lib/schedule-changes';
import { Dashboard } from '@/components/Dashboard';
import { loadMeta, loadNews, loadPolicyNews, loadPolicyFeed, loadRecords, loadThemes, loadScheduleChanges, loadFloat } from '@/lib/data';
import { usualReviewDays } from '@/lib/review-days';
import { homeRecords, pickIds } from '@/lib/page-records';
import { dayOneFloat } from '@/lib/float';
import { openYear, todayKst } from '@/lib/dates';
import { rankNews } from '@/lib/news-rank';

export const metadata = pageMeta('/');

export default function Home() {
  const all = loadRecords(), today = todayKst(), records = homeRecords(all, today);   // 화면이 읽는 것만 보낸다
  // 홈은 올해(3월까지는 작년부터) 상장과 앞으로 상장할 곳만 보여 주므로 그만큼만 보낸다
  const float = loadFloat(), floats = Object.fromEntries(records.filter(r => float[r.id] && (!r.dates.listing || r.dates.listing >= `${openYear(today)}-01-01`)).map(r => [r.id, dayOneFloat(float[r.id], r.dates.listing)]));
  const news = rankNews(loadNews(), loadPolicyNews(), all, today);
  return <Dashboard usualReview={usualReviewDays(all, today)} floats={floats} records={records} meta={loadMeta()} today={today} news={news} policyFeed={news.some(n => n.tag === '정책') ? [] : loadPolicyFeed()} themes={pickIds(loadThemes(), records)} changes={recentChanges(loadScheduleChanges(), today)} />;
}
