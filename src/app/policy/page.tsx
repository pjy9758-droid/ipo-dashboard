import { SiteNav } from '@/components/SiteNav';
import { PolicyBoard } from '@/components/PolicyBoard';
import { POLICY_ISSUES } from '@/lib/policy-issues';
import { loadPolicyNews, loadPress } from '@/lib/data';

export const metadata = { title: '정책·규제 · ipoipoipo' };

export default function PolicyPage() {
  return (
    <>
      <SiteNav current="policy" />
      <PolicyBoard issues={POLICY_ISSUES} news={loadPolicyNews()} press={loadPress()} />
    </>
  );
}
