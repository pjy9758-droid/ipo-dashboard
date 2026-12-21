import { SiteNav } from '@/components/SiteNav';
import { AskBoard } from '@/components/AskBoard';

export const metadata = { title: '신고서 Q&A · ipoipoipo' };

export default function AskPage() {
  return (
    <>
      <SiteNav current="ask" />
      <AskBoard />
    </>
  );
}
