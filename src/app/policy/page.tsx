import { pageMeta } from '@/lib/seo';
import { SiteNav } from '@/components/SiteNav';
import { PolicyBoard } from '@/components/PolicyBoard';
import { toKstDate } from '@/lib/dates';
import { loadMeta, loadPolicyIssues, loadPolicyNews, loadPress } from '@/lib/data';

export const metadata = pageMeta('/policy/');

export default function PolicyPage() {
  return (
    <>
      <SiteNav current="policy" />
      <PolicyBoard asOf={toKstDate(loadMeta().updatedAt)} {...loadPolicyIssues()} news={loadPolicyNews()} press={loadPress()} />
    </>
  );
}
