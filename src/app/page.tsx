import { pageMeta } from '@/lib/seo';
import { recentChanges } from '@/lib/schedule-changes';
import { Dashboard } from '@/components/Dashboard';
import { loadMeta, loadNews, loadPolicyNews, loadPolicyFeed, loadRecords, loadThemes, loadScheduleChanges } from '@/lib/data';
import { todayKst } from '@/lib/dates';
import { rankNews } from '@/lib/news-rank';

export const metadata = pageMeta('/');

export default function Home() {
  const records = loadRecords(), today = todayKst();
  return <Dashboard records={records} meta={loadMeta()} today={today} news={rankNews(loadNews(), loadPolicyNews(), records, today)} policyFeed={loadPolicyFeed()} themes={loadThemes()} changes={recentChanges(loadScheduleChanges(), today)} />;
}
