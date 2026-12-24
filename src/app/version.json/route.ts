import { loadMeta } from '@/lib/data';

export const dynamic = 'force-static';
/** 지금 올라가 있는 버전. 열려 있던 화면이 자기 것과 견줘 본다 (FreshPage). data는 자료 갱신 시각으로, 멈췄는지 채팅 서버가 지켜본다 */
export function GET() { return Response.json({ build: process.env.NEXT_PUBLIC_BUILD ?? '', data: loadMeta().updatedAt }); }
