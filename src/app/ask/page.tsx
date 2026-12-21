import { SiteNav } from '@/components/SiteNav';
import { AskBoard } from '@/components/AskBoard';
import { loadRecords, loadRisks, loadEstimates, loadThemeInfo } from '@/lib/data';
import { buildChatData } from '@/lib/chat-data';

export const metadata = { title: '신고서 Q&A · ipoipoipo' };

export default function AskPage() {
  const filings = buildChatData(loadRecords(), loadRisks(), loadEstimates(), loadThemeInfo()).filter(c => c.dt.filed).length;
  return (
    <>
      <SiteNav current="ask" />
      <AskBoard filings={filings} />
    </>
  );
}
