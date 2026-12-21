import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const dynamic = 'force-static';
export const dynamicParams = false;
const DIR = join(process.cwd(), 'data', 'risk-text');

/** 회사별 위험 요약 (data/risk-text/<id>.json 을 빌드할 때 그대로 내보낸다) */
export function generateStaticParams() {
  const files = existsSync(DIR) ? readdirSync(DIR).filter(f => f.endsWith('.json')) : [];
  return files.length ? files.map(file => ({ file })) : [{ file: '_none.json' }];
}

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const p = join(DIR, file);
  return Response.json(existsSync(p) ? JSON.parse(readFileSync(p, 'utf-8')) : { none: true });
}
