import { androidManifest } from '@/lib/app-manifest';

export const dynamic = 'force-static';
export const GET = () => new Response(JSON.stringify(androidManifest()), { headers: { 'content-type': 'application/manifest+json' } });
