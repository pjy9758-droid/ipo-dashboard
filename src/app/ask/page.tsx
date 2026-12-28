import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { AskBoard } from '@/components/AskBoard';
import { toKstDate } from '@/lib/dates';
import { loadMeta, loadRecords, loadRisks, loadEstimates, loadThemeInfo } from '@/lib/data';
import { buildChatData } from '@/lib/chat-data';

export const metadata = pageMeta('/ask/');

export default function AskPage() {
  const filed = buildChatData(loadRecords(), loadRisks(), loadEstimates(), loadThemeInfo()).map(c => c.dt.filed).filter((d): d is string => !!d).sort();
  const filings = filed.length;
  const years: [number, number] | undefined = filed.length ? [Number(filed[0].slice(0, 4)), Number(filed[filed.length - 1].slice(0, 4))] : undefined;
  return (
    <>
      <SiteNav current="ask" />
      <AskBoard asOf={toKstDate(loadMeta().updatedAt)} filings={filings} years={years} />
    </>
  );
}
