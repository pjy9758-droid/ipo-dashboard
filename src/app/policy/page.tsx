import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { PolicyBoard } from '@/components/PolicyBoard';
import { POLICY_ISSUES } from '@/lib/policy-issues';
import { loadPolicyNews, loadPress } from '@/lib/data';

export const metadata = pageMeta('/policy/');

export default function PolicyPage() {
  return (
    <>
      <SiteNav current="policy" />
      <PolicyBoard issues={POLICY_ISSUES} news={loadPolicyNews()} press={loadPress()} />
    </>
  );
}
