import { Dashboard } from '@/components/Dashboard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst } from '@/lib/dates';

export default function Home() {
  return <Dashboard records={loadRecords()} meta={loadMeta()} today={todayKst()} />;
}
