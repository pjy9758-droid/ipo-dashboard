import { SiteNav } from '@/components/SiteNav';
import { EugeneBoard } from '@/components/EugeneBoard';
import { loadEugene, loadMeta } from '@/lib/data';
import { todayKst, toKstDate } from '@/lib/dates';

export const metadata = { title: '유진 물량 · IPO 현황' };

export default function EugenePage() {
  const meta = loadMeta();
  return (
    <>
      <SiteNav current="eugene" />
      <EugeneBoard holdings={loadEugene()} today={todayKst()} asOf={meta.updatedAt ? toKstDate(meta.updatedAt) : '수집 전'} />
    </>
  );
}
