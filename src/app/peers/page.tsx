import { SiteNav } from '@/components/SiteNav';
import { PeerDictBoard } from '@/components/PeerDictBoard';
import { loadMeta, loadRecords, loadAiPeers } from '@/lib/data';
import { toKstDate } from '@/lib/dates';

export const metadata = { title: '비교회사 사전 · ipoipoipo' };

export default function PeersPage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="peers" />
      <PeerDictBoard peers={loadAiPeers()} records={loadRecords()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
