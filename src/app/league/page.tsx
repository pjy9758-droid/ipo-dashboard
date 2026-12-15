import { SiteNav } from '@/components/SiteNav';
import { LeagueBoard } from '@/components/LeagueBoard';
import { loadMeta, loadRecords } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '주관사 리그테이블 · IPO 현황' };

export default function LeaguePage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="league" />
      <LeagueBoard records={loadRecords()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
