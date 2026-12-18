import { Dashboard } from '@/components/Dashboard';
import { loadMeta, loadNews, loadRecords, loadThemes } from '@/lib/data';
import { todayKst } from '@/lib/dates';

export default function Home() {
  return <Dashboard records={loadRecords()} meta={loadMeta()} today={todayKst()} news={loadNews()} themes={loadThemes()} />;
}
