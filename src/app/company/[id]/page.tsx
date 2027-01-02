import { companyMeta } from '@/lib/seo';
import { notFound } from 'next/navigation';
import { CompanyDetail } from '@/components/CompanyDetail';
import { loadMeta, loadRecords, loadCompanyNews, loadDisclosures, loadIndex, loadLongPrices, loadAiBriefs, loadAiPeers, loadNowFin, loadTechGrades, loadTrackBases, loadRisks, loadHistory, loadFloat, loadListingIssues, loadBusiness, loadOfferSplit, loadAnnualFin, loadRestated } from '@/lib/data';
import { trackReason } from '@/lib/risks';
import { todayKst, toKstDate } from '@/lib/dates';

// 정적 내보내기는 빈 목록을 허용하지 않으므로, 데이터가 없을 때는 자리표시 페이지 하나를 만든다
const PLACEHOLDER = '_';

export function generateStaticParams() {
  const ids = loadRecords().map(r => ({ id: r.id }));
  return ids.length ? ids : [{ id: PLACEHOLDER }];
}
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const all = loadRecords(), r = all.find(x => x.id === id);
  return r ? companyMeta(r, all.some(x => x.name === r.name && x.id !== r.id)) : { title: 'ipoipoipo' };
}

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = loadRecords().find(x => x.id === id);
  if (!r) notFound();
  const peers = loadAiPeers()[r.id];
  const all = loadRecords();
  const similarRecords = (peers?.similar ?? []).flatMap(x => all.filter(y => y.id === x.id));
  return <CompanyDetail annual={loadAnnualFin()[r.id]} restated={loadRestated()[r.id]} sold={loadOfferSplit()[r.id]} asOf={toKstDate(loadMeta().updatedAt)} record={r} today={todayKst()} news={loadCompanyNews()[r.id] ?? []} disclosures={loadDisclosures()[r.id] ?? []} index={loadIndex()} long={loadLongPrices()} brief={loadAiBriefs()[r.id]} history={loadHistory()[r.id]} issues={loadListingIssues()[r.id]} biz={loadBusiness()[r.id]} float={loadFloat()[r.id]} grade={loadTechGrades()[r.id]} trackWhy={trackReason(r.track, loadTrackBases()[r.id], loadRisks()[r.id])} peers={peers} similarRecords={similarRecords} nowFin={Object.fromEntries(similarRecords.flatMap(x => { const f = loadNowFin()[x.id]; return f ? [[x.id, f]] : []; }))} />;
}
