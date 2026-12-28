import { loadFloat, loadRecords } from '@/lib/data';
import { listedDetail } from '@/lib/page-records';
import { todayKst } from '@/lib/dates';

export const dynamic = 'force-static';
export const dynamicParams = false;
const years = () => [...new Set(loadRecords().map(r => r.dates.listing?.slice(0, 4)).filter((y): y is string => !!y && y >= '2016' && y <= todayKst().slice(0, 4)))];

/** 한 해에 상장한 일반 기업의 자세한 기록 (/listed/2025.json). 통계에서 기간을 눌러 펼칠 때만 받는다 */
export function generateStaticParams() { const y = years(); return (y.length ? y : ['2016']).map(x => ({ file: `${x}.json` })); }
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) { return Response.json(listedDetail(loadRecords(), loadFloat(), (await params).file.slice(0, 4), todayKst())); }
