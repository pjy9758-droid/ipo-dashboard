import { samsungManifest } from '@/lib/app-manifest';

export const dynamic = 'force-static';
export const GET = () => new Response(JSON.stringify(samsungManifest()), { headers: { 'content-type': 'application/manifest+json' } });
