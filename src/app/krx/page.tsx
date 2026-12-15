import { SiteNav } from '@/components/SiteNav';
import { KrxOrg } from '@/components/KrxOrg';
import { KRX_ORG } from '@/lib/krx-org';

export const metadata = { title: '거래소 조직 · IPO 현황' };

export default function KrxPage() {
  return (
    <>
      <SiteNav current="krx" />
      <KrxOrg org={KRX_ORG} />
    </>
  );
}
