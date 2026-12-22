export const dynamic = 'force-static';
/** 지금 올라가 있는 버전. 열려 있던 화면이 자기 것과 견줘 본다 (FreshPage) */
export function GET() { return Response.json({ build: process.env.NEXT_PUBLIC_BUILD ?? '' }); }
